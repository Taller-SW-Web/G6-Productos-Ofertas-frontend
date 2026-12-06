import { useCallback, useRef, useState } from "react";

/**
 * Bloquea ejecuciones simultáneas de comandos/mutaciones desde el primer clic síncrono (UX-P0-06).
 */
export function useSingleFlightAction() {
  const inFlightRef = useRef(false);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async <T>(action: () => Promise<T>): Promise<T | undefined> => {
    if (inFlightRef.current) return undefined;
    inFlightRef.current = true;
    setBusy(true);
    try {
      return await action();
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, inFlightRef, run };
}
