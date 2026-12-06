import { useCallback, useLayoutEffect, useRef } from "react";
import { useBeforeUnload, useBlocker } from "react-router-dom";

export interface UnsavedChangesGuardState {
  blocked: boolean;
  stay: () => void;
  discard: () => void;
  allowNavigation: () => void;
}

/**
 * Protege rutas de edición ante salida con cambios sin guardar (navegación interna y recarga, UX-P0-05).
 */
export function useUnsavedChangesGuard(
  dirty: boolean,
  submitting = false,
  allowedBasePath?: string,
): UnsavedChangesGuardState {
  const allowRef = useRef(false);
  useLayoutEffect(() => {
    allowRef.current = !(dirty || submitting);
  }, [dirty, submitting]);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (allowRef.current) return false;
    if (currentLocation.pathname === nextLocation.pathname) return false;
    if (
      allowedBasePath &&
      (nextLocation.pathname === allowedBasePath ||
        nextLocation.pathname.startsWith(`${allowedBasePath}/`))
    ) {
      return false;
    }
    return true;
  });

  useBeforeUnload(
    useCallback(
      (event) => {
        if (!allowRef.current && (dirty || submitting)) {
          event.preventDefault();
          event.returnValue = "";
        }
      },
      [dirty, submitting],
    ),
  );

  return {
    blocked: blocker.state === "blocked",
    stay: () => {
      if (blocker.state === "blocked") blocker.reset();
    },
    discard: () => {
      if (!submitting && blocker.state === "blocked") blocker.proceed();
    },
    allowNavigation: () => {
      allowRef.current = true;
    },
  };
}
