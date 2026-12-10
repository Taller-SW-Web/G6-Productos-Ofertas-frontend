import { useAuthSession } from "../../../app/config/useAuthSession";
import { useCallback, useEffect, useRef, useState } from "react";
import { productTypeService } from "../services/productTypeService";
import type { ProductTypeDesactivarResult, ProductTypeSeguimiento } from "../types";

export type DesactivarTipoProductoState =
  | { status: "idle" }
  | { status: "enviando" }
  | { status: "success"; result: ProductTypeDesactivarResult }
  | { status: "error"; message: string };

export type DesactivarSeguimientoState =
  | { status: "idle" }
  | { status: "consultando" }
  | { status: "success"; result: ProductTypeSeguimiento }
  | { status: "error"; message: string };

export function useDesactivarTipoProducto(
  id: string,
  onSuccess?: (result: ProductTypeDesactivarResult) => void,
) {
  const { view } = useAuthSession();
  const markerKey = `g6:product-type-deactivation:${encodeURIComponent(view.user?.id ?? "mock")}:${encodeURIComponent(id)}`;
  const restore = (): DesactivarTipoProductoState => {
    try {
      const operation = sessionStorage.getItem(markerKey);
      if (operation) return { status: "success", result: { resultado: "pendiente", operacionId: operation, mensaje: "Solicitud admitida. Consultando el resultado de la desactivación." } };
    } catch { /* in-memory latch still protects this mount */ }
    return { status: "idle" };
  };
  const [state, setState] = useState<DesactivarTipoProductoState>(restore);
  const [seguimiento, setSeguimiento] = useState<DesactivarSeguimientoState>({
    status: "idle",
  });
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const inFlight = useRef(false);
  const pending = useRef<string | null>(state.status === "success" && state.result.resultado === "pendiente" ? state.result.operacionId ?? null : null);
  const enviar = () => {
    if (inFlight.current || pending.current) return;
    inFlight.current = true;
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ status: "enviando" });
    setSeguimiento({ status: "idle" });
    void productTypeService.desactivar(id, controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        inFlight.current = false;
        if (result.resultado === "pendiente" && result.operacionId) {
          pending.current = result.operacionId;
          try { sessionStorage.setItem(markerKey, result.operacionId); } catch { /* latch remains */ }
        }
        setState({ status: "success", result });
        onSuccess?.(result);
      },
      (error: unknown) => {
        inFlight.current = false;
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "No se pudo desactivar el tipo de producto.",
        });
      },
    );
  };

  const consultarEstado = useCallback((
    operacionId: string,
    onResultado?: (result: ProductTypeSeguimiento) => void,
  ) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSeguimiento({ status: "consultando" });
    void productTypeService
      .consultarEstadoOperacion(operacionId, controller.signal)
      .then(
        (result) => {
          if (controller.signal.aborted) return;
          if (result.estado === "confirmada" || result.estado === "rechazada") {
            pending.current = null;
            try { sessionStorage.removeItem(markerKey); } catch { /* retain safely if storage unavailable */ }
          }
          setSeguimiento({ status: "success", result });
          onResultado?.(result);
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setSeguimiento({
            status: "error",
            message:
              error instanceof Error
                ? error.message
                : "No se pudo consultar el estado de la desactivación.",
          });
        },
      );
  }, [markerKey]);

  const reiniciar = () => {
    if (inFlight.current || pending.current) return;
    controllerRef.current?.abort();
    setState({ status: "idle" });
    setSeguimiento({ status: "idle" });
  };

  return { state, seguimiento, enviar, consultarEstado, reiniciar };
}
