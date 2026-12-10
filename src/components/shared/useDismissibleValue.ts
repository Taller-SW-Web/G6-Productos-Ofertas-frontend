import { useState } from "react";

/**
 * Oculta un mensaje derivado de un valor de estado sin borrar ese valor.
 * Cuando llega una operación nueva (valor distinto) el mensaje vuelve a
 * mostrarse. El valor debe ser estable entre renders (estado, clave o número).
 *
 * `token` distingue operaciones nuevas que producen el mismo valor, por
 * ejemplo la misma categoría reactivada dos veces o el mismo id de cupón
 * guardado de nuevo. Si cambia el token, el mensaje reaparece aunque el valor
 * sea idéntico.
 */
export function useDismissibleValue<T>(
  value: T | null | undefined,
  token?: unknown,
) {
  const [dismissed, setDismissed] = useState<{
    value: T;
    token: unknown;
  } | null>(null);

  const visible =
    value != null &&
    (dismissed === null ||
      dismissed.value !== value ||
      dismissed.token !== token);

  const dismiss = () => {
    if (value != null) setDismissed({ value, token });
  };

  return { visible, dismiss };
}
