import { Text } from "@mantine/core";
import { ConfirmDialog } from "./ConfirmDialog";

export interface UnsavedChangesModalProps {
  opened: boolean;
  submitting?: boolean;
  onStay: () => void;
  onDiscard: () => void;
  description?: string;
  stackId?: string;
}

/**
 * Diálogo estándar para confirmar salida cuando existen cambios sin guardar (UX-P0-05).
 */
export function UnsavedChangesModal({
  opened,
  submitting = false,
  onStay,
  onDiscard,
  description,
  stackId,
}: UnsavedChangesModalProps) {
  return (
    <ConfirmDialog
      opened={opened}
      stackId={stackId}
      title="Cambios sin guardar"
      cancelLabel="Seguir editando"
      confirmLabel="Descartar y salir"
      destructive
      submitting={submitting}
      confirmDisabled={submitting}
      onCancel={onStay}
      onConfirm={onDiscard}
    >
      <Text size="sm">
        {submitting
          ? "Hay un guardado en curso. Espera su resultado antes de salir."
          : (description ??
            "Tienes cambios sin guardar en este formulario. Si sales ahora, la información modificada se perderá.")}
      </Text>
    </ConfirmDialog>
  );
}
