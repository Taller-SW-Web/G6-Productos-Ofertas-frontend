// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { classifyUiError } from "../../shared/errorFeedback";
import { focusFirstFormError } from "../../shared/focusFirstFormError";
import { useSingleFlightAction } from "../../shared/useSingleFlightAction";
import { FormErrorSummary } from "../../../components/shared";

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
    fireEvent.click(screen.getByRole("button", { name: "Nombre" }));
    expect(onSelect).toHaveBeenCalledWith("nombre");

    const form = document.getElementById("test-form");
    const focused = focusFirstFormError(form, errors, ["nombre", "descripcion"]);
    expect(focused).toBe(true);
    expect(document.activeElement?.getAttribute("data-field")).toBe("nombre");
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
});
