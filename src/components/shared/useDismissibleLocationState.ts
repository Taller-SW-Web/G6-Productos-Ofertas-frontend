import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/**
 * Permite descartar una señal de notificación guardada en `location.state`
 * sin perder parámetros de la URL (`search`, `hash`) ni el resto del estado de
 * navegación. Solo elimina las claves indicadas; no reconstruye la pantalla.
 */
export function useDismissibleLocationState(...flags: string[]) {
  const location = useLocation();
  const navigate = useNavigate();
  const signature = flags.join("|");
  const state = (location.state ?? null) as Record<string, unknown> | null;
  const visible = Boolean(
    state && signature.split("|").some((key) => Boolean(state[key])),
  );

  const dismiss = useCallback(() => {
    if (!location.state) return;
    const next = {
      ...(location.state as Record<string, unknown>),
    };
    for (const key of signature.split("|")) delete next[key];
    navigate(`${location.pathname}${location.search}${location.hash}`, {
      replace: true,
      state: Object.keys(next).length > 0 ? next : null,
    });
  }, [location, navigate, signature]);

  return { visible, dismiss };
}
