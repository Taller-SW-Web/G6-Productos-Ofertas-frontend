import { InventoryPageHeader } from "../components/InventoryPageHeader";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Stack } from "@mantine/core";
import {
  FeedbackAlert,
  UnsavedChangesModal,
  useDismissibleValue,
} from "../../../components/shared";
import { ThresholdConfigForm } from "../components/ThresholdConfigForm";
import { ThresholdsLoading } from "../components/ThresholdsLayout";
import { DevScenarioSelector } from "../dev/DevScenarioSelector";
import { useInventoryStock } from "../hooks/useInventoryStock";
import { useThresholds } from "../hooks/useThresholds";
import { useUnsavedChangesGuard } from "../../shared/useUnsavedChangesGuard";
import type { StockFiltersQuery } from "../services/inventoryTypes";

export function ThresholdsPage() {
  const [params] = useSearchParams();
  const isRevisionMode =
    import.meta.env.DEV && params.get("modoRevision") === "1";
  const [formDirty, setFormDirty] = useState(false);

  const {
    thresholds,
    loading,
    saving,
    error,
    feedback,
    refreshWarning,
    updateGlobal,
    updateSku,
    removeSkuOverride,
    canRemoveSkuOverride,
    clearFeedback,
  } = useThresholds();

  const guard = useUnsavedChangesGuard(formDirty, saving);
  const { items: stockItems } = useInventoryStock({} as StockFiltersQuery);
  // Solo se descarta la confirmación de una escritura acreditada. El resultado
  // incierto o el error de la operación permanecen visibles.
  const dismissibleFeedback = useDismissibleValue(feedback);

  return (
    <>
      <InventoryPageHeader view="thresholds" />

      <Stack gap="lg">
        {isRevisionMode && <DevScenarioSelector />}

        {loading && !thresholds && <ThresholdsLoading />}

        {error && (
          <FeedbackAlert semantic="error" title="Error al cargar configuración de umbrales">
            {error}
          </FeedbackAlert>
        )}

        {refreshWarning && !error && (
          <FeedbackAlert
            semantic="warning"
            title="No se pudo refrescar la configuración"
          >
            {refreshWarning}
          </FeedbackAlert>
        )}

        {feedback && dismissibleFeedback.visible && (
          <FeedbackAlert
            semantic={feedback.semantic}
            title={feedback.title}
            onDismiss={
              feedback.semantic === "success"
                ? dismissibleFeedback.dismiss
                : undefined
            }
          >
            {feedback.message}
          </FeedbackAlert>
        )}

        {thresholds && (
          <ThresholdConfigForm
            thresholds={thresholds}
            stockItems={stockItems}
            saving={saving}
            onUpdateGlobal={updateGlobal}
            onUpdateSku={updateSku}
            onRemoveSkuOverride={removeSkuOverride}
            canRemoveSkuOverride={canRemoveSkuOverride}
            onDirtyChange={setFormDirty}
            onUpdateStart={clearFeedback}
          />
        )}
      </Stack>

      <UnsavedChangesModal
        opened={guard.blocked}
        submitting={saving}
        description="Tienes cambios de umbral sin guardar. Si sales ahora, los valores modificados se perderán."
        onStay={guard.stay}
        onDiscard={guard.discard}
      />
    </>
  );
}
