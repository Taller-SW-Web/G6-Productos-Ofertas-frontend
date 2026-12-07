import { useContext, useState } from "react";
import { PromotionSessionContext } from "../../../app/config/PromotionSessionContext";
import { usePricingRuntime } from "../services/PricingContext";
import {
  PRICE_IMPORT_MAX_BYTES,
  PricingFailure,
  type ImportAdmissionView,
  type PrevalidationView,
} from "../services/pricingModels";
import { usePricingAction } from "./usePricingRequest";

export interface PendingPriceImportIntent {
  userId: string;
  fileName: string;
  fileFingerprint: string;
  policy: "all" | "partial";
  idempotencyKey: string;
  phase: "in_flight" | "uncertain";
}

const INTENT_STORAGE_PREFIX = "g6:pricing:import-intent:v1:";

function intentStorageKey(userId: string): string {
  return `${INTENT_STORAGE_PREFIX}${encodeURIComponent(userId)}`;
}

function readPendingIntent(userId: string): PendingPriceImportIntent | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(intentStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingPriceImportIntent>;
    if (
      parsed.userId !== userId ||
      typeof parsed.fileName !== "string" ||
      typeof parsed.fileFingerprint !== "string" ||
      (parsed.policy !== "all" && parsed.policy !== "partial") ||
      typeof parsed.idempotencyKey !== "string" ||
      !parsed.idempotencyKey ||
      (parsed.phase !== "in_flight" && parsed.phase !== "uncertain")
    ) {
      return null;
    }
    return parsed as PendingPriceImportIntent;
  } catch {
    return null;
  }
}

function writePendingIntent(intent: PendingPriceImportIntent): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(intentStorageKey(intent.userId), JSON.stringify(intent));
  } catch {
    // Si sessionStorage no está disponible, se continúa en memoria.
  }
}

function clearStoredIntent(userId: string): void {
  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.removeItem(intentStorageKey(userId));
  } catch {
    // ignore storage errors
  }
}

async function computeFileFingerprint(file: File): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle && typeof file.arrayBuffer === "function") {
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      return `${file.name}:${file.size}:${hex}`;
    }
  } catch {
    // fallback if subtle digest is unavailable
  }
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function usePriceImport() {
  const { service } = usePricingRuntime();
  const session = useContext(PromotionSessionContext);
  const userId = session?.snapshot().user?.id ?? "anonymous";

  const [file, setFile] = useState<File | null>(null);
  const [policy, setPolicy] = useState<"all" | "partial" | "">("");
  const [step, setStep] = useState(0);
  const [pendingIntent, setPendingIntent] = useState<PendingPriceImportIntent | null>(() =>
    readPendingIntent(userId),
  );
  const [idempotencyKey, setIdempotencyKey] = useState<string>(
    () => readPendingIntent(userId)?.idempotencyKey ?? crypto.randomUUID(),
  );
  const preview = usePricingAction<PrevalidationView>();
  const admit = usePricingAction<ImportAdmissionView>();

  function invalidate() {
    preview.clear();
    admit.clear();
    const stored = readPendingIntent(userId);
    setPendingIntent(stored);
    setIdempotencyKey(stored ? stored.idempotencyKey : crypto.randomUUID());
    setStep(0);
  }
  const busy = preview.busy || admit.busy;
  return {
    file,
    policy,
    step,
    busy,
    idempotencyKey,
    pendingIntent,
    canImport: typeof service.importPrices === "function",
    preview,
    admit,
    discardPendingIntent: () => {
      clearStoredIntent(userId);
      setPendingIntent(null);
      setIdempotencyKey(crypto.randomUUID());
      admit.clear();
    },
    changeFile: (value: File | null) => {
      if (!busy) {
        setFile(value);
        invalidate();
      }
    },
    changePolicy: (value: string) => {
      if (!busy && (value === "all" || value === "partial")) {
        setPolicy(value);
        invalidate();
      }
    },
    back: () => {
      admit.clear();
      setStep(0);
    },
    prevalidate: async () => {
      if (!file || !policy) return;
      const result = await preview.run(async (signal) => {
        if (file.size > PRICE_IMPORT_MAX_BYTES) {
          throw new PricingFailure(
            "error",
            "El archivo supera el límite máximo permitido de 1 MiB.",
          );
        }
        return service.prevalidate(
          { file, allowPartial: policy === "partial" },
          signal,
        );
      });
      if (result) setStep(1);
    },
    confirmImport: async () => {
      if (!file || !policy) return null;
      return admit.run(async (signal) => {
        if (!service.importPrices) {
          throw new PricingFailure(
            "configuration",
            "El adaptador actual de Pricing no implementa la admisión de importaciones.",
          );
        }
        if (file.size > PRICE_IMPORT_MAX_BYTES) {
          throw new PricingFailure(
            "error",
            "El archivo supera el límite máximo permitido de 1 MiB.",
          );
        }
        const fileFingerprint = await computeFileFingerprint(file);
        const existing = readPendingIntent(userId);
        let keyToUse = idempotencyKey;
        if (existing) {
          if (
            existing.fileFingerprint !== fileFingerprint ||
            existing.policy !== policy
          ) {
            throw new PricingFailure(
              "unknown",
              `Existe una admisión previa incierta para «${existing.fileName}». Revisa el historial de lotes o vuelve a seleccionar ese mismo archivo y política antes de iniciar otra importación.`,
            );
          }
          keyToUse = existing.idempotencyKey;
        }
        const inFlight: PendingPriceImportIntent = {
          userId,
          fileName: file.name,
          fileFingerprint,
          policy,
          idempotencyKey: keyToUse,
          phase: "in_flight",
        };
        writePendingIntent(inFlight);
        setPendingIntent(inFlight);
        try {
          const admitted = await service.importPrices(
            {
              file,
              allowPartial: policy === "partial",
              idempotencyKey: keyToUse,
            },
            signal,
          );
          clearStoredIntent(userId);
          setPendingIntent(null);
          return admitted;
        } catch (error) {
          const isUncertain =
            !(error instanceof PricingFailure) || error.kind === "unknown";
          if (isUncertain) {
            const uncertain: PendingPriceImportIntent = {
              ...inFlight,
              phase: "uncertain",
            };
            writePendingIntent(uncertain);
            setPendingIntent(uncertain);
          } else {
            clearStoredIntent(userId);
            setPendingIntent(null);
            setIdempotencyKey(crypto.randomUUID());
          }
          throw error;
        }
      });
    },
  };
}
