// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const hook = vi.hoisted(() => ({
  creado: null as null | { id: string; nombre: string; slug: string },
  secuencia: 0,
  cerrarResultado: vi.fn(),
  cerrar: vi.fn(),
  comprobar: vi.fn(),
  confirmar: vi.fn(),
  reconciliar: vi.fn(),
  setSlug: vi.fn(),
}));

vi.mock("../hooks/useCreateCategory", () => ({
  useCreateCategory: () => ({
    phase: hook.creado ? "creado" : "idle",
    slugCheck: null,
    slug: "",
    error: null,
    creado: hook.creado,
    secuencia: hook.secuencia,
    setSlug: hook.setSlug,
    comprobar: hook.comprobar,
    confirmar: hook.confirmar,
    cerrar: hook.cerrar,
    cerrarResultado: hook.cerrarResultado,
    reconciliar: hook.reconciliar,
  }),
}));

vi.mock("../hooks/useCategoryTree", () => ({
  useCategoryTree: () => ({ state: { status: "success", nodos: [] } }),
}));

import { CreateCategoryPage } from "./CreateCategoryPage";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});
Object.defineProperty(document, "fonts", {
  configurable: true,
  value: { addEventListener: () => {}, removeEventListener: () => {} },
});
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function abrir() {
  return render(
    <MemoryRouter>
      <MantineProvider>
        <CreateCategoryPage />
      </MantineProvider>
    </MemoryRouter>,
  );
}

describe("CreateCategoryPage — P1-01 descarte del aviso", () => {
  beforeEach(() => {
    hook.creado = null;
    hook.secuencia = 0;
    hook.cerrarResultado.mockReset();
    hook.cerrar.mockReset();
  });

  afterEach(cleanup);

  it("la X oculta el aviso sin descartar el resultado ni volver al formulario", async () => {
    hook.creado = { id: "cat-1", nombre: "Calzado", slug: "calzado" };
    const user = userEvent.setup();
    abrir();

    expect(screen.getByText("Categoría creada")).toBeTruthy();
    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría creada" }),
    );

    // El mensaje desaparece, pero el comprobante confirmado permanece y el
    // formulario de alta no reaparece.
    expect(screen.queryByRole("button", { name: /Cerrar mensaje/ })).toBeNull();
    expect(screen.getByRole("heading", { name: "Comprobante de creación" })).toBeTruthy();
    expect(screen.getByText(/Se creó «Calzado» con el slug «calzado»/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Nombre/)).toBeNull();
    expect(hook.cerrarResultado).not.toHaveBeenCalled();
    expect(hook.cerrar).not.toHaveBeenCalled();
  });

  it("mueve el foco a la sección y no deja el foco en el cuerpo", async () => {
    hook.creado = { id: "cat-1", nombre: "Calzado", slug: "calzado" };
    const user = userEvent.setup();
    abrir();

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría creada" }),
    );

    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { name: "Crear categoría" }),
      );
    });
  });

  it("«Crear otra categoría» descarta el comprobante y reabre el formulario vacío", async () => {
    hook.creado = { id: "cat-1", nombre: "Calzado", slug: "calzado" };
    const user = userEvent.setup();
    const view = abrir();

    await user.click(screen.getByRole("button", { name: "Crear otra categoría" }));

    expect(hook.cerrarResultado).toHaveBeenCalledOnce();
    hook.creado = null;
    view.rerender(
      <MemoryRouter>
        <MantineProvider>
          <CreateCategoryPage />
        </MantineProvider>
      </MemoryRouter>,
    );

    const nombre = screen.getByLabelText(/^Nombre/) as HTMLInputElement;
    expect(nombre.value).toBe("");
    expect(screen.queryByText(/Se creó «Calzado»/)).toBeNull();
  });

  it("una operación nueva con el mismo resultado vuelve a mostrar el aviso", async () => {
    hook.creado = { id: "cat-1", nombre: "Calzado", slug: "calzado" };
    hook.secuencia = 1;
    const user = userEvent.setup();
    const view = abrir();

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría creada" }),
    );
    expect(screen.queryByRole("button", { name: /Cerrar mensaje/ })).toBeNull();

    // Misma categoría, nueva operación confirmada.
    hook.secuencia = 2;
    view.rerender(
      <MemoryRouter>
        <MantineProvider>
          <CreateCategoryPage />
        </MantineProvider>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría creada" }),
    ).toBeTruthy();
  });
});
