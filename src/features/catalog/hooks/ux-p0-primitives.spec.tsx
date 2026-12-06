// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { classifyUiError } from "../../shared/errorFeedback";
import { focusFirstFormError } from "../../shared/focusFirstFormError";
import { useSingleFlightAction } from "../../shared/useSingleFlightAction";
import { FormErrorSummary } from "../../../components/shared";
import { StockFilters } from "../../inventory/components/StockFilters";
import { createHttpInventoryRepository } from "../../inventory/adapters/apiInventoryAdapter";
import { useInventoryStock } from "../../inventory/hooks/useInventoryStock";
import { resetInventoryRepository } from "../../inventory/services/inventoryProvider";
import { ProductFormFields } from "../components/ProductFormFields";

Object.defineProperty(window, "matchMedia", {
  value: () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }),
});
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(() => {
  cleanup();
  resetInventoryRepository();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("UX-P0 primitives (errorFeedback, focusFirstFormError, useSingleFlightAction)", () => {
  it("UX-P0-01: clasifica 409, 503, 400/422, 401/403 y write_unknown conservando recuperación segura", () => {
    const unknown = classifyUiError({
      kind: "write_unknown",
      message: "Tiempo de espera agotado al crear producto.",
    });
    expect(unknown.category).toBe("timeout_unknown");
    expect(unknown.retryable).toBe(false);
    expect(unknown.recoveryHint).toContain("No se reenviará automáticamente");

    const conflict = classifyUiError({
      kind: "version_conflict",
      status: 409,
      message: "Conflicto de versión (409).",
    });
    expect(conflict.category).toBe("conflict");
    expect(conflict.retryable).toBe(false);
    expect(conflict.recoveryHint).toContain("cambios siguen intactos");

    const unavailable = classifyUiError({
      status: 503,
      message: "Servicio de inventario temporalmente no disponible.",
    });
    expect(unavailable.category).toBe("unavailable");
    expect(unavailable.retryable).toBe(true);

    const forbidden = classifyUiError({ status: 403, message: "Sin permisos." });
    expect(forbidden.category).toBe("auth");
    expect(forbidden.title).toContain("403");
  });

  it("UX-P0-01: prioriza status HTTP y kind estructurado sobre palabras ambiguas del mensaje", () => {
    const forbiddenWithConflictText = classifyUiError({
      status: 403,
      message: "Conflicto de versión: revisa el conflicto antes de continuar.",
    });
    expect(forbiddenWithConflictText.category).toBe("auth");
    expect(forbiddenWithConflictText.title).toContain("403");

    const conflictWithAuthText = classifyUiError({
      status: 409,
      message: "Sin permisos y con la sesión expirada.",
    });
    expect(conflictWithAuthText.category).toBe("conflict");
    expect(conflictWithAuthText.title).toContain("409");

    const structuredConflict = classifyUiError({
      kind: "version_conflict",
      message: "Sin permisos; vuelve a iniciar sesión.",
    });
    expect(structuredConflict.category).toBe("conflict");

    const codeConflict = classifyUiError({
      kind: "unknown",
      code: "version_conflict",
      message: "Sin permisos; vuelve a iniciar sesión.",
    });
    expect(codeConflict.category).toBe("conflict");

    const codeTimeout = classifyUiError({
      kind: "unknown",
      code: "ETIMEDOUT",
      message: "La operación no respondió.",
    });
    expect(codeTimeout.category).toBe("timeout_unknown");

    const validationWithConflictText = classifyUiError({
      status: 422,
      message: "Conflicto de datos y permisos insuficientes.",
    });
    expect(validationWithConflictText.category).toBe("validation");
  });

  it("UX-P0-01: un 504 de escritura incierta requiere consulta; una lectura puede reintentarse", () => {
    const timeout = { status: 504, message: "La pasarela no respondió." };
    const write = classifyUiError({ ...timeout, kind: "write_unknown" });
    expect(write).toMatchObject({ category: "timeout_unknown", retryable: false });
    expect(write.recoveryHint).toContain("consulta el estado actual");
    expect(classifyUiError(timeout)).toMatchObject({
      category: "unavailable",
      retryable: true,
    });
  });

  it("UX-P0-04: FormErrorSummary lista errores y focusFirstFormError enfoca el primer campo inválido", () => {
    const errors = {
      descripcion: "La descripción es obligatoria.",
      nombre: "El nombre es obligatorio.",
    };
    const onSelect = vi.fn();

    render(
      <MantineProvider>
        <div id="test-container">
          <FormErrorSummary
            errors={errors}
            fieldLabels={{ nombre: "Nombre", descripcion: "Descripción" }}
            onSelectField={onSelect}
          />
          <form id="test-form">
            <input data-field="nombre" aria-invalid="true" defaultValue="" />
            <textarea
              data-field="descripcion"
              aria-invalid="true"
              defaultValue=""
            />
          </form>
        </div>
      </MantineProvider>,
    );

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText(/El nombre es obligatorio/)).toBeTruthy();
    expect(screen.getByText(/La descripción es obligatoria/)).toBeTruthy();
    expect(screen.queryByText(/requiere revisión/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Nombre" }));
    expect(onSelect).toHaveBeenCalledWith("nombre");

    const form = document.getElementById("test-form");
    const focused = focusFirstFormError(form, errors, ["nombre", "descripcion"]);
    expect(focused).toBe(true);
    expect(document.activeElement?.getAttribute("data-field")).toBe("nombre");
  });

  it("UX-P0-04 conecta errores y foco de atributos TEXTO, NUMERO y LISTA con el campo real", () => {
    const schema = [
      { caracteristicaId: "text", nombre: "Material", tipo: "TEXTO", obligatorio: false },
      { caracteristicaId: "num", nombre: "Capacidad", tipo: "NUMERO", obligatorio: false },
      { caracteristicaId: "list", nombre: "Color", tipo: "LISTA", obligatorio: false, opciones: [{ id: "blue", valor: "Azul" }] },
    ] as const;
    const errors = { attr_text: "Revisa el material.", attr_num: "Revisa la capacidad.", attr_list: "Revisa el color." };
    const { container } = render(
      <MantineProvider>
        <ProductFormFields
          formData={{ nombre: "Guante", descripcion: "", categoriaId: "", tipoProductoId: "", marcaId: "", skuBase: "", tieneVariantes: false, precioBaseInicial: 0, imageUrl: "", atributos: { text: "Lona", num: 8, list: "blue" } }}
          updateField={vi.fn()}
          updateAttribute={vi.fn()}
          errors={errors}
          categories={[]}
          brands={[]}
          productTypes={[]}
          attributeSchema={schema.map((field) => ({ ...field, opciones: "opciones" in field ? [...field.opciones] : undefined }))}
          schemaConfirmed
        />
      </MantineProvider>,
    );
    for (const [key, message] of Object.entries(errors)) {
      const input = container.querySelector(`input[data-field="${key}"]`);
      expect(input).not.toBeNull();
      expect(input?.getAttribute("aria-invalid")).toBe("true");
      expect(container.querySelector(`[name="${key}"]`)).not.toBeNull();
      expect(screen.getByText(message)).toBeTruthy();
      expect(focusFirstFormError(container, { [key]: message })).toBe(true);
      expect(document.activeElement).toBe(input);
    }
    expect((screen.getByRole("textbox", { name: /Nombre del producto/ }) as HTMLInputElement).value).toBe("Guante");
  });

  it("UX-P0-06: useSingleFlightAction bloquea doble invocación síncrona mientras la acción está en curso", async () => {
    let resolveAction!: () => void;
    const action = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveAction = () => resolve("ok");
        }),
    );

    const { result } = renderHook(() => useSingleFlightAction());

    let p1!: Promise<string | undefined>;
    let p2!: Promise<string | undefined>;
    await act(async () => {
      p1 = result.current.run(action);
      p2 = result.current.run(action);
    });

    expect(action).toHaveBeenCalledTimes(1);
    expect(result.current.busy).toBe(true);

    await act(async () => {
      resolveAction();
      await Promise.all([p1, p2]);
    });

    expect(result.current.busy).toBe(false);
    expect(await p1).toBe("ok");
    expect(await p2).toBeUndefined();
  });

  it("UX-P0-06: libera bloqueo ante timeout/error para permitir reintento explícito", async () => {
    const action = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("TIMEOUT"))
      .mockResolvedValueOnce("recuperado");

    const { result } = renderHook(() => useSingleFlightAction());

    await expect(
      act(async () => {
        await result.current.run(action);
      }),
    ).rejects.toThrow("TIMEOUT");

    expect(result.current.busy).toBe(false);

    let retried: string | undefined;
    await act(async () => {
      retried = await result.current.run(action);
    });
    expect(retried).toBe("recuperado");
    expect(action).toHaveBeenCalledTimes(2);
  });

  it("UX-P0-07: el listado HTTP solo consulta el SKU final después de 250 ms", async () => {
    vi.useFakeTimers();
    const request = vi.fn(async () =>
      Response.json({
        items: [],
        meta: { pagina: 1, tamanio: 20, total: 0, totalPaginas: 0 },
      }),
    );
    resetInventoryRepository(
      createHttpInventoryRepository({ transport: { request } }),
    );

    function Harness() {
      const [filters, setFilters] = useState<{ search?: string }>({ search: "" });
      useInventoryStock(filters, 1);
      return (
        <MantineProvider>
          <StockFilters
            filters={filters}
            onChange={setFilters}
            onReset={() => setFilters({ search: "" })}
          />
        </MantineProvider>
      );
    }

    await act(async () => {
      render(<Harness />);
    });
    expect(request).toHaveBeenCalledTimes(1);
    request.mockClear();
    const search = screen.getByRole("textbox", { name: "Buscar SKU o producto" });

    fireEvent.change(search, { target: { value: "c" } });
    fireEvent.change(search, { target: { value: "ca" } });
    fireEvent.change(search, { target: { value: "cam" } });

    expect(request).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(249);
    });
    expect(request).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(request).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/inventario/administracion/saldos?tamanio=20&sku=cam&pagina=1",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("UX-P0-07: useInventoryStock aborta e ignora respuestas fuera de orden al cambiar el filtro", async () => {
    type StockRow = { sku: string; productName: string };
    let resolveFirst!: (rows: StockRow[]) => void;
    let resolveSecond!: (rows: StockRow[]) => void;
    const signals: AbortSignal[] = [];

    const getStockItems = vi
      .fn<(query: unknown, signal?: AbortSignal) => Promise<StockRow[]>>()
      .mockImplementationOnce((_q, signal) => {
        if (signal) signals.push(signal);
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      })
      .mockImplementationOnce((_q, signal) => {
        if (signal) signals.push(signal);
        return new Promise((resolve) => {
          resolveSecond = resolve;
        });
      });

    resetInventoryRepository({ getStockItems } as never);

    const { result, rerender } = renderHook(
      ({ search }: { search: string }) => useInventoryStock({ search }),
      { initialProps: { search: "cam" } },
    );

    await waitFor(() => expect(getStockItems).toHaveBeenCalledTimes(1));

    rerender({ search: "med" });
    await waitFor(() => expect(getStockItems).toHaveBeenCalledTimes(2));
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    // La segunda búsqueda responde primero
    await act(async () => {
      resolveSecond([{ sku: "MED-CP-U-BLK", productName: "Medias Compresión Pro" }]);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items.map((item) => item.sku)).toEqual(["MED-CP-U-BLK"]);

    // La primera respuesta llega tarde y nunca debe sobrescribir el filtro actual
    await act(async () => {
      resolveFirst([{ sku: "CAM-RUN-BLA-M", productName: "Camiseta Running Endurance" }]);
    });
    expect(result.current.items.map((item) => item.sku)).toEqual(["MED-CP-U-BLK"]);
  });
});
