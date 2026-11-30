import { useContext, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { PricingFailure } from "../services/pricingModels";
import { PromotionSessionContext } from "../../../app/config/PromotionSessionContext";

const readCache = new Map<string, unknown>();

export type RequestState<T> =
  | { status: "loading" }
  | { status: "success"; result: T }
  | { status: "error"; message: string };
export function usePricingRead<T>(
  requestKey: string,
  read: (signal: AbortSignal) => Promise<T>,
  identity = requestKey,
  enabled = true,
) {
  const session = useContext(PromotionSessionContext);
  const userId = useSyncExternalStore(
    session?.subscribe ?? (() => () => undefined),
    () => session?.snapshot().user?.id ?? "anonymous",
    () => "anonymous",
  );
  const scopedIdentity = `${userId}:${identity}`;
  const scopedRequestKey = `${userId}:${requestKey}`;
  const readCurrent = useEffectEvent(read);
  const [response, setResponse] = useState<{
    key: string;
    state: RequestState<T>;
  }>();
  const [previous, setPrevious] = useState<{ key: string; result: T } | undefined>(
    () => {
      const cached = readCache.get(scopedIdentity) as T | undefined;
      return cached !== undefined ? { key: scopedIdentity, result: cached } : undefined;
  },
  );
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const bounded = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]);
    let stop = () => undefined as void;
    const deadline = new Promise<never>((_resolve, reject) => {
      stop = () => reject(new Error("La consulta excedió el tiempo permitido. Vuelve a consultar."));
      bounded.addEventListener("abort", stop, { once: true });
    });
    const request = Promise.resolve().then(() => {
      bounded.throwIfAborted();
      return readCurrent(bounded);
    });
    void Promise.race([request, deadline]).then(
      (result) => {
        if (controller.signal.aborted) return;
        readCache.set(scopedIdentity, result);
        setPrevious({ key: scopedIdentity, result });
        setResponse({ key: scopedRequestKey, state: { status: "success", result } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setResponse({
            key: scopedRequestKey,
            state: {
              status: "error",
              message:
                error instanceof Error
                  ? error.message
                  : "Consulta no disponible.",
            },
          });
      },
    ).finally(() => bounded.removeEventListener("abort", stop));
    return () => { controller.abort(); bounded.removeEventListener("abort", stop); };
  }, [enabled, scopedRequestKey, scopedIdentity]);
  return {
    state:
      response?.key === scopedRequestKey
        ? response.state
        : ({ status: "loading" } as const),
    previous: previous?.key === scopedIdentity ? previous.result : undefined,
  };
}
export function usePricingAction<T>() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PricingFailure>();
  const [result, setResult] = useState<T>();
  const active = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      active.current?.abort();
    },
    [],
  );
  async function run(action: (signal: AbortSignal) => Promise<T>) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError(undefined);
    setResult(undefined);
    try {
      const value = await action(controller.signal);
      if (!controller.signal.aborted) {
        setResult(value);
        return value;
      }
    } catch (failure: unknown) {
      if (!controller.signal.aborted)
        setError(
          failure instanceof PricingFailure
            ? failure
            : new PricingFailure(
                "error",
                failure instanceof Error
                  ? failure.message
                  : "No se pudo confirmar el resultado.",
              ),
        );
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return {
    busy,
    error,
    result,
    run,
    clear: () => {
      setError(undefined);
      setResult(undefined);
    },
  };
}
