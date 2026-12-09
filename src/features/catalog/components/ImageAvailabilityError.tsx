import { Button } from "@mantine/core";
import { FeedbackAlert } from "../../../components/shared";

export function ImageAvailabilityError({ onRetry }: { onRetry: () => void }) {
  return (
    <FeedbackAlert
      semantic="error"
      title="No se pudo verificar la disponibilidad de la imagen"
      actions={
        <Button variant="outline" onClick={onRetry}>
          Reintentar verificación
        </Button>
      }
    >
      La consulta a Catálogo falló. Reintenta para comprobar la disponibilidad.
    </FeedbackAlert>
  );
}
