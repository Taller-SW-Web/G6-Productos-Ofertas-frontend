import {
  InventoryError,
  InventoryPresentationFailedError,
} from "../services/inventoryErrors";
import type { InventoryRepository } from "../services/inventoryRepository";
import type {
  AdjustManualStockRequest,
  AdjustManualStockResult,
  DashboardFiltersQuery,
  InventoryAlert,
  InventoryKpiSummary,
  InventoryLocationOption,
  LocationDistribution,
  ReceiveTransferPayload,
  RegisterInitialStock,
  StockItem,
  StockFiltersQuery,
  StockPage,
  ThresholdConfig,
  TransferFiltersQuery,
  TransferItem,
} from "../services/inventoryTypes";
import {
  toDashboardKpiSummary,
  toLocationDistributionList,
  toRecepcionTrasladoRequestDto,
  toThresholdConfig,
  toTransferItem,
  validateRecepcionResponse,
  validateTransferPresentation,
  validateTrasladoListDto,
  type TransferPresentationResolver,
  type TrasladoInventarioDto,
} from "../services/inventoryMappers";
import {
  areSameReceiveTransferPayloads,
  clearConfirmedTransferReceptionAwaitingRefresh,
  clearInFlightTransferReception,
  clearUncertainTransferReception,
  freezeReceiveTransferPayload,
  getAllConfirmedTransferReceptionsAwaitingRefresh,
  getAllConfirmedTransferReceptionsAwaitingRefreshWithDto,
  getAllUncertainTransferReceptions,
  getConfirmedTransferReceptionAwaitingRefresh,
  isTransferReceptionStorageBlocked,
  transitionToConfirmedAwaitingRefreshWithDto,
  setInFlightTransferReception,
  setUncertainTransferReception,
  setTransferReceptionScope,
  type TransferReceptionPresentationRefresh,
  type TransferReceptionWriteRecord,
} from "../services/transferReceptionAttempt";

// Adaptador HTTP del feature de inventario (OpenAPI 0.6.0-rc.1, `api-productos`).
//
// Implementa las operaciones cuyo modelo de presentación se puede completar
// SOLO con el contrato más dependencias autoritativas inyectadas:
//   - umbrales   (umbralGlobal/overrides -> ThresholdConfig) mapeo total.
//   - dashboard  (obtenerDashboardInventario -> KPIs y distribución por
//     ubicación). Los campos que el contrato no publica se exponen como `null`.
//   - traslados  (listar/obtener/recepción) con un resolvedor de presentación
//     inyectado para los campos que el contrato no transporta (código legible,
//     nombre de producto y nombres de ubicación).
//
// Las operaciones cuyo modelo exige campos que NINGUNA operación de Inventario
// devuelve (productName/categoryName/brandName, locationName, stockVersion,
// updatedAt, blockedUnits, KPIs de traslados, alertas…) se rechazan con
// `CONTRATO_BLOQUEADO`: no se completan con datos simulados.
//
// El transporte es un punto de inyección estrecho; lo aporta el cliente HTTP
// compartido del composition root (#45/#109). Este módulo NO crea un segundo
// transporte productivo ni conecta el singleton de selección por sí mismo.

export interface InventoryHttpRequest {
  method: "GET" | "PUT" | "POST" | "DELETE";
  signal?: AbortSignal;
  headers?: Readonly<Record<string, string>>;
  body?: string;
}

// El cliente compartido adapta su API a esta frontera estrecha.
export interface InventoryHttpTransport {
  request(path: string, request: InventoryHttpRequest): Promise<Response>;
}

export interface InventoryCatalogSku { sku: string; productId?: string; productName: string; categoryId: string; categoryName: string; brandId: string; brandName: string; }

export interface HttpInventoryRepositoryDependencies {
  transport: InventoryHttpTransport;
  currentUserScope?: () => string | null;
  physicalStockEnabled?: boolean;
  listCatalogSkus?: (signal?: AbortSignal) => Promise<InventoryCatalogSku[]>;
  resolveCatalogSkus?: (skus: readonly string[], signal?: AbortSignal) => Promise<InventoryCatalogSku[]>;
  getCategories?: () => Promise<{ id: string; name: string; active: boolean }[]>;
  getBrands?: () => Promise<{ id: string; name: string; active: boolean }[]>;
  // Aporta código legible, nombre de producto y nombres de ubicación desde su
  // owner autoritativo (Catálogo/ubicaciones). Si falta, los métodos de
  // traslados fallan con CONTRATO_BLOQUEADO en lugar de simular datos.
  resolveTransferPresentation?: TransferPresentationResolver;
}

export interface HttpInventoryRepository extends InventoryRepository {
  getThresholdWriteScope(): string;
  // TAC-P0-11: señal opcional para distinguir una cancelación anterior al
  // despacho HTTP de un AbortError lanzado después de invocar al transporte.
  // No forma parte del contrato OpenAPI ni del repositorio de negocio.
  receiveTransfer(
    payload: ReceiveTransferPayload,
    signal?: AbortSignal,
  ): Promise<TransferItem>;
  getTransferWriteRecord(
    transferId: string,
  ): TransferReceptionWriteRecord | null;
}

const PAGE_SIZE = 100;
const MAX_PAGES = 1000;

const BLOCKED_DETAILS = {
  getDashboardKpisFilter:
    "obtenerDashboardInventario no admite filtrar por texto libre, estado de stock, categoría o marca; quita ese filtro para consultar el agregado",
  getLocationDistribution:
    "obtenerDashboardInventario no admite filtrar por texto libre, estado de stock, categoría o marca",
  getCategories:
    "operación de Catálogo (no de Inventario); destino de la integración de filtros pendiente de definición (paginación)",
  getBrands:
    "operación de Catálogo (no de Inventario); destino de la integración de filtros pendiente de definición (paginación)",
} as const;

function blocked(operation: string, detail: string): InventoryError {
  return new InventoryError(
    "CONTRATO_BLOQUEADO",
    `Inventario no puede completar ${operation}: ${detail}.`,
  );
}

// TAC-P1-10: evidencia de frescura disponible en el contrato actual. Se compara
// el agregado autoritativo devuelto por el POST de confirmación con el DTO del
// listado. No se usan `updated_at` ni `stockVersion`: el contrato no publica una
// versión de stock en `TrasladoInventario` y un timestamp no demuestra que la
// recepción esté incluida. Un agregado distinto (incluido uno mayor por una
// recepción externa) no se considera prueba suficiente.
function sameTransferAggregate(
  confirmed: TrasladoInventarioDto,
  candidate: TrasladoInventarioDto,
): boolean {
  return (
    confirmed.traslado_id === candidate.traslado_id &&
    confirmed.sku === candidate.sku &&
    confirmed.quantity_shipped === candidate.quantity_shipped &&
    confirmed.quantity_received === candidate.quantity_received &&
    confirmed.missing_quantity === candidate.missing_quantity &&
    confirmed.source_location_id === candidate.source_location_id &&
    confirmed.target_location_id === candidate.target_location_id &&
    confirmed.estado === candidate.estado
  );
}

// La UI usa el literal "all" para representar "sin filtro". No es un valor del
// contrato: enviarlo produciría 400 (estado/target_location_id) o seleccionaría
// una categoría/marca/ubicación inexistente. Se normaliza a "ausente".
export function contractFilterValue(
  value: string | undefined,
): string | undefined {
  const normalized = value?.trim();
  if (!normalized || normalized.toLowerCase() === "all") return undefined;
  return normalized;
}

function stockObject(value: unknown): Record<string, unknown> { if (!value || typeof value !== "object" || Array.isArray(value)) throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario devolvió un saldo incompatible."); return value as Record<string, unknown>; }
function stockText(value: unknown): string { if (typeof value !== "string" || !value.trim()) throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario omitió la identidad del SKU o ubicación."); return value; }
function stockInt(value: unknown): number { if (!Number.isSafeInteger(value) || Number(value) < 0) throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario devolvió una cantidad inválida."); return Number(value); }
function toPhysicalStockItem(value: unknown): StockItem {
  const dto = stockObject(value);
  const sku = stockText(dto.sku);
  const location = stockObject(dto.ubicacion);
  if (dto.estado !== "DISPONIBLE" && dto.estado !== "STOCK_BAJO" && dto.estado !== "AGOTADO")
    throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario devolvió un estado desconocido.");
  if (dto.skuActivo !== null && typeof dto.skuActivo !== "boolean")
    throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario devolvió un ciclo de vida de SKU inválido.");
  const updatedAt = stockText(dto.actualizadoEn);
  if (!Number.isFinite(Date.parse(updatedAt)))
    throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario devolvió una fecha de saldo inválida.");
  const locationCode = typeof location.codigo === "string" && location.codigo.trim() ? location.codigo.trim() : null;
  return {
    sku, skuActive: dto.skuActivo, productName: sku, categoryName: "No disponible", brandName: "No disponible",
    locationId: stockText(location.locationId), locationCode, locationName: stockText(location.nombre),
    onHand: stockInt(dto.onHand), reserved: stockInt(dto.reserved), blocked: stockInt(dto.blocked),
    available: stockInt(dto.available), threshold: stockInt(dto.umbralEfectivo),
    status: dto.estado, stockVersion: stockInt(dto.stockVersion), updatedAt,
  };
}

function toAlertItem(value: unknown): InventoryAlert {
  const dto = stockObject(value);
  const alertaId = stockText(dto.alertaId);
  const sku = stockText(dto.sku);
  const location = stockObject(dto.ubicacion);
  const locationId = stockText(location.locationId);
  const codigo = stockText(location.codigo);
  const nombre = stockText(location.nombre);
  stockText(location.tipo);
  if (dto.estado !== "AGOTADO" && dto.estado !== "STOCK_BAJO") {
    throw new InventoryError(
      "RESPUESTA_INCOMPATIBLE",
      "Inventario devolvió un estado de alerta desconocido.",
    );
  }
  const available = stockInt(dto.available);
  const umbralEfectivo = stockInt(dto.umbralEfectivo);
  const observadoEn = stockText(dto.observadoEn);
  if (!Number.isFinite(Date.parse(observadoEn))) {
    throw new InventoryError(
      "RESPUESTA_INCOMPATIBLE",
      "Inventario devolvió una fecha de observación de alerta inválida.",
    );
  }
  const targetRoute = stockText(dto.targetRoute);

  return {
    id: alertaId,
    severity: dto.estado === "AGOTADO" ? "error" : "warning",
    title:
      dto.estado === "AGOTADO"
        ? `Stock agotado: ${sku}`
        : `Stock bajo: ${sku}`,
    message: `${nombre} (${codigo}) — Disponible: ${available}, umbral efectivo: ${umbralEfectivo}.`,
    actionLabel: "Ver saldo",
    targetRoute,
    sku,
    locationId,
  };
}

function toLocationOption(value: unknown): InventoryLocationOption {
  const dto = stockObject(value);
  const id = stockText(dto.id);
  stockText(dto.code);
  const name = stockText(dto.name);
  stockText(dto.type);
  if (typeof dto.active !== "boolean") {
    throw new InventoryError(
      "RESPUESTA_INCOMPATIBLE",
      "Inventario devolvió un estado de ubicación inválido.",
    );
  }
  return { id, name, active: dto.active };
}
function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

async function problemCode(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.clone().json();
    if (
      body !== null &&
      typeof body === "object" &&
      !Array.isArray(body) &&
      typeof (body as Record<string, unknown>).code === "string"
    )
      return (body as Record<string, string>).code;
  } catch {
    // El status HTTP clasifica el fallo cuando el cuerpo no es un Problem.
  }
  return undefined;
}

// Cada confirmación se guarda con el snapshot inmutable que la originó
// (TAC-P0-09). La identidad sola (`operationId`) NO es suficiente para
// reutilizarla: primero se compara el fingerprint completo.
interface ConfirmedReceptionRecord {
  readonly owner: string;
  readonly payload: Readonly<ReceiveTransferPayload>;
  readonly dto: TrasladoInventarioDto;
}

export function createHttpInventoryRepository(
  dependencies: HttpInventoryRepositoryDependencies,
): HttpInventoryRepository {
  const { transport, resolveTransferPresentation } = dependencies;
  const currentUserScope = dependencies.currentUserScope ?? (() => null);
  const stateKey = (owner: string, id: string) => `${encodeURIComponent(owner)}\u0000${id}`;
  setTransferReceptionScope(currentUserScope());
  // TAC-P0-02: separación explícita de tres estados de escritura por traslado:
  //   - IN_FLIGHT: escritura en curso sin respuesta recibida aún.
  //   - UNCERTAIN: respuesta perdida o fallo >=500; conserva el snapshot
  //     inmutable completo (`operationId`, `receivedAt`, `note`, cantidades).
  //   - RECONCILED: recepción confirmada con respuesta autoritativa del
  //     servidor (incluyendo la recuperación idempotente del resultado durable).
  const transferWrites = new Map<string, TransferReceptionWriteRecord>();

  // TAC-P0-05 / TAC-P0-09: DTO de confirmación persistido, indexado por
  // `operationId` y acompañado del snapshot inmutable original. Una vez que
  // Inventory confirma la recepción (200 + DTO válido), la confirmación es
  // autoritativa e independiente del enriquecimiento de presentación. Este
  // cache evita repetir el POST si `present()` (resolvedor de Catálogo/
  // ubicaciones) falla después de que la mutación ya fue persistida, pero SOLO
  // para la misma intención exacta.
  const confirmedReceptions = new Map<string, ConfirmedReceptionRecord>();

  // Hidratación desde almacenamiento persistido tras refresh/recreación del repositorio.
  for (const payload of getAllUncertainTransferReceptions()) {
    transferWrites.set(stateKey(currentUserScope() ?? "session-unavailable", payload.transferId), {
      state: "UNCERTAIN",
      payload: freezeReceiveTransferPayload(payload),
      reconciliation: "UNVERIFIABLE_BY_LIST_CONTRACT",
      updatedAt: payload.receivedAt,
    });
  }
  for (const record of getAllConfirmedTransferReceptionsAwaitingRefreshWithDto()) {
    const owner = currentUserScope() ?? "session-unavailable";
    if (!confirmedReceptions.has(stateKey(owner, record.payload.operationId))) {
      confirmedReceptions.set(stateKey(owner, record.payload.operationId), {
        owner,
        payload: freezeReceiveTransferPayload(record.payload),
        dto: record.dto,
      });
    }
    transferWrites.set(stateKey(currentUserScope() ?? "session-unavailable", record.payload.transferId), {
      state: "RECONCILED",
      payload: freezeReceiveTransferPayload(record.payload),
      reconciliation: "CONFIRMED_BY_IDEMPOTENT_RETRY",
      updatedAt: record.dto.updated_at,
      presentationRefresh: "AWAITING",
    });
  }
  for (const payload of getAllConfirmedTransferReceptionsAwaitingRefresh()) {
    if (getAllConfirmedTransferReceptionsAwaitingRefreshWithDto().some((r) => r.payload.transferId === payload.transferId)) {
      continue;
    }
    transferWrites.set(stateKey(currentUserScope() ?? "session-unavailable", payload.transferId), {
      state: "RECONCILED",
      payload: freezeReceiveTransferPayload(payload),
      reconciliation: "CONFIRMED_BY_IDEMPOTENT_RETRY",
      updatedAt: payload.receivedAt,
      presentationRefresh: "AWAITING",
    });
  }

  function setPresentationRefresh(
    owner: string,
    transferId: string,
    status: TransferReceptionPresentationRefresh,
  ): void {
    const key = stateKey(owner, transferId);
    const record = transferWrites.get(key);
    if (!record || record.presentationRefresh === status) return;
    transferWrites.set(key, { ...record, presentationRefresh: status });
  }

  function hydrateOwnerState(owner: string): void {
    for (const payload of getAllUncertainTransferReceptions()) {
      transferWrites.set(stateKey(owner, payload.transferId), { state: "UNCERTAIN", payload: freezeReceiveTransferPayload(payload), reconciliation: "UNVERIFIABLE_BY_LIST_CONTRACT", updatedAt: payload.receivedAt });
    }
    for (const record of getAllConfirmedTransferReceptionsAwaitingRefreshWithDto()) {
      const operationKey = stateKey(owner, record.payload.operationId);
      if (!confirmedReceptions.has(operationKey)) confirmedReceptions.set(operationKey, { owner, payload: freezeReceiveTransferPayload(record.payload), dto: record.dto });
      transferWrites.set(stateKey(owner, record.payload.transferId), { state: "RECONCILED", payload: freezeReceiveTransferPayload(record.payload), reconciliation: "CONFIRMED_BY_IDEMPOTENT_RETRY", updatedAt: record.dto.updated_at, presentationRefresh: "AWAITING" });
    }
  }

  type WriteKind = "reception" | "threshold" | "stock-initial" | "stock-adjustment";
  function uncertainWriteMessage(writeKind: WriteKind): string {
    if (writeKind === "stock-adjustment")
      return "No se confirmó la actualización de stock. Puedes recargar el saldo o reintentar la misma operación.";
    if (writeKind === "stock-initial")
      return "No se confirmó el stock inicial. Puedes consultar el saldo o repetir el mismo intento.";
    return writeKind === "threshold"
      ? "El umbral podría haberse actualizado, pero no se confirmó el resultado. Consulta el valor actual antes de continuar."
      : "No se confirmó el resultado de la recepción. Consulta el traslado antes de reintentar.";
  }

  async function send(
    path: string,
    request: InventoryHttpRequest,
    write: boolean,
    writeKind: WriteKind = "reception",
  ): Promise<Response> {
    // TAC-P0-11: esta comprobación ocurre ANTES de invocar al transporte. Si la
    // señal ya estaba abortada, la cancelación es verificablemente anterior al
    // despacho y no puede confundirse con un resultado incierto.
    request.signal?.throwIfAborted();
    let response: Response;
    try {
      response = await transport.request(path, request);
    } catch (error) {
      // TAC-P0-12: en una escritura, cualquier excepción posterior a la
      // invocación del transporte (incluida InventoryError lanzada por el
      // transporte, AbortError, TypeError o error de red) no puede tratarse como
      // rechazo definitivo. El POST/PUT pudo haberse aplicado.
      if (write)
        throw new InventoryError(
          "RESULTADO_INCIERTO",
          uncertainWriteMessage(writeKind),
        );
      if (error instanceof InventoryError) throw error;
      if (request.signal?.aborted || isAbort(error)) throw error;
      throw new InventoryError(
        "SERVICIO_NO_DISPONIBLE",
        "Inventario no respondió a la consulta.",
      );
    }

    const thresholdDelete204 = write && writeKind === "threshold" && request.method === "DELETE" && response.status === 204;
    if (thresholdDelete204) return response;
    if (response.ok) {
      if (response.status !== 200)
        throw new InventoryError(
          write ? "RESULTADO_INCIERTO" : "RESPUESTA_INCOMPATIBLE",
          write
            ? uncertainWriteMessage(writeKind)
            : "Inventario no devolvió la confirmación HTTP prevista por el contrato.",
        );
      return response;
    }

    const status = response.status;
    const code = await problemCode(response);
    if (status === 401)
      throw new InventoryError(
        "NO_AUTENTICADO",
        "Inventario rechazó la autorización.",
      );
    if (status === 403)
      throw new InventoryError(
        "SIN_PERMISO",
        "Tu rol no permite esta operación de inventario.",
      );
    if (status === 404 && code === "TRASLADO_NO_ENCONTRADO")
      throw new InventoryError(
        "TRASLADO_NO_ENCONTRADO",
        "El traslado ya no está disponible.",
      );
    if (writeKind === "stock-initial" && status === 404 && code === "SKU_NO_ENCONTRADO")
      throw new InventoryError("SKU_NO_ENCONTRADO", "El SKU no existe para el producto indicado.");
    if (writeKind === "stock-adjustment" && status === 404 && code === "SKU_NO_ENCONTRADO")
      throw new InventoryError("SKU_NO_ENCONTRADO", "No se encontró el SKU, el producto asociado o el saldo en ALM-LURIN.");
    if (status === 409) {
      if (writeKind === "stock-adjustment") {
        if (code === "VERSION_STALE")
          throw new InventoryError("VERSION_STALE", "El saldo cambió desde la última lectura. Recarga el saldo y vuelve a confirmar.");
        throw new InventoryError("IDEMPOTENCY_CONFLICT", "La clave de idempotencia del ajuste ya se usó con otro actor o datos distintos.");
      }
      if (writeKind === "stock-initial") {
        if (code === "STOCK_INICIAL_YA_REGISTRADO")
          throw new InventoryError("STOCK_INICIAL_YA_REGISTRADO", "Este saldo ya tiene existencias o movimientos.");
        throw new InventoryError("IDEMPOTENCY_CONFLICT", "El identificador del ingreso inicial ya se usó con otros datos.");
      }
      if (code === "TRASLADO_NO_RECIBIBLE")
        throw new InventoryError(
          "TRASLADO_NO_RECIBIBLE",
          "El traslado ya está cerrado o no admite nuevas recepciones.",
        );
      throw new InventoryError(
        "IDEMPOTENCY_CONFLICT",
        "La identidad de esta recepción ya se usó con otra intención.",
      );
    }
    if (status === 422) {
      if (writeKind === "stock-adjustment") {
        if (code === "TARGET_BELOW_COMMITTED_UNITS")
          throw new InventoryError(code, "El nuevo stock físico no puede ser menor que reservado + bloqueado.");
        if (code === "UBICACION_NO_ENCONTRADA")
          throw new InventoryError(code, "La ubicación ALM-LURIN no existe o está inactiva.");
        if (code === "SKU_NO_ELEGIBLE_AJUSTE")
          throw new InventoryError(code, "Este SKU no es elegible para ajuste manual en su estado actual.");
        if (code === "AJUSTE_SIN_CAMBIOS")
          throw new InventoryError(code, "El nuevo stock físico es igual al saldo físico actual.");
        throw new InventoryError("VALIDACION", "Inventario rechazó el ajuste de stock. Revisa los datos ingresados.");
      }
      if (writeKind === "stock-initial") {
        if (code === "PRODUCTO_NO_BORRADOR")
          throw new InventoryError(code, "El producto ya no está en borrador.");
        if (code === "SKU_NO_PREPARADO")
          throw new InventoryError(code, "El SKU aún no está preparado en Inventario.");
        throw new InventoryError(
          "VALIDACION",
          code === "UBICACION_NO_ENCONTRADA"
            ? "La ubicación ALM-LURIN debe estar activa."
            : "Catálogo debe confirmar que el SKU simple está preparado y sigue en borrador.",
        );
      }
      if (code === "CANTIDAD_RECIBIDA_EXCEDE_TRASLADO")
        throw new InventoryError(
          "CANTIDAD_RECIBIDA_EXCEDE_TRASLADO",
          "La recepción supera la cantidad pendiente del traslado.",
        );
      if (code === "DISPOSICION_RECEPCION_INVALIDA")
        throw new InventoryError(
          "DISPOSICION_RECEPCION_INVALIDA",
          "La disposición de recepción no es válida para la operación.",
        );
      throw new InventoryError(
        "VALIDACION",
        "Inventario rechazó los datos enviados. Revisa el formulario.",
      );
    }
    if (status === 400)
      throw new InventoryError(
        "VALIDACION",
        "Inventario rechazó los datos enviados. Revisa el formulario.",
      );
    if (write && (status >= 500 || status === 408))
      throw new InventoryError(
        "RESULTADO_INCIERTO",
        uncertainWriteMessage(writeKind),
      );
    throw new InventoryError(
      "SERVICIO_NO_DISPONIBLE",
      "Inventario no pudo completar la operación.",
    );
  }

  async function json(
    path: string,
    request: InventoryHttpRequest,
    write: boolean,
    writeKind: WriteKind = "reception",
  ): Promise<unknown> {
    const response = await send(path, request, write, writeKind);
    try {
      const body: unknown = await response.json();
      if (body === null) throw new Error("Respuesta sin DTO");
      return body;
    } catch {
      throw new InventoryError(
        write ? "RESULTADO_INCIERTO" : "RESPUESTA_INCOMPATIBLE",
        write
          ? uncertainWriteMessage(writeKind)
          : "Inventario devolvió una respuesta ilegible.",
      );
    }
  }

  async function present(dto: TrasladoInventarioDto): Promise<TransferItem> {
    if (!resolveTransferPresentation)
      throw blocked(
        "traslados",
        "falta el resolvedor autoritativo de presentación (Catálogo/ubicaciones)",
      );
    const presentation = validateTransferPresentation(
      await resolveTransferPresentation(dto),
    );
    return toTransferItem(dto, presentation);
  }

  // TAC-P0-08: la presentación corre DESPUÉS de la confirmación autoritativa.
  // Un fallo de enriquecimiento NO es un fallo de la mutación: se propaga un
  // error tipado (`InventoryPresentationFailedError`) para que hook y formulario
  // bloqueen nuevas intenciones y refresquen la vista sin repetir el POST.
  async function presentConfirmed(
    owner: string,
    payload: Readonly<ReceiveTransferPayload>,
    dto: TrasladoInventarioDto,
  ): Promise<TransferItem> {
    try {
      const item = await present(dto);
      if ((currentUserScope() ?? "session-unavailable") !== owner) throw new InventoryError("NO_AUTENTICADO", "La sesión cambió durante el enriquecimiento; no se presenta la recepción anterior.");
      return item;
    } catch (error) {
      // TAC-P1-10: deja constancia de que la confirmación existe pero la vista
      // todavía no tiene evidencia de frescura. No libera el bloqueo.
      setPresentationRefresh(owner, payload.transferId, "AWAITING");
      throw new InventoryPresentationFailedError(
        payload.transferId,
        payload.operationId,
        error,
      );
    }
  }

  function transferQuery(
    filters: TransferFiltersQuery | undefined,
    pagina: number,
  ): string {
    const params = new URLSearchParams();
    const status = contractFilterValue(filters?.status);
    const targetLocationId = contractFilterValue(filters?.targetLocationId);
    if (status) params.set("estado", status);
    if (targetLocationId) params.set("target_location_id", targetLocationId);
    params.set("pagina", String(pagina));
    params.set("tamanio", String(PAGE_SIZE));
    return params.toString();
  }

  async function readTransfers(
    filters: TransferFiltersQuery | undefined,
  ): Promise<TransferItem[]> {
    const owner = currentUserScope() ?? "session-unavailable";
    setTransferReceptionScope(owner);
    hydrateOwnerState(owner);
    const collected: TrasladoInventarioDto[] = [];
    const seenTransferIds = new Set<string>();
    let pagina = 1;
    let expectedTotal: number | null = null;
    for (;;) {
      const body = await json(
        `/api/v1/inventario/traslados?${transferQuery(filters, pagina)}`,
        { method: "GET" },
        false,
      );
      if ((currentUserScope() ?? "session-unavailable") !== owner) throw new InventoryError("NO_AUTENTICADO", "La sesión cambió durante la lectura de traslados; la respuesta no se aplica a la sesión actual.");
      if ((currentUserScope() ?? "session-unavailable") !== owner) throw new InventoryError("NO_AUTENTICADO", "La sesión cambió durante la lectura de traslados; la respuesta anterior no se aplicó al usuario actual.");
      const page = validateTrasladoListDto(body);
      if (page.pagina !== pagina)
        throw new InventoryError(
          "RESPUESTA_INCOMPATIBLE",
          "Inventario devolvió una página de traslados distinta a la solicitada.",
        );
      if (page.tamanio !== PAGE_SIZE)
        throw new InventoryError(
          "RESPUESTA_INCOMPATIBLE",
          "Inventario devolvió un tamaño de página incoherente.",
        );
      if (expectedTotal === null) expectedTotal = page.total;
      else if (page.total !== expectedTotal)
        throw new InventoryError(
          "RESPUESTA_INCOMPATIBLE",
          "Inventario cambió el total de traslados durante la paginación.",
        );
      for (const item of page.items) {
        if (seenTransferIds.has(item.traslado_id))
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "Inventario devolvió un traslado duplicado entre páginas.",
          );
        seenTransferIds.add(item.traslado_id);
      }
      collected.push(...page.items);
      if (collected.length > page.total)
        throw new InventoryError(
          "RESPUESTA_INCOMPATIBLE",
          "Inventario devolvió más traslados que el total declarado.",
        );
      if (collected.length === page.total) break;
      if (page.items.length === 0 || pagina >= MAX_PAGES)
        throw new InventoryError(
          "RESPUESTA_INCOMPATIBLE",
          "Inventario devolvió una paginación de traslados incoherente.",
        );
      pagina += 1;
    }
    // TAC-P0-02: `GET /api/v1/inventario/traslados` devuelve solo el estado
    // agregado del traslado (`quantity_received`, `estado`) y NO identifica qué
    // `operation_id` fue aplicado. Por tanto, la lectura general NO elimina el
    // estado `UNCERTAIN` ni habilita una segunda recepción con otro
    // `operationId`; deja constancia explícita de que la conciliación por
    // listado no es concluyente.
    for (const dto of collected) {
      setTransferReceptionScope(owner);
      const current = transferWrites.get(stateKey(owner, dto.traslado_id));
      if (current?.state === "UNCERTAIN") {
        transferWrites.set(stateKey(owner, dto.traslado_id), {
          ...current,
          reconciliation: "UNVERIFIABLE_BY_LIST_CONTRACT",
          updatedAt: dto.updated_at,
        });
      }
    }
    const items = await Promise.all(collected.map((dto) => present(dto)));
    if ((currentUserScope() ?? "session-unavailable") !== owner) throw new InventoryError("NO_AUTENTICADO", "La sesión cambió durante la lectura; los datos anteriores no se presentan.");
    // TAC-P1-10: solo un listado COMPLETO, presentable y con el agregado
    // coherente con la confirmación libera el bloqueo. Un HTTP 200 con saldo
    // anterior no demuestra que la recepción esté reflejada; en ese caso el
    // bloqueo permanece y se registra `UNVERIFIABLE_BY_AGGREGATE`
    // (BLOQUEADO_ESPECÍFICO). Esto no aplica a `UNCERTAIN`, que sigue sin
    // liberarse por listado (ver bloque anterior).
    for (const dto of collected) {
      const awaiting = getConfirmedTransferReceptionAwaitingRefresh(
        dto.traslado_id,
      );
      if (!awaiting) continue;
      let confirmed = confirmedReceptions.get(stateKey(owner, awaiting.operationId));
      if (!confirmed) {
        const persistedWithDto = getAllConfirmedTransferReceptionsAwaitingRefreshWithDto().find(
          (record) => record.payload.transferId === dto.traslado_id && record.payload.operationId === awaiting.operationId,
        );
        if (persistedWithDto) {
          confirmed = { owner, payload: persistedWithDto.payload, dto: persistedWithDto.dto };
          confirmedReceptions.set(stateKey(owner, persistedWithDto.payload.operationId), confirmed);
        }
      }
      if (confirmed && sameTransferAggregate(confirmed.dto, dto)) {
        setTransferReceptionScope(owner);
        clearConfirmedTransferReceptionAwaitingRefresh(dto.traslado_id);
        setPresentationRefresh(owner, dto.traslado_id, "REFRESHED");
      } else {
        setPresentationRefresh(
          owner,
          dto.traslado_id,
          "UNVERIFIABLE_BY_AGGREGATE",
        );
      }
    }
    return items;
  }

  const dashboardReads = new Map<string, Promise<unknown>>();
  function readDashboard(filters: DashboardFiltersQuery | undefined): Promise<unknown> {
    const path = dashboardPath(filters);
    const identity = currentUserScope();
    const key = `${identity ?? "anonymous"}:${path}`;
    const existing = dashboardReads.get(key);
    if (existing) return existing;
    const pending = json(path, { method: "GET" }, false).finally(() => {
      if (dashboardReads.get(key) === pending) dashboardReads.delete(key);
    });
    dashboardReads.set(key, pending);
    return pending;
  }

  function dashboardPath(filters: DashboardFiltersQuery | undefined): string {
    const params = new URLSearchParams();
    const locationId = contractFilterValue(filters?.locationId);
    if (locationId) params.set("locationId", locationId);
    const query = params.toString();
    return query
      ? `/api/v1/inventario/dashboard?${query}`
      : "/api/v1/inventario/dashboard";
  }

  function assertDashboardFiltersSupported(
    operation: string,
    filters: DashboardFiltersQuery | undefined,
  ): void {
    // `obtenerDashboardInventario` no publica filtro por texto libre ni por
    // estado de stock. Enviar esos filtros devolvería un agregado distinto al
    // solicitado, así que se rechaza en lugar de mostrar datos no verificables
    // como si correspondieran a la selección.
    const search = contractFilterValue(filters?.search);
    const status = contractFilterValue(filters?.status);
    // OpenAPI enumera categoría y marca, pero el provider actual rechaza ambos.
    const category = contractFilterValue(filters?.category);
    const brand = contractFilterValue(filters?.brand);
    if (search || status || category || brand)
      throw blocked(operation, BLOCKED_DETAILS.getDashboardKpisFilter);
  }

  async function readPhysicalStockPage(filters: StockFiltersQuery, page: number, size: number, signal?: AbortSignal): Promise<StockPage> {
    if (dependencies.physicalStockEnabled === false)
      throw blocked("getStockPage", "La consulta administrativa de saldos requiere Backend #222 habilitado.");
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(size) || size < 1 || size > PAGE_SIZE)
      throw new InventoryError("VALIDACION", "La página de saldos solicitada no es válida.");
    const sku = filters.search?.trim() || undefined;
    const locationId = contractFilterValue(filters.locationId);
    const status = contractFilterValue(filters.status);
    const params = new URLSearchParams({ tamanio: String(size) });
    if (sku) params.set("sku", sku);
    if (locationId) params.set("locationId", locationId);
    if (status) params.set("estado", status);
    params.set("pagina", String(page));
    signal?.throwIfAborted();
    const response = stockObject(await json(`/api/v1/inventario/administracion/saldos?${params}`, { method: "GET", signal }, false));
    const meta = stockObject(response.meta);
    const total = stockInt(meta.total);
    const pages = Math.ceil(total / size);
    const expectedLength = page > pages ? 0 : Math.min(size, total - (page - 1) * size);
    if (!Array.isArray(response.items) || meta.pagina !== page || meta.tamanio !== size ||
      meta.totalPaginas !== pages || response.items.length !== expectedLength)
      throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario devolvió una página de saldos físicos inconsistente.");
    const items = response.items.map(toPhysicalStockItem);
    if (new Set(items.map(item => JSON.stringify([item.sku, item.locationId]))).size !== items.length ||
      items.some(item => (sku && sku !== item.sku) || (locationId && locationId !== item.locationId) || (status && status !== item.status)))
      throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario devolvió un saldo duplicado o ajeno a los filtros.");
    return { items, total, pages };
  }

  async function decorateStock(items: StockItem[], signal?: AbortSignal): Promise<StockItem[]> {
    if (!items.length || (!dependencies.resolveCatalogSkus && !dependencies.listCatalogSkus)) return items;
    const owner = currentUserScope();
    try {
      const metadata = new Map((await (dependencies.resolveCatalogSkus
        ? dependencies.resolveCatalogSkus(items.map(item => item.sku), signal)
        : dependencies.listCatalogSkus!(signal))).map(item => [item.sku, item]));
      if (currentUserScope() !== owner) throw new InventoryError("NO_AUTENTICADO", "La sesión cambió durante la consulta de Catálogo.");
      return items.map(item => {
        const commercial = metadata.get(item.sku);
        return commercial ? { ...item, productId: commercial.productId ?? item.productId ?? null, productName: commercial.productName, categoryName: commercial.categoryName, brandName: commercial.brandName } :
          { ...item, categoryName: "Referencia no encontrada en Catálogo", brandName: "Sin referencia comercial" };
      });
    } catch (error) {
      if (signal?.aborted || currentUserScope() !== owner) throw error;
      return items.map(item => ({ ...item, categoryName: "Catálogo temporalmente no disponible", brandName: "Identidad sin verificar" }));
    }
  }

  let locationLoad: { owner: string | null; at: number; promise: Promise<InventoryLocationOption[]> } | undefined;

  return {
    getThresholdWriteScope: () => currentUserScope() ?? "session-unavailable",
    getThresholds(): Promise<ThresholdConfig> {
      return json("/api/v1/inventario/umbrales", { method: "GET" }, false).then(
        toThresholdConfig,
      );
    },

    async updateGlobalThreshold(threshold: number): Promise<ThresholdConfig> {
      if (!Number.isSafeInteger(threshold) || threshold < 0) throw new InventoryError("VALIDACION", "El umbral debe ser un entero no negativo.");
      return json(
        "/api/v1/inventario/umbrales/global",
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ umbral: threshold }),
        },
        true,
        "threshold",
      ).then((body) => {
        try {
          return toThresholdConfig(body);
        } catch {
          throw new InventoryError(
            "RESULTADO_INCIERTO",
            uncertainWriteMessage("threshold"),
          );
        }
      });
    },

    async updateSkuThreshold(
      sku: string,
      threshold: number,
    ): Promise<ThresholdConfig> {
      if (!sku.trim() || !Number.isSafeInteger(threshold) || threshold < 0) throw new InventoryError("VALIDACION", "El SKU debe existir y el umbral debe ser un entero no negativo.");
      return json(
        `/api/v1/inventario/umbrales/skus/${encodeURIComponent(sku)}`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ umbral: threshold }),
        },
        true,
        "threshold",
      ).then((body) => {
        try {
          return toThresholdConfig(body);
        } catch {
          throw new InventoryError(
            "RESULTADO_INCIERTO",
            uncertainWriteMessage("threshold"),
          );
        }
      });
    },

    async removeSkuThresholdOverride(sku: string): Promise<void> {
      if (!sku.trim()) throw new InventoryError("VALIDACION", "El SKU debe existir.");
      await send(`/api/v1/inventario/umbrales/skus/${encodeURIComponent(sku)}`, { method: "DELETE" }, true, "threshold");
    },

    getTransferWriteRecord(
      transferId: string,
    ): TransferReceptionWriteRecord | null {
      setTransferReceptionScope(currentUserScope());
      const owner = currentUserScope() ?? "session-unavailable";
      setTransferReceptionScope(owner);
      return transferWrites.get(stateKey(owner, transferId)) ?? null;
    },

    getTransfers(filters?: TransferFiltersQuery): Promise<TransferItem[]> {
      return readTransfers(filters);
    },

    async receiveTransfer(
      payload,
      signal?: AbortSignal,
    ): Promise<TransferItem> {
      const owner = currentUserScope() ?? "session-unavailable";
      setTransferReceptionScope(owner);
      hydrateOwnerState(owner);
      const key = payload.transferId;
      const scopedTransferKey = stateKey(owner, key);
      const scopedOperationKey = stateKey(owner, payload.operationId);
      const frozenPayload = freezeReceiveTransferPayload(payload);
      const currentRecord = transferWrites.get(scopedTransferKey);
      const wasUncertainRetry = currentRecord?.state === "UNCERTAIN";

      if (currentRecord?.state === "IN_FLIGHT") {
        throw new InventoryError(
          "OPERACION_EN_CURSO",
          "Ya hay una recepción en curso para este traslado; no se inicia una segunda operación.",
        );
      }

      // TAC-P0-05 / TAC-P0-09: la identidad ya fue confirmada. Antes de
      // devolver el resultado durable se compara el snapshot COMPLETO
      // (transferId, cantidad, disposición, cierre final, fecha y nota). Una
      // identidad reutilizada con otra intención nunca devuelve la confirmación
      // anterior: se rechaza como conflicto de idempotencia.
      const confirmed = confirmedReceptions.get(scopedOperationKey);
      if (confirmed) {
        if (
          confirmed.dto.traslado_id !== frozenPayload.transferId ||
          !areSameReceiveTransferPayloads(confirmed.payload, frozenPayload)
        ) {
          throw new InventoryError(
            "IDEMPOTENCY_CONFLICT",
            "La identidad de esta recepción ya fue confirmada con otra intención (traslado, cantidad, disposición, cierre final, fecha o nota). No se devuelve un resultado ajeno a la solicitud.",
          );
        }
        if ((currentUserScope() ?? "session-unavailable") !== owner) throw new InventoryError("NO_AUTENTICADO", "La sesión cambió; no se presenta la confirmación de otro usuario.");
        return presentConfirmed(owner, frozenPayload, confirmed.dto);
      }

      const confirmedAwaitingPayload = getConfirmedTransferReceptionAwaitingRefresh(key);
      if (confirmedAwaitingPayload) {
        if (confirmedAwaitingPayload.operationId !== frozenPayload.operationId) {
          throw new InventoryError(
            "PRESENTACION_FALLIDA",
            "La recepción anterior ya fue confirmada por Inventory. Actualiza la bandeja para reflejar el saldo real del traslado antes de registrar otra recepción parcial.",
          );
        }
        if (!areSameReceiveTransferPayloads(confirmedAwaitingPayload, frozenPayload)) {
          throw new InventoryError(
            "IDEMPOTENCY_CONFLICT",
            "La identidad de esta recepción ya fue confirmada con otra intención (traslado, cantidad, disposición, cierre final, fecha o nota). No se devuelve un resultado ajeno a la solicitud.",
          );
        }
      }

      if (currentRecord?.state === "UNCERTAIN") {
        if (currentRecord.payload.operationId !== frozenPayload.operationId) {
          throw new InventoryError(
            "RESULTADO_INCIERTO",
            "El resultado de la recepción anterior sigue sin reconciliación concluyente (el listado general no informa operation_id). Reintenta exactamente la misma operación para recuperar su confirmación.",
          );
        }
        if (!areSameReceiveTransferPayloads(currentRecord.payload, frozenPayload)) {
          throw new InventoryError(
            "RESULTADO_INCIERTO",
            "No se puede alterar cantidad, disposición, cierre final, fecha ni nota mientras la recepción anterior tenga resultado incierto. Reintenta la solicitud inmutable original.",
          );
        }
      }

      if (isTransferReceptionStorageBlocked(key)) {
        throw new InventoryError(
          "CONTRATO_BLOQUEADO",
          "El registro persistido de recepción está corrupto o no se pudo validar; no se genera una nueva operación.",
        );
      }

      const priorReconciliation =
        currentRecord?.state === "UNCERTAIN" ? currentRecord.reconciliation : "NONE";

      // TAC-P0-06: persistir IN_FLIGHT antes del envío. Si falla el almacenamiento,
      // no se despacha el POST.
      setInFlightTransferReception(frozenPayload);

      transferWrites.set(scopedTransferKey, {
        state: "IN_FLIGHT",
        payload: frozenPayload,
        reconciliation: priorReconciliation,
        updatedAt: frozenPayload.receivedAt,
      });

      // Fase A — envío autoritativo. Un fallo aquí NO acredita si la mutación se
      // aplicó o no; se transiciona según la matriz (TAC-P1-07).
      let body: unknown;
      try {
        body = await json(
          `/api/v1/inventario/traslados/${encodeURIComponent(key)}/recepciones`,
          {
            method: "POST",
            ...(signal ? { signal } : {}),
            headers: {
              "content-type": "application/json",
              "Idempotency-Key": frozenPayload.operationId,
            },
            body: JSON.stringify(toRecepcionTrasladoRequestDto(frozenPayload)),
          },
          true,
        );
      } catch (error) {
        setTransferReceptionScope(owner);
        // TAC-P1-07: estando en UNCERTAIN, ningún error (red, 5xx, 4xx incluido
        // 409 IDEMPOTENCY_CONFLICT) libera el bloqueo; solo lo hace un 200 con
        // DTO válido. En primer intento, un error incierto conserva UNCERTAIN y
        // un 4xx definitivo limpia el registro.
        if (wasUncertainRetry) {
          setUncertainTransferReception(frozenPayload);
          transferWrites.set(scopedTransferKey, {
            state: "UNCERTAIN",
            payload: frozenPayload,
            reconciliation: priorReconciliation,
            updatedAt: frozenPayload.receivedAt,
          });
        } else if (
          error instanceof InventoryError &&
          error.code === "RESULTADO_INCIERTO"
        ) {
          setUncertainTransferReception(frozenPayload);
          transferWrites.set(scopedTransferKey, {
            state: "UNCERTAIN",
            payload: frozenPayload,
            reconciliation: "NONE",
            updatedAt: frozenPayload.receivedAt,
          });
        } else {
          clearUncertainTransferReception(key, frozenPayload.operationId);
          transferWrites.delete(scopedTransferKey);
        }
        clearInFlightTransferReception(key, frozenPayload.operationId);
        throw error;
      }
      setTransferReceptionScope(owner);

      // Fase B — validar el DTO de confirmación. Si es incompatible, el resultado
      // no se puede determinar: la mutación pudo aplicarse, se preserva UNCERTAIN.
      let traslado: TrasladoInventarioDto;
      try {
        const confirmation = validateRecepcionResponse(body);
        // TAC-P0-09: el DTO de confirmación debe corresponder a ESTA solicitud.
        // Si el `operation_id` o el `traslado_id` devueltos no coinciden, la
        // mutación no se puede declarar confirmada y se preserva UNCERTAIN.
        if (
          confirmation.operationId !== frozenPayload.operationId ||
          confirmation.traslado.traslado_id !== frozenPayload.transferId ||
          confirmation.receivedQuantity !== frozenPayload.quantityReceived ||
          confirmation.disposition !== frozenPayload.disposition
        ) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "Inventario devolvió una confirmación que no corresponde a la solicitud original. No se declara la operación como confirmada.",
          );
        }
        traslado = confirmation.traslado;
      } catch (error) {
        setTransferReceptionScope(owner);
        setUncertainTransferReception(frozenPayload);
        transferWrites.set(scopedTransferKey, {
          state: "UNCERTAIN",
          payload: frozenPayload,
          reconciliation: priorReconciliation,
          updatedAt: frozenPayload.receivedAt,
        });
        throw error;
      }

      // Fase C — registrar la confirmación autoritativa ANTES del enriquecimiento
      // de presentación (TAC-P0-05 / TAC-P0-09). Transición única persistente
      // de IN_FLIGHT/UNCERTAIN a confirmación pendiente de refresco.
      // NO se eliminan ni persisten estados intermedios vacíos que dejen al traslado sin identidad.
      confirmedReceptions.set(scopedOperationKey, {
        owner,
        payload: frozenPayload,
        dto: traslado,
      });
      transferWrites.set(scopedTransferKey, {
        state: "RECONCILED",
        payload: frozenPayload,
        reconciliation: "CONFIRMED_BY_IDEMPOTENT_RETRY",
        updatedAt: traslado.updated_at,
      });
      transitionToConfirmedAwaitingRefreshWithDto(frozenPayload, traslado);
      if ((currentUserScope() ?? "session-unavailable") !== owner) throw new InventoryError("NO_AUTENTICADO", "La recepción quedó confirmada bajo su propietario original; la sesión cambió y no se muestra en la sesión actual.");

      // Fase D — enriquecimiento de presentación (no autoritativo). Si falla, la
      // mutación YA está confirmada y el estado permanece RECONCILED; el POST no
      // se repite (el reintento con la misma identidad devuelve el cache).
      return presentConfirmed(owner, frozenPayload, traslado);
    },

    async getStockPage(filters, page, size, signal) {
      const result = await readPhysicalStockPage(filters, page, size, signal);
      return { ...result, items: await decorateStock(result.items, signal) };
    },

    async getStockItems(filters?: StockFiltersQuery, signal?: AbortSignal): Promise<StockItem[]> {
      const category = contractFilterValue(filters?.category);
      const brand = contractFilterValue(filters?.brand);
      const output: StockItem[] = [];
      const seen = new Set<string>();
      let total: number | undefined;
      for (let page = 1; total === undefined || output.length < total; page++) {
        if (page > MAX_PAGES) throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario excedió el límite de paginación. Aplica un filtro de saldo.");
        const result = await readPhysicalStockPage(filters ?? {}, page, PAGE_SIZE, signal);
        if (total !== undefined && total !== result.total)
          throw new InventoryError("RESPUESTA_INCOMPATIBLE", "El total de saldos cambió durante la consulta.");
        total = result.total;
        for (const item of result.items) {
          const key = JSON.stringify([item.sku, item.locationId]);
          if (seen.has(key)) throw new InventoryError("RESPUESTA_INCOMPATIBLE", "Inventario repitió un saldo en páginas distintas.");
          seen.add(key);
          output.push(item);
        }
      }
      if (category || brand) {
        if (!dependencies.resolveCatalogSkus && !dependencies.listCatalogSkus) throw blocked("getStockItems", "Los filtros de categoría y marca necesitan metadatos de Catálogo.");
        const catalog = new Map((await (dependencies.resolveCatalogSkus
          ? dependencies.resolveCatalogSkus(output.map(item => item.sku), signal)
          : dependencies.listCatalogSkus!(signal))).map(item => [item.sku, item]));
        return output.flatMap(item => {
          const metadata = catalog.get(item.sku);
          return metadata && (!category || category === metadata.categoryId) && (!brand || brand === metadata.brandId)
            ? [{ ...item, productId: metadata.productId ?? item.productId ?? null, productName: metadata.productName, categoryName: metadata.categoryName, brandName: metadata.brandName }]
            : [];
        });
      }
      return decorateStock(output, signal);
    },

    async registerInitialStock(input: RegisterInitialStock): Promise<string> {
      const body = await json(
        "/api/v1/inventario/administracion/stock-inicial",
        {
          method: "POST",
          headers: { "Idempotency-Key": input.operation_id, "Content-Type": "application/json" },
          body: JSON.stringify(input),
        },
        true,
        "stock-initial",
      );
      const result = body as Partial<Record<string, unknown>>;
      if (
        result.operation_id !== input.operation_id || result.sku !== input.sku ||
        result.source_ref !== input.source_ref ||
        typeof result.movement_id !== "string" ||
        !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(result.movement_id) ||
        typeof result.location_id !== "string" || !result.location_id ||
        result.on_hand !== input.quantity || result.available !== input.quantity ||
        result.reserved !== 0 || result.blocked !== 0 || result.stock_version !== 1
      ) {
        throw new InventoryError("RESULTADO_INCIERTO", uncertainWriteMessage("stock-initial"));
      }
      return result.movement_id;
    },

    async adjustManualStock(input: AdjustManualStockRequest): Promise<AdjustManualStockResult> {
      const body = await json(
        "/api/v1/inventario/administracion/ajustes-stock",
        {
          method: "POST",
          headers: { "Idempotency-Key": input.operation_id, "Content-Type": "application/json" },
          body: JSON.stringify(input),
        },
        true,
        "stock-adjustment",
      );
      const result = body as Partial<Record<string, unknown>>;
      const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
      if (
        result.operation_id !== input.operation_id ||
        result.sku !== input.sku ||
        result.source_ref !== input.source_ref ||
        typeof result.movement_id !== "string" || !uuidPattern.test(result.movement_id) ||
        typeof result.location_id !== "string" || !uuidPattern.test(result.location_id) ||
        result.on_hand !== input.target_on_hand ||
        typeof result.reserved !== "number" || !Number.isSafeInteger(result.reserved) || result.reserved < 0 ||
        typeof result.blocked !== "number" || !Number.isSafeInteger(result.blocked) || result.blocked < 0 ||
        typeof result.available !== "number" || !Number.isSafeInteger(result.available) ||
        result.available !== input.target_on_hand - result.reserved - result.blocked ||
        typeof result.stock_version !== "number" || !Number.isSafeInteger(result.stock_version) || result.stock_version < 1
      ) {
        throw new InventoryError("RESULTADO_INCIERTO", uncertainWriteMessage("stock-adjustment"));
      }
      return {
        operation_id: result.operation_id,
        movement_id: result.movement_id,
        sku: result.sku,
        location_id: result.location_id,
        source_ref: result.source_ref,
        on_hand: result.on_hand,
        reserved: result.reserved,
        blocked: result.blocked,
        available: result.available,
        stock_version: result.stock_version,
      };
    },

    async getStockDetail(sku: string, locationId: string): Promise<StockItem | null> {
      if (!sku.trim() || !locationId.trim()) throw new InventoryError("VALIDACION", "Indica un SKU y el identificador de ubicación.");
      const [item] = await this.getStockItems({ search: sku, locationId });
      return item ?? null;
    },

    async getDashboardKpis(
      filters?: DashboardFiltersQuery,
    ): Promise<InventoryKpiSummary> {
      assertDashboardFiltersSupported("getDashboardKpis", filters);
      return readDashboard(filters).then(
        toDashboardKpiSummary,
      );
    },

    async getDashboardAlerts(
      filters?: DashboardFiltersQuery,
      signal?: AbortSignal,
    ): Promise<InventoryAlert[]> {
      signal?.throwIfAborted();
      const category = contractFilterValue(filters?.category);
      const brand = contractFilterValue(filters?.brand);
      if ((category || brand) && !dependencies.resolveCatalogSkus && !dependencies.listCatalogSkus) {
        throw blocked(
          "getDashboardAlerts",
          "Los filtros de categoría y marca necesitan metadatos de Catálogo.",
        );
      }

      const status = contractFilterValue(filters?.status);
      if (
        status &&
        status !== "DISPONIBLE" &&
        status !== "AGOTADO" &&
        status !== "STOCK_BAJO"
      ) {
        throw new InventoryError(
          "VALIDACION",
          "El estado de alerta solicitado no es válido.",
        );
      }
      if (status === "DISPONIBLE") {
        // Las alertas operativas publican únicamente AGOTADO y STOCK_BAJO.
        return [];
      }

      const sku = filters?.search?.trim() || undefined;
      const locationId = contractFilterValue(filters?.locationId);

      const output: InventoryAlert[] = [];
      const seenIds = new Set<string>();
      let total: number | undefined;

      for (let page = 1; total === undefined || output.length < total; page++) {
        if (page > MAX_PAGES) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "Inventario excedió el límite de paginación de alertas.",
          );
        }
        const params = new URLSearchParams({
          tamanio: String(PAGE_SIZE),
          pagina: String(page),
        });
        if (sku) params.set("sku", sku);
        if (locationId) params.set("locationId", locationId);
        if (status) params.set("estado", status);

        const response = stockObject(
          await json(
            `/api/v1/inventario/alertas?${params}`,
            { method: "GET", signal },
            false,
          ),
        );
        const meta = stockObject(response.meta);
        const pageTotal = stockInt(meta.total);
        const pages = Math.ceil(pageTotal / PAGE_SIZE);
        const expectedLength =
          page > pages ? 0 : Math.min(PAGE_SIZE, pageTotal - (page - 1) * PAGE_SIZE);
        if (
          !Array.isArray(response.items) ||
          meta.pagina !== page ||
          meta.tamanio !== PAGE_SIZE ||
          meta.totalPaginas !== pages ||
          response.items.length !== expectedLength
        ) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "Inventario devolvió una página de alertas inconsistente.",
          );
        }
        if (total !== undefined && total !== pageTotal) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "El total de alertas cambió durante la consulta.",
          );
        }
        total = pageTotal;

        for (const rawItem of response.items) {
          const item = toAlertItem(rawItem);
          if (seenIds.has(item.id)) {
            throw new InventoryError(
              "RESPUESTA_INCOMPATIBLE",
              "Inventario repitió una alerta en páginas distintas.",
            );
          }
          if (
            (sku && item.sku !== sku) ||
            (locationId && item.locationId !== locationId)
          ) {
            throw new InventoryError(
              "RESPUESTA_INCOMPATIBLE",
              "Inventario devolvió una alerta ajena a los filtros.",
            );
          }
          seenIds.add(item.id);
          output.push(item);
        }
        if (pageTotal === 0) break;
      }

      if (category || brand) {
        const catalog = new Map(
          (await (dependencies.resolveCatalogSkus
            ? dependencies.resolveCatalogSkus(output.flatMap(item => item.sku ? [item.sku] : []), signal)
            : dependencies.listCatalogSkus!(signal))).map((item) => [item.sku, item]),
        );
        return output.filter((alert) => {
          const metadata = alert.sku ? catalog.get(alert.sku) : undefined;
          return (
            Boolean(metadata) &&
            (!category || category === metadata!.categoryId) &&
            (!brand || brand === metadata!.brandId)
          );
        });
      }

      return output;
    },

    async getLocationDistribution(
      filters?: DashboardFiltersQuery,
    ): Promise<LocationDistribution[]> {
      assertDashboardFiltersSupported("getLocationDistribution", filters);
      // `porUbicacion` de obtenerDashboardInventario es la fuente autoritativa
      // de saldos por ubicación. No publica nombre de ubicación ni unidades
      // bloqueadas: esos campos se exponen como `null`, nunca como cero.
      const distribution = toLocationDistributionList(await readDashboard(filters));
      try {
        const locations = new Map((await this.getLocations()).map(item => [item.id, item.name]));
        return distribution.map(item => ({ ...item, locationName: locations.get(item.locationId) ?? null }));
      } catch {
        return distribution;
      }
    },

    async getCategories() { if (!dependencies.getCategories) throw blocked("getCategories", "Catálogo no proporcionó categorías administrativas"); return dependencies.getCategories(); },

    async getBrands() { if (!dependencies.getBrands) throw blocked("getBrands", "Catálogo no proporcionó marcas administrativas"); return dependencies.getBrands(); },

    async getLocations(): Promise<InventoryLocationOption[]> {
      const owner = currentUserScope();
      if (locationLoad && locationLoad.owner === owner && Date.now() - locationLoad.at < 30_000)
        return locationLoad.promise;
      const promise = (async () => {
      const output: InventoryLocationOption[] = [];
      const seenIds = new Set<string>();
      let total: number | undefined;
      let expectedPageSize: number | undefined;

      for (let page = 1; total === undefined || output.length < total; page++) {
        if (page > MAX_PAGES) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "Inventario excedió el límite de paginación de ubicaciones.",
          );
        }
        const params = new URLSearchParams({
          soloActivas: "false",
          tamanio: String(PAGE_SIZE),
          pagina: String(page),
        });
        const response = stockObject(
          await json(
            `/api/v1/inventario/ubicaciones?${params}`,
            { method: "GET" },
            false,
          ),
        );
        const meta = stockObject(response.meta);
        const pageTotal = stockInt(meta.total);
        const pageSize = stockInt(meta.tamanio);
        if (pageSize < 1 || pageSize > PAGE_SIZE) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "Inventario devolvió un tamaño de página de ubicaciones inválido.",
          );
        }
        if (expectedPageSize === undefined) expectedPageSize = pageSize;
        else if (pageSize !== expectedPageSize) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "Inventario cambió el tamaño de página de ubicaciones durante la consulta.",
          );
        }
        const pages = Math.ceil(pageTotal / pageSize);
        const expectedLength =
          page > pages ? 0 : Math.min(pageSize, pageTotal - (page - 1) * pageSize);
        if (
          !Array.isArray(response.items) ||
          meta.pagina !== page ||
          meta.totalPaginas !== pages ||
          response.items.length !== expectedLength
        ) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "Inventario devolvió una página de ubicaciones inconsistente.",
          );
        }
        if (total !== undefined && total !== pageTotal) {
          throw new InventoryError(
            "RESPUESTA_INCOMPATIBLE",
            "El total de ubicaciones cambió durante la consulta.",
          );
        }
        total = pageTotal;

        for (const rawItem of response.items) {
          const item = toLocationOption(rawItem);
          if (seenIds.has(item.id)) {
            throw new InventoryError(
              "RESPUESTA_INCOMPATIBLE",
              "Inventario repitió una ubicación en páginas distintas.",
            );
          }
          seenIds.add(item.id);
          output.push(item);
        }
        if (pageTotal === 0) break;
      }

      if (currentUserScope() !== owner) throw new InventoryError("NO_AUTENTICADO", "La sesión cambió durante la consulta de ubicaciones.");
      return output;
      })();
      locationLoad = { owner, at: Date.now(), promise };
      try { return await promise; }
      catch (error) { if (locationLoad?.promise === promise) locationLoad = undefined; throw error; }
    },
  };
}
