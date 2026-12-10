import { useState } from "react";

/**
 * Oculta un mensaje derivado de un valor de estado sin borrar ese valor.
 * Cuando llega una operación nueva (valor distinto), el mensaje vuelve a
 * mostrarse. El valor debe ser estable entre renders (estado, clave o número).
 */
export function useDismissibleValue<T>(value: T | null | undefined) {
  const [dismissed, setDismissed] = useState<T | null | undefined>(undefined);
  const visible = value != null && value !== dismissed;
  const dismiss = () => setDismissed(value);
  return { visible, dismiss };
}
