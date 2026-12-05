import { useState } from "react";
import { usePricingRuntime } from "../services/PricingContext";
import {
  PRICE_IMPORT_MAX_BYTES,
  PricingFailure,
  type ImportAdmissionView,
  type PrevalidationView,
} from "../services/pricingModels";
import { usePricingAction } from "./usePricingRequest";

export function usePriceImport() {
  const { service } = usePricingRuntime();
  const [file, setFile] = useState<File | null>(null);
  const [policy, setPolicy] = useState<"all" | "partial" | "">("");
  const [step, setStep] = useState(0);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    crypto.randomUUID(),
  );
  const preview = usePricingAction<PrevalidationView>();
  const admit = usePricingAction<ImportAdmissionView>();
  function invalidate() {
    preview.clear();
    admit.clear();
    setIdempotencyKey(crypto.randomUUID());
    setStep(0);
  }
  const busy = preview.busy || admit.busy;
  return {
    file,
    policy,
    step,
    busy,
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
        return service.importPrices(
          {
            file,
            allowPartial: policy === "partial",
            idempotencyKey,
          },
          signal,
        );
      });
    },
  };
}
