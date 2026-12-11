// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const detail = vi.hoisted(() => ({
  state: { status: "loading" } as Record<string, unknown>,
}));

const update = vi.hoisted(() => ({
  resultado: null as null | Record<string, unknown>,
  secuencia: 0,
  error: null as string | null,
  reconciliarUltimo: vi.fn(),
  cerrarResultado: vi.fn(),
  actualizar: vi.fn(),
  reconciliar: vi.fn(),
}));

vi.mock("../hooks/useCategoryDetail", () => ({
  useCategoryDetail: () => ({ state: detail.state, reload: vi.fn(), refreshing: false }),
}));

vi.mock("../hooks/useCategoryTree", () => ({
  useCategoryTree: () => ({ state: { status: "success", nodos: [] } }),
}));

vi.mock("../hooks/useUpdateCategory", () => ({
  useUpdateCategory: () => ({
    phase: update.resultado ? "actualizado" : "idle",
    slugCheck: null,
    slug: "",
    error: update.error,
    resultado: update.resultado,
    secuencia: update.secuencia,
    isUnknownIntent: () => false,
    setSlug: vi.fn(),
    comprobar: vi.fn(),
    actualizar: update.actualizar,
    reconciliar: update.reconciliar,
    reconciliarUltimo: update.reconciliarUltimo,
    cerrar: vi.fn(),
    cerrarResultado: update.cerrarResultado,
  }),
}));

import { EditCategoryPage } from "./EditCategoryPage";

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

const detalleBase = {
  id: "cat-1",
  nombre: "Calzado",
  slug: "calzado",
  nivel: 0,
  orden: 1,
  version: 0,
  estado: "Activo" as const,
  descripcion: "Categoría de prueba",
  hijas: [],
};

function abrir() {
  return render(
    <MemoryRouter initialEntries={["/categorias/cat-1/editar"]}>
      <MantineProvider>
        <Routes>
          <Route path="/categorias/:id/editar" element={<EditCategoryPage />} />
        </Routes>
      </MantineProvider>
    </MemoryRouter>,
  );
}

function rerenderizar(view: ReturnType<typeof abrir>) {
  view.rerender(
    <MemoryRouter initialEntries={["/categorias/cat-1/editar"]}>
      <MantineProvider>
        <Routes>
          <Route path="/categorias/:id/editar" element={<EditCategoryPage />} />
        </Routes>
      </MantineProvider>
    </MemoryRouter>,
  );
}

describe("EditCategoryPage — P1-03/P1-04 descarte y conciliación", () => {
  beforeEach(() => {
    detail.state = { status: "success", detalle: { ...detalleBase } };
    update.resultado = null;
    update.secuencia = 0;
    update.error = null;
    update.reconciliarUltimo.mockReset();
    update.cerrarResultado.mockReset();
    update.actualizar.mockReset();
  });

  afterEach(cleanup);

  it("la X oculta el aviso sin descartar el resultado ni reabrir el formulario", async () => {
    update.resultado = { ...detalleBase, nombre: "Calzado urbano" };
    const user = userEvent.setup();
    abrir();

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría actualizada" }),
    );

    expect(screen.queryByRole("button", { name: /Cerrar mensaje/ })).toBeNull();
    expect(screen.getByRole("heading", { name: "Comprobante de edición" })).toBeTruthy();
    expect(screen.getByText(/Se actualizaron los datos de «Calzado urbano»/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Nombre/)).toBeNull();
    expect(update.cerrarResultado).not.toHaveBeenCalled();
    expect(update.actualizar).not.toHaveBeenCalled();
  });

  it("«Editar de nuevo» reabre el formulario con los valores confirmados", async () => {
    update.resultado = { ...detalleBase, nombre: "Calzado urbano" };
    const user = userEvent.setup();
    const view = abrir();

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría actualizada" }),
    );
    await user.click(screen.getByRole("button", { name: "Editar de nuevo" }));

    expect(update.cerrarResultado).toHaveBeenCalledOnce();
    update.resultado = null;
    rerenderizar(view);

    const nombre = screen.getByLabelText(/^Nombre/) as HTMLInputElement;
    expect(nombre.value).toBe("Calzado urbano");
  });

  it("conserva la restricción de conciliación al contraer hasta una lectura fiable", async () => {
    update.resultado = {
      ...detalleBase,
      nombre: "Calzado urbano",
      actualizadaSinLectura: true,
    };
    const user = userEvent.setup();
    abrir();

    expect(
      screen.getByText("Cambios confirmados, lectura pendiente"),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Cerrar mensaje/ }));
    expect(screen.getByText("Cambios confirmados, lectura pendiente")).toBeTruthy();
    expect(update.actualizar).not.toHaveBeenCalled();
    expect(update.cerrarResultado).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Mostrar mensaje" }));
    expect(screen.queryByLabelText(/^Nombre/)).toBeNull();

    await user.click(screen.getByRole("button", { name: "Reconciliar lectura" }));
    expect(update.reconciliarUltimo).toHaveBeenCalledOnce();
  });

  it("al reconciliar con una lectura fiable, la advertencia pasa a confirmación descartable", async () => {
    update.resultado = {
      ...detalleBase,
      nombre: "Calzado urbano",
      actualizadaSinLectura: true,
    };
    const view = abrir();

    // La lectura fiable elimina la marca de escritura sin lectura.
    update.resultado = { ...detalleBase, nombre: "Calzado urbano" };
    rerenderizar(view);

    expect(
      screen.queryByText("Cambios confirmados, lectura pendiente"),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría actualizada" }),
    ).toBeTruthy();
  });
});
