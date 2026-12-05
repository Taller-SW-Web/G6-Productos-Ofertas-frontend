import { priceRecords, priceTargets, targetNames } from "../mocks/prices";
import { readMockPricingTargets } from "../../catalog/adapters/mockCatalogConsumers";
import {
  mockReports,
  partialBatch,
  scheduleFixtures,
} from "../mocks/workflows";
import {
  PRICE_IMPORT_CSV_HEADERS,
  PRICE_IMPORT_MAX_BYTES,
  PricingFailure,
  type BatchView,
  type ImportRow,
  type ScheduleView,
} from "../services/pricingModels";
import type {
  PricingRepository,
  PriceView,
  PriceChannel,
  PriceTarget,
} from "../services/pricingRepository";
import type { Clock } from "../services/pricingRuntime";
import {
  localInstant,
  validatePrice,
  validateSchedule,
} from "../services/pricingValidation";
import {
  isMockPersistenceAvailable,
  isRecord,
  publishMockChange,
  readMockState,
  saveMockState,
  subscribeExternalMockChanges,
} from "../../shared/mockState";

interface PendingAuditRecord {
  id: string;
  target: PriceTarget;
  before: PriceView;
  after: PriceView;
  reason: string;
}

interface MockPricingState {
  records: PriceView[];
  schedules: ScheduleView[];
  sequence: number;
  pendingAudit?: PendingAuditRecord[];
}

function isPriceRecord(value: unknown): value is PriceView {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id.trim().length > 0 &&
    typeof value.regular === "string" &&
    /^\d+(\.\d+)?$/.test(value.regular) &&
    Number(value.regular) >= 0 &&
    (value.offer === null ||
      value.offer === undefined ||
      (typeof value.offer === "string" &&
        /^\d+(\.\d+)?$/.test(value.offer) &&
        Number(value.offer) >= 0)) &&
    typeof value.currency === "string" &&
    value.currency.trim().length > 0 &&
    typeof value.version === "number" &&
    Number.isFinite(value.version) &&
    value.version >= 0 &&
    typeof value.validFrom === "string"
  );
}

function isScheduleRecord(value: unknown): value is ScheduleView {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id.trim().length > 0 &&
    typeof value.targetId === "string" &&
    value.targetId.trim().length > 0 &&
    typeof value.start === "string" &&
    typeof value.amount === "string" &&
    /^\d+(\.\d+)?$/.test(value.amount) &&
    Number(value.amount) >= 0
  );
}

function isPendingAuditRecord(value: unknown): value is PendingAuditRecord {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id.trim().length > 0 &&
    isRecord(value.target) &&
    typeof value.target.id === "string" &&
    isPriceRecord(value.before) &&
    isPriceRecord(value.after) &&
    typeof value.reason === "string"
  );
}

function isMockPricingState(value: unknown): value is MockPricingState {
  return (
    isRecord(value) &&
    Array.isArray(value.records) &&
    value.records.every(isPriceRecord) &&
    Array.isArray(value.schedules) &&
    value.schedules.every(isScheduleRecord) &&
    typeof value.sequence === "number" &&
    Number.isFinite(value.sequence) &&
    value.sequence >= 0 &&
    (value.pendingAudit === undefined ||
      (Array.isArray(value.pendingAudit) &&
        value.pendingAudit.every(isPendingAuditRecord)))
  );
}

export function createMockPricingRepository(
  clock: Clock,
  onUpdated?: (target: PriceTarget, before: PriceView, after: PriceView, reason: string) => void,
  options: { persist?: boolean; catalogTargets?: boolean } = {},
): PricingRepository {
  // The integrated demo opts in independently of localStorage availability.
  // Default factories retain the isolated pilot and never append Catalog targets.
  const includeCatalogTargets = options.catalogTargets ?? options.persist ?? false;
  const persistEnabled = options.persist === true && isMockPersistenceAvailable();
  const restored = persistEnabled
    ? readMockState<MockPricingState>("pricing", isMockPricingState)
    : null;
  const records = restored ? restored.records : structuredClone(priceRecords);
  const targets = structuredClone(priceTargets);
  const names = { ...targetNames };
  const importedBatches = new Map<string, { batch: BatchView; reportCsv: string }>();
  const pendingAudit: PendingAuditRecord[] = restored?.pendingAudit
    ? structuredClone(restored.pendingAudit)
    : [];
  // A non-persistent instance (persist: false) must never touch `localStorage`;
  // it still notifies in-session listeners so local tests keep working.
  const persist = (): boolean => {
    let ok = true;
    if (persistEnabled) {
      ok = saveMockState("pricing", { records, schedules, sequence, pendingAudit } satisfies MockPricingState);
    }
    if (ok) {
      publishMockChange("pricing");
    }
    return ok;
  };
  const flushPendingAudit = () => {
    if (!onUpdated || pendingAudit.length === 0) return;
    const remaining: PendingAuditRecord[] = [];
    for (const item of pendingAudit) {
      try {
        onUpdated(item.target, item.before, item.after, item.reason);
      } catch {
        remaining.push(item);
      }
    }
    if (remaining.length !== pendingAudit.length) {
      const backup = [...pendingAudit];
      pendingAudit.length = 0;
      pendingAudit.push(...remaining);
      const ok = persist();
      if (!ok) {
        pendingAudit.length = 0;
        pendingAudit.push(...backup);
      }
    }
  };
  async function refreshTargets(signal?: AbortSignal) {
    signal?.throwIfAborted();
    flushPendingAudit();
    const current = await readMockPricingTargets(signal ?? new AbortController().signal);
    let targetsUpdated = false;
    const addedTargets: PriceTarget[] = [];
    const addedRecords: PriceView[] = [];
    for (const catalogTarget of current) {
      const existing = targets.find((t) =>
        t.kind === catalogTarget.kind &&
        (catalogTarget.kind === "product"
          ? t.productId === catalogTarget.productId
          : t.kind === "variant" && t.sku === catalogTarget.sku),
      );

      if (existing) {
        if (catalogTarget.kind === "product" && existing.kind === "product") {
          const catalogName = catalogTarget.label.slice(0, catalogTarget.label.lastIndexOf(" · "));
          if (catalogName && catalogName !== targetNames[existing.id]) {
            existing.label = `${catalogName} · ${existing.referenceSku}`;
            names[existing.id] = catalogName;
          }
        }
      } else if (includeCatalogTargets) {
        const newTarget: PriceTarget = structuredClone(catalogTarget);
        if (newTarget.kind === "variant") {
          const parent = targets.find(t => t.kind === "product" && t.productId === newTarget.productId);
          if (parent) {
            newTarget.productTargetId = parent.id;
          }
        }
        targets.push(newTarget);
        addedTargets.push(newTarget);
        if (newTarget.kind === "product") {
          const catalogName = newTarget.label.slice(0, newTarget.label.lastIndexOf(" · "));
          names[newTarget.id] = catalogName || newTarget.label;
          if (persistEnabled && newTarget.initialRegular) {
            const hasExisting = records.some((r) => r.id === newTarget.id);
            if (!hasExisting) {
              const newRec: PriceView = {
                id: newTarget.id,
                name: catalogName || newTarget.label,
                regular: newTarget.initialRegular,
                offer: null,
                currency: "PEN",
                version: 1,
                origin: "product",
                channel: "global",
                validFrom: clock.now(),
                validUntil: null,
                inherited: false,
              };
              records.push(newRec);
              addedRecords.push(newRec);
              targetsUpdated = true;
            }
          }
        } else {
          names[newTarget.id] = newTarget.label.split(" — ")[0] || newTarget.label;
        }
      }
    }
    if (targetsUpdated) {
      const ok = persist();
      if (!ok && persistEnabled) {
        for (const t of addedTargets) {
          const idx = targets.indexOf(t);
          if (idx !== -1) targets.splice(idx, 1);
        }
        for (const r of addedRecords) {
          const idx = records.indexOf(r);
          if (idx !== -1) records.splice(idx, 1);
        }
      }
    }
  }
  const schedules = restored ? restored.schedules : structuredClone(scheduleFixtures);
  let sequence = restored ? restored.sequence : schedules.length;
  if (persistEnabled) {
    subscribeExternalMockChanges("pricing", () => {
      const next = readMockState<MockPricingState>("pricing", isMockPricingState);
      if (!next) return;
      records.length = 0;
      records.push(...next.records);
      schedules.length = 0;
      schedules.push(...next.schedules);
      sequence = next.sequence;
      pendingAudit.length = 0;
      if (next.pendingAudit) {
        pendingAudit.push(...next.pendingAudit);
      }
      publishMockChange("pricing");
    });
    subscribeExternalMockChanges("catalog", async () => {
      await refreshTargets();
      publishMockChange("pricing");
    });
  }
  function effective(
    id: string,
    channel: PriceChannel,
    at: string,
  ): PriceView | null {
    const target = targets.find((row) => row.id === id);
    if (!target) return null;
    const applicable = (targetId: string, selected: PriceChannel) =>
      records
        .filter(
          (row) =>
            row.id === targetId &&
            row.channel === selected &&
            Date.parse(row.validFrom) <= Date.parse(at) &&
            (!row.validUntil || Date.parse(at) < Date.parse(row.validUntil)),
        )
        .sort((a, b) => Date.parse(b.validFrom) - Date.parse(a.validFrom))[0];
    const own =
      applicable(id, channel) ??
      (channel === "retail" ? applicable(id, "global") : undefined);
    const base =
      own ??
      (target.kind === "variant"
        ? (applicable(target.productTargetId, channel) ??
          applicable(target.productTargetId, "global"))
        : undefined);
    if (!base) return null;
    const inherited = !own && target.kind === "variant";
    const result = {
      ...base,
      id,
      name: names[id] ?? target.label,
      sku: target.kind === "variant" ? target.sku : undefined,
      inherited,
    };
    // As-of resolution is owned by the adapter, including known future schedules.
    const activeIn = (targetId: string, selected: PriceChannel) =>
      schedules.find(
        (row) =>
          row.targetId === targetId &&
          row.channel === selected &&
          row.status !== "CANCELLED" &&
          Date.parse(row.start) <= Date.parse(at) &&
          (!row.end || Date.parse(at) < Date.parse(row.end)),
      );
    const ownProgram =
      activeIn(id, channel) ??
      (channel === "retail" ? activeIn(id, "global") : undefined);
    const parentProgram =
      inherited && target.kind === "variant"
        ? (activeIn(target.productTargetId, channel) ??
          activeIn(target.productTargetId, "global"))
        : undefined;
    const applyProgram = (active: ScheduleView) => {
      if (active.kind === "REGULAR") result.regular = active.amount;
      else result.offer = active.amount;
      if (Date.parse(active.start) > Date.parse(result.validFrom))
        result.validFrom = active.start;
      if (
        active.end &&
        (!result.validUntil ||
          Date.parse(active.end) < Date.parse(result.validUntil))
      )
        result.validUntil = active.end;
      result.channel = active.channel;
    };
    if (parentProgram) applyProgram(parentProgram);
    if (ownProgram) {
      applyProgram(ownProgram);
      if (target.kind === "variant") {
        result.origin = "sku";
        result.inherited = false;
      }
    }
    return result;
  }
  return {
    async listTargets(signal) {
      await refreshTargets(signal);
      return structuredClone(targets);
    },
    async read(query, signal) {
      await refreshTargets(signal);
      const selected = targets.find((row) => row.id === query.targetId);
      const channel = selected?.kind === "product" ? "global" : query.channel;
      const price = effective(query.targetId, channel, clock.now());
      if (!price) return null;
      const breakdown = targets
        .filter((row) => row.productId === selected?.productId)
        .flatMap((row) => {
          const resolved = effective(
            row.id,
            row.kind === "product" ? "global" : query.channel,
            clock.now(),
          );
          return resolved ? [resolved] : [];
        });
      return structuredClone({ price, breakdown });
    },
    async readEditable(target, signal) {
      await refreshTargets(signal);
      return structuredClone(
        effective(target.targetId, target.channel, clock.now()),
      );
    },
    async update(change, signal) {
      await refreshTargets(signal);
      const current = effective(
        change.target.targetId,
        change.target.channel,
        clock.now(),
      );
      const target = targets.find(
        (row) => row.id === change.target.targetId,
      );
      if (!current || !target)
        throw new PricingFailure(
          "error",
          "El objetivo no tiene una lectura disponible.",
        );
      if (change.version !== current.version)
        throw new PricingFailure(
          "conflict",
          "El precio cambió desde tu consulta. Tu propuesta se conserva.",
        );
      const errors = validatePrice(change.draft, current);
      if (Object.keys(errors).length)
        throw new PricingFailure("error", Object.values(errors).join(" "));
      const saved: PriceView = {
        ...current,
        regular: change.draft.regular,
        offer:
          change.draft.offerAction === "ELIMINAR"
            ? null
            : change.draft.offerAction === "ESTABLECER"
              ? change.draft.offer
              : current.offer,
        currency: change.draft.currency,
        inherited: false,
        origin: target.kind === "product" ? "product" : "sku",
        channel: change.target.channel,
        version: current.version + 1,
        validFrom: clock.now(),
      };
      const previousValidUntils = new Map<PriceView, string | null>();
      for (const row of records)
        if (
          row.id === target.id &&
          row.channel === change.target.channel &&
          Date.parse(row.validFrom) <= Date.parse(clock.now()) &&
          (!row.validUntil ||
            Date.parse(row.validUntil) > Date.parse(clock.now()))
        ) {
          previousValidUntils.set(row, row.validUntil);
          row.validUntil = clock.now();
        }
      records.push(saved);
      const operationId = `op-audit-${target.id}-${change.target.channel}-v${saved.version}`;
      const pendingRecord: PendingAuditRecord = {
        id: operationId,
        target,
        before: current,
        after: saved,
        reason: change.draft.reason,
      };
      pendingAudit.push(pendingRecord);

      const persisted = persist();
      if (!persisted && persistEnabled) {
        records.pop();
        pendingAudit.pop();
        for (const [row, originalValidUntil] of previousValidUntils) {
          row.validUntil = originalValidUntil;
        }
        throw new PricingFailure(
          "error",
          "No se pudo guardar el cambio. Vuelve a intentarlo.",
        );
      }

      try {
        onUpdated?.(target, current, saved, change.draft.reason);
        const idx = pendingAudit.findIndex((p) => p.id === operationId);
        if (idx !== -1) {
          pendingAudit.splice(idx, 1);
          persist();
        }
      } catch (error) {
        console.warn(
          "Fallo en la notificación onUpdated tras guardar el precio:",
          error,
        );
      }
      return structuredClone(saved);
    },
    async listSchedules(targetId, page, signal) {
      signal.throwIfAborted();
      const rows = schedules.filter((row) => row.targetId === targetId);
      return {
        items: structuredClone(rows.slice((page - 1) * 2, page * 2)),
        page,
        pageSize: 2,
        total: rows.length,
      };
    },
    async schedule(targetId, draft, signal) {
      await refreshTargets(signal);
      const start = localInstant(draft.start);
      const end = draft.end ? localInstant(draft.end) : null;
      const reference = start
        ? effective(targetId, draft.channel, start)
        : null;
      const errors = validateSchedule(draft, clock.now(), reference);
      if (!reference)
        throw new PricingFailure(
          "error",
          "No se dispone de un precio de referencia para esa vigencia.",
        );
      if (Object.keys(errors).length)
        throw new PricingFailure("error", Object.values(errors).join(" "));
      if (
        schedules.some(
          (row) =>
            row.targetId === targetId &&
            row.channel === draft.channel &&
            row.status !== "CANCELLED" &&
            Date.parse(start!) < (row.end ? Date.parse(row.end) : Infinity) &&
            (end ? Date.parse(end) : Infinity) > Date.parse(row.start),
        )
      )
        throw new PricingFailure(
          "overlap",
          "La vigencia se superpone con otra del mismo objetivo y canal. Tu propuesta se conserva.",
        );
      const created: ScheduleView = {
        id: `schedule-${++sequence}`,
        targetId,
        kind: draft.kind,
        amount: draft.amount,
        currency: draft.currency,
        channel: draft.channel,
        start: start!,
        end,
        status: "SCHEDULED",
      };
      schedules.unshift(created);
      const schedulePersisted = persist();
      if (!schedulePersisted && persistEnabled) {
        schedules.shift();
        sequence--;
        throw new PricingFailure(
          "error",
          "No se pudo guardar la programación. Vuelve a intentarlo.",
        );
      }
      return structuredClone(created);
    },
    async readHistorical(query, at, signal) {
      signal?.throwIfAborted();
      const price = effective(query.targetId, query.channel, at);
      return price
        ? {
            price: structuredClone(price),
            validityId: `vigencia-${price.id}-${price.version}`,
          }
        : null;
    },
    async prevalidate(input, signal) {
      signal.throwIfAborted();
      if (!input.file || typeof input.allowPartial !== "boolean")
        throw new PricingFailure("error", "Selecciona archivo y política.");
      if (input.file.size > PRICE_IMPORT_MAX_BYTES) {
        throw new PricingFailure(
          "error",
          "El archivo supera el límite máximo permitido de 1 MiB.",
        );
      }
      const isCsvFile =
        input.file.name.toLowerCase().endsWith(".csv") ||
        input.file.type === "text/csv";
      if (!isCsvFile) {
        throw new PricingFailure(
          "blocked_contract",
          "No se pudo validar el archivo. La importación no fue iniciada.",
        );
      }
      const parsed = await parseMockPriceCsv(input.file, targets, records);
      return {
        valid: parsed.errors.length === 0,
        total: parsed.total,
        errors: parsed.errors,
      };
    },
    async importPrices(input, signal) {
      signal.throwIfAborted();
      if (!input.file || typeof input.allowPartial !== "boolean" || !input.idempotencyKey.trim())
        throw new PricingFailure("error", "Selecciona archivo, política y clave de idempotencia.");
      if (input.file.size > PRICE_IMPORT_MAX_BYTES) {
        throw new PricingFailure(
          "error",
          "El archivo supera el límite máximo permitido de 1 MiB.",
        );
      }
      const parsed = await parseMockPriceCsv(input.file, targets, records);
      if (parsed.errors.length > 0 && !input.allowPartial) {
        throw new PricingFailure(
          "error",
          "La política seleccionada rechaza el lote porque existen filas con errores.",
        );
      }
      const batchId = `batch-${++sequence}-${input.idempotencyKey.slice(0, 6)}`;
      const failed = parsed.errors.length;
      const completed = parsed.total - failed;
      const status =
        failed === 0
          ? "COMPLETED"
          : completed > 0
            ? "PARTIAL"
            : "FAILED";
      const batch: BatchView = {
        id: batchId,
        status,
        allowPartial: input.allowPartial,
        total: parsed.total,
        completed,
        failed,
        rows: parsed.rows,
      };
      const reportCsv = [
        "row_id,sku,status,code,detail",
        ...parsed.rows.map(
          (row) =>
            `${row.id},${row.sku ?? ""},${row.status},${row.code ?? ""},${row.detail ?? ""}`,
        ),
      ].join("\n");
      importedBatches.set(batchId, { batch, reportCsv });
      return {
        id: batchId,
        status: "QUEUED",
        allowPartial: input.allowPartial,
        correlationId: `mock-corr-${sequence}`,
      };
    },
    async readBatch(id, signal) {
      signal.throwIfAborted();
      const created = importedBatches.get(id);
      if (created) return structuredClone(created.batch);
      return id === partialBatch.id ? structuredClone(partialBatch) : null;
    },
    async report(id, signal) {
      signal.throwIfAborted();
      const created = importedBatches.get(id);
      if (created) {
        return {
          data: new Blob([created.reportCsv], {
            type: "text/csv;charset=utf-8",
          }),
          filename: `reporte_precios_${id}.csv`,
        };
      }
      if (id !== partialBatch.id)
        throw new PricingFailure(
          "error",
          "El reporte no está disponible para este lote.",
        );
      return {
        data: new Blob([mockReports.partial], {
          type: "text/csv;charset=utf-8",
        }),
        filename: `reporte_precios_${id}.csv`,
      };
    },
    reconcileAudit() {
      flushPendingAudit();
    },
  };
}

async function parseMockPriceCsv(
  file: File,
  targets: PriceTarget[],
  records: PriceView[],
): Promise<{ total: number; rows: ImportRow[]; errors: ImportRow[] }> {
  const text =
    typeof file.text === "function"
      ? await file.text()
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
          reader.onerror = () => reject(reader.error ?? new Error("No se pudo leer el archivo."));
          reader.readAsText(file, "utf-8");
        });
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);
  if (lines.length === 0) {
    throw new PricingFailure("error", "El archivo CSV está vacío.");
  }
  const headerCells = lines[0]!.split(",").map((cell) => cell.trim());
  const expectedHeaders = [...PRICE_IMPORT_CSV_HEADERS];
  if (
    headerCells.length !== expectedHeaders.length ||
    expectedHeaders.some((expected, idx) => headerCells[idx] !== expected)
  ) {
    throw new PricingFailure(
      "error",
      `La cabecera del CSV debe ser exactamente: ${expectedHeaders.join(",")}`,
    );
  }
  const dataLines = lines.slice(1);
  if (dataLines.length === 0) {
    throw new PricingFailure("error", "El archivo CSV no contiene filas de datos.");
  }
  const knownSkus = new Set<string>([
    ...targets.flatMap((t) => {
      const sku = t.kind === "variant" ? t.sku : t.referenceSku;
      return typeof sku === "string" && sku.length > 0 ? [sku] : [];
    }),
    ...records.flatMap((r) => (typeof r.sku === "string" && r.sku.length > 0 ? [r.sku] : [])),
  ]);
  const rows: ImportRow[] = [];
  const errors: ImportRow[] = [];
  dataLines.forEach((line, index) => {
    const rowId = String(index + 1);
    const cells = line.split(",").map((cell) => cell.trim());
    const [sku = "", , priceVersion = "", precioRegular = "", accionOferta = "", precioOferta = "", moneda = ""] = cells;
    let code: string | null = null;
    let detail: string | null = null;
    if (cells.length !== expectedHeaders.length) {
      code = "ARCHIVO_INVALIDO";
      detail = "La fila no tiene exactamente 8 columnas.";
    } else if (!sku || !knownSkus.has(sku)) {
      code = "PRECIO_NO_ENCONTRADO";
      detail = `El SKU "${sku || "(vacío)"}" no existe en el catálogo de precios.`;
    } else if (!/^[1-9]\d*$/.test(priceVersion)) {
      code = "VALIDACION";
      detail = "priceVersion debe ser un entero positivo.";
    } else if (!/^\d+(?:\.\d{1,2})?$/.test(precioRegular) || Number(precioRegular) <= 0) {
      code = "PRECIO_INVALIDO";
      detail = "precioRegular debe ser mayor que cero.";
    } else if (!["CONSERVAR", "ESTABLECER", "ELIMINAR"].includes(accionOferta)) {
      code = "VALIDACION";
      detail = "accionPrecioOferta debe ser CONSERVAR, ESTABLECER o ELIMINAR.";
    } else if (
      accionOferta === "ESTABLECER" &&
      (!/^\d+(?:\.\d{1,2})?$/.test(precioOferta) || Number(precioOferta) <= 0 || Number(precioOferta) >= Number(precioRegular))
    ) {
      code = "OFERTA_INVALIDA";
      detail = "precioOferta debe ser positivo y menor que precioRegular.";
    } else if (!/^[A-Z]{3}$/.test(moneda)) {
      code = "MONEDA_NO_COMPATIBLE";
      detail = "moneda debe ser un código ISO-4217 de 3 letras.";
    }
    const row: ImportRow = {
      id: rowId,
      sku: sku || null,
      status: code ? "FAILED" : "COMPLETED",
      code,
      detail,
    };
    rows.push(row);
    if (code) errors.push(row);
  });
  return { total: rows.length, rows, errors };
}
