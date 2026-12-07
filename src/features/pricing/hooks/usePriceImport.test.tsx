// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PromotionSessionContext } from "../../../app/config/PromotionSessionContext";
import { PricingContext } from "../services/PricingContext";
import { PricingFailure } from "../services/pricingModels";
import { usePriceImport } from "./usePriceImport";

function makeWrapper(importPrices: ReturnType<typeof vi.fn>, userId = "gestor-p1-02") {
  const runtime = {
    service: {
      prevalidate: vi.fn(async () => ({ valid: true, total: 1, errors: [] })),
      importPrices,
    },
    updates: {
      subscribe: () => () => undefined,
      version: () => 0,
      emit: () => undefined,
    },
  };
  const session = {
    getSessionVersion: () => 1,
    snapshot: () => ({
      expiresAt: 2_000_000_000_000,
      user: {
        id: userId,
        nombreCompleto: "Gestor P1-02",
        correo: "gestor@example.test",
        roles: ["GESTOR_COMERCIAL"],
      },
      mfa: false,
      busy: false,
      notice: "",
    }),
  };
  return ({ children }: { children: ReactNode }) =>
    createElement(
      PromotionSessionContext.Provider,
      { value: session as never },
      createElement(
        PricingContext.Provider,
        {
          value: {
            runtime: runtime as never,
            catalog: { data: [], busy: false, error: null },
            retryCatalog: vi.fn(),
            watchCatalog: () => () => undefined,
          } as never,
        },
        children,
      ),
    );
}

describe("usePriceImport (P1-02)", () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it.each(["throws", "silently-lost"])("bloquea el POST si persistir falla: %s", async (mode) => {
    const importPrices = vi.fn();
    const hook = renderHook(() => usePriceImport(), { wrapper: makeWrapper(importPrices) });
    act(() => {
      hook.result.current.changeFile(new File(["csv"], "precios.csv"));
      hook.result.current.changePolicy("partial");
    });
    const key = hook.result.current.idempotencyKey;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      if (mode === "throws") throw new Error("Storage bloqueado");
    });
    await act(async () => { await hook.result.current.confirmImport(); });
    expect(importPrices).not.toHaveBeenCalled();
    expect(hook.result.current.admit.error?.message).toContain("intención de importación");
    act(() => { hook.result.current.changePolicy("all"); });
    await act(async () => { await hook.result.current.confirmImport(); });
    expect(importPrices).not.toHaveBeenCalled();
    expect(hook.result.current.idempotencyKey).toBe(key);
    hook.unmount();
  });

  it.each(["{roto", "{}", "null", ""])("conserva y bloquea un marcador corrupto/incompatible: %s", async (raw) => {
    const storageKey = "g6:pricing:import-intent:v1:gestor-p1-02";
    sessionStorage.setItem(storageKey, raw);
    const importPrices = vi.fn();
    const hook = renderHook(() => usePriceImport(), { wrapper: makeWrapper(importPrices) });
    expect(hook.result.current.storageError).toContain("intención de importación");
    act(() => {
      hook.result.current.changeFile(new File(["csv"], "precios.csv"));
      hook.result.current.changePolicy("partial");
    });
    await act(async () => { await hook.result.current.confirmImport(); });
    expect(importPrices).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(storageKey)).toBe(raw);
    hook.unmount();
  });

  it("conserva la clave de idempotencia tras respuesta incierta y recarga, bloquea otro archivo y recupera la intención", async () => {
    const sentKeys: string[] = [];
    const importPrices = vi.fn(async (input: { idempotencyKey: string }) => {
      sentKeys.push(input.idempotencyKey);
      if (sentKeys.length === 1) {
        throw new PricingFailure("unknown", "Respuesta perdida tras admisión");
      }
      return {
        id: "batch-recovered-1",
        status: "QUEUED" as const,
        allowPartial: true,
      };
    });

    const csvFile = new File(
      ["sku,channelId,priceVersion,precioRegular,accionPrecioOferta,precioOferta,moneda,motivoCambio\r\nSKU-1,,1,100,CONSERVAR,,PEN,Prueba\r\n"],
      "precios.csv",
      { type: "text/csv", lastModified: 1700000000000 },
    );
    const otherFile = new File(
      ["sku,channelId,priceVersion,precioRegular,accionPrecioOferta,precioOferta,moneda,motivoCambio\r\nSKU-2,,1,200,CONSERVAR,,PEN,Otro\r\n"],
      "otros.csv",
      { type: "text/csv", lastModified: 1700000001000 },
    );

    // 1. Primera sesión: fallo incierto tras enviar la admisión con K1
    const first = renderHook(() => usePriceImport(), {
      wrapper: makeWrapper(importPrices),
    });
    act(() => {
      first.result.current.changeFile(csvFile);
      first.result.current.changePolicy("partial");
    });
    await act(async () => {
      await first.result.current.confirmImport();
    });
    expect(sentKeys).toHaveLength(1);
    const k1 = sentKeys[0]!;
    expect(first.result.current.pendingIntent?.phase).toBe("uncertain");
    first.unmount();

    // 2. Simula recarga completa / nueva instancia del hook para el mismo usuario
    const reloaded = renderHook(() => usePriceImport(), {
      wrapper: makeWrapper(importPrices),
    });
    expect(reloaded.result.current.pendingIntent?.idempotencyKey).toBe(k1);
    expect(reloaded.result.current.idempotencyKey).toBe(k1);
    expect(reloaded.result.current).not.toHaveProperty("discardPendingIntent");

    // 3. Intentar confirmar otro archivo distinto queda bloqueado sin generar nueva admisión
    act(() => {
      reloaded.result.current.changeFile(otherFile);
      reloaded.result.current.changePolicy("partial");
    });
    await act(async () => {
      await reloaded.result.current.confirmImport();
    });
    expect(sentKeys).toHaveLength(1);
    expect(reloaded.result.current.admit.error?.kind).toBe("unknown");

    // 4. Volver a seleccionar el mismo archivo y política reutiliza exactamente K1 y completa
    act(() => {
      reloaded.result.current.changeFile(csvFile);
      reloaded.result.current.changePolicy("partial");
    });
    let recovered: unknown;
    await act(async () => {
      recovered = await reloaded.result.current.confirmImport();
    });
    expect(sentKeys).toEqual([k1, k1]);
    expect(recovered).toMatchObject({ id: "batch-recovered-1", status: "QUEUED" });
    expect(reloaded.result.current.pendingIntent).toBeNull();
  });
});
