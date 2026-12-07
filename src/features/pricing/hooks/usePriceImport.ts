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
const RECOVERY_ERROR =
  "No se puede verificar o conservar la intención de importación. No se enviará otro lote hasta recuperar el almacenamiento de esta sesión; conserva el archivo y la política originales.";
const FILE_FINGERPRINT_SUFFIX = /^\d+:[0-9a-f]{64}$/;

function intentStorageKey(userId: string): string {
  return `${INTENT_STORAGE_PREFIX}${encodeURIComponent(userId)}`;
}

function readPendingIntent(userId: string): PendingPriceImportIntent | null {
  try {
    const raw = sessionStorage.getItem(intentStorageKey(userId));
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Partial<PendingPriceImportIntent>;
    if (
      parsed.userId !== userId ||
      typeof parsed.fileName !== "string" ||
      typeof parsed.fileFingerprint !== "string" ||
      !parsed.fileFingerprint.startsWith(`${parsed.fileName}:`) ||
      !FILE_FINGERPRINT_SUFFIX.test(
        parsed.fileFingerprint.slice(parsed.fileName.length + 1),
      ) ||
      (parsed.policy !== "all" && parsed.policy !== "partial") ||
      typeof parsed.idempotencyKey !== "string" ||
      !parsed.idempotencyKey ||
      (parsed.phase !== "in_flight" && parsed.phase !== "uncertain")
    ) {
      throw new Error("Marcador incompatible");
    }
    return parsed as PendingPriceImportIntent;
  } catch {
    throw new PricingFailure("unknown", RECOVERY_ERROR);
  }
}

function writePendingIntent(intent: PendingPriceImportIntent): void {
  try {
    const serialized = JSON.stringify(intent);
    sessionStorage.setItem(intentStorageKey(intent.userId), serialized);
    if (
      sessionStorage.getItem(intentStorageKey(intent.userId)) !== serialized
    ) {
      throw new Error("No se conservó el marcador");
    }
  } catch {
    throw new PricingFailure("unknown", RECOVERY_ERROR);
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
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const hex = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return `${file.name}:${file.size}:${hex}`;
  } catch {
    throw new PricingFailure("unknown", RECOVERY_ERROR);
  }
}

export function usePriceImport() {
  const { service } = usePricingRuntime();
  const session = useContext(PromotionSessionContext);
  const userId = session?.snapshot().user?.id ?? "anonymous";

  const [file, setFile] = useState<File | null>(null);
  const [policy, setPolicy] = useState<"all" | "partial" | "">("");
  const [step, setStep] = useState(0);
  const [initial] = useState(() => {
    try {
      return { intent: readPendingIntent(userId), error: "" };
    } catch {
      return { intent: null, error: RECOVERY_ERROR };
    }
  });
  const [storageError, setStorageError] = useState(initial.error);
  const [pendingIntent, setPendingIntent] =
    useState<PendingPriceImportIntent | null>(initial.intent);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(
    () => initial.intent?.idempotencyKey ?? crypto.randomUUID(),
  );
  const preview = usePricingAction<PrevalidationView>();
  const admit = usePricingAction<ImportAdmissionView>();

  function invalidate() {
    preview.clear();
    admit.clear();
    try {
      const stored = readPendingIntent(userId);
      setPendingIntent(stored);
      if (stored) setIdempotencyKey(stored.idempotencyKey);
    } catch {
      setStorageError(RECOVERY_ERROR);
    }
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
    storageError,
    canImport: typeof service.importPrices === "function",
    preview,
    admit,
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
      if (admit.result) return admit.result;
      return admit.run(async (signal) => {
        if (storageError) throw new PricingFailure("unknown", storageError);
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
        let fileFingerprint: string;
        let existing: PendingPriceImportIntent | null;
        try {
          fileFingerprint = await computeFileFingerprint(file);
          existing = readPendingIntent(userId);
        } catch (error) {
          setStorageError(RECOVERY_ERROR);
          throw error;
        }
        let keyToUse = idempotencyKey;
        if (existing) {
          if (
            existing.fileFingerprint !== fileFingerprint ||
            existing.policy !== policy
          ) {
            throw new PricingFailure(
              "unknown",
              `Existe una admisión previa incierta para «${existing.fileName}». Vuelve a seleccionar ese mismo archivo y política para recuperar el lote con su clave original.`,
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
        try {
          writePendingIntent(inFlight);
        } catch (error) {
          setStorageError(RECOVERY_ERROR);
          throw error;
        }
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
          setIdempotencyKey(crypto.randomUUID());
          return admitted;
        } catch (error) {
          // Un fallo de replay tampoco demuestra que la admisión original no exista.
          const uncertain: PendingPriceImportIntent = {
            ...inFlight,
            phase: "uncertain",
          };
          try {
            writePendingIntent(uncertain);
          } catch {
            setStorageError(RECOVERY_ERROR);
          }
          setPendingIntent(uncertain);
          throw error;
        }
      });
    },
  };
}
