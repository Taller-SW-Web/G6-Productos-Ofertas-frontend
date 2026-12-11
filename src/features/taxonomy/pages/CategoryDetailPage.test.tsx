// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const detail = vi.hoisted(() => ({
  state: { status: "loading" } as Record<string, unknown>,
  reload: vi.fn(),
  refreshing: false,
}));

const react = vi.hoisted(() => ({
  state: { status: "idle" } as Record<string, unknown>,
  secuencia: 0,
  reactivar: vi.fn(),
  reiniciar: vi.fn(),
}));

vi.mock("../hooks/useCategoryDetail", () => ({
  useCategoryDetail: () => ({
    state: detail.state,
    reload: detail.reload,
    refreshing: detail.refreshing,
  }),
}));

vi.mock("../hooks/useReactivarCategoria", () => ({
  useReactivarCategoria: () => ({
    state: react.state,
    secuencia: react.secuencia,
    reactivar: react.reactivar,
    reiniciar: react.reiniciar,
  }),
}));

import { CategoryDetailPage } from "./CategoryDetailPage";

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
  estado: "Inactivo" as const,
  descripcion: "Categoría de prueba",
  hijas: [],
};

function abrir() {
  return render(
    <MemoryRouter initialEntries={["/categorias/cat-1"]}>
      <MantineProvider>
        <Routes>
          <Route path="/categorias/:id" element={<CategoryDetailPage />} />
        </Routes>
      </MantineProvider>
    </MemoryRouter>,
  );
}

function traduccionReactivada() {
  react.state = {
    status: "reactivada",
    result: {
      resultado: "reactivada",
      categoria: { ...detalleBase, estado: "Activo" },
      bloqueos: [],
      mensaje: "Categoría reactivada.",
    },
  };
  react.secuencia += 1;
}

describe("CategoryDetailPage — P1-02 reactivación y lectura actualizada", () => {
  beforeEach(() => {
    detail.state = { status: "success", detalle: { ...detalleBase } };
    detail.refreshing = false;
    detail.reload.mockReset();
    react.state = { status: "idle" };
    react.secuencia = 0;
    react.reactivar.mockReset();
    react.reiniciar.mockReset();
  });

  afterEach(cleanup);

  it("al confirmar la reactivación relee el detalle sin repetir la mutación y la X solo cierra el aviso", async () => {
    const user = userEvent.setup();
    const view = abrir();

    await user.click(screen.getByRole("button", { name: "Reactivar" }));
    expect(react.reactivar).toHaveBeenCalledWith("cat-1");

    // La mutación se confirma y se inicia la lectura del estado vigente.
    traduccionReactivada();
    detail.refreshing = true;
    view.rerender(
      <MemoryRouter initialEntries={["/categorias/cat-1"]}>
        <MantineProvider>
          <Routes>
            <Route path="/categorias/:id" element={<CategoryDetailPage />} />
          </Routes>
        </MantineProvider>
      </MemoryRouter>,
    );

    expect(detail.reload).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Actualizando el detalle/)).toBeTruthy();

    // Llega la lectura nueva: el detalle ya muestra Activo.
    detail.state = {
      status: "success",
      detalle: { ...detalleBase, estado: "Activo" },
    };
    detail.refreshing = false;
    view.rerender(
      <MemoryRouter initialEntries={["/categorias/cat-1"]}>
        <MantineProvider>
          <Routes>
            <Route path="/categorias/:id" element={<CategoryDetailPage />} />
          </Routes>
        </MantineProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText("Categoría reactivada")).toBeTruthy();
    expect(screen.getByText("Activo")).toBeTruthy();

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría reactivada" }),
    );

    expect(screen.queryByText(/Categoría reactivada\./)).toBeNull();
    // El estado vigente permanece y no se repitió la mutación.
    expect(screen.getByText("Activo")).toBeTruthy();
    expect(react.reactivar).toHaveBeenCalledTimes(1);
    expect(detail.reload).toHaveBeenCalledTimes(1);
  });

  it("si la lectura sigue mostrando Inactivo, conserva la advertencia y no ofrece reactivar de nuevo", async () => {
    traduccionReactivada();
    detail.state = { status: "success", detalle: { ...detalleBase } };
    detail.refreshing = false;
    const user = userEvent.setup();
    abrir();

    expect(
      screen.getByText("Reactivación confirmada, detalle desactualizado"),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reactivar" })).toBeNull();
    for (const close of screen.getAllByRole("button", { name: /Cerrar mensaje/ })) await user.click(close);
    expect(screen.queryByRole("button", { name: "Reactivar" })).toBeNull();
    expect(react.reactivar).not.toHaveBeenCalled();
    for (const restore of screen.getAllByRole("button", { name: "Mostrar mensaje" })) await user.click(restore);

    detail.reload.mockClear();
    await user.click(screen.getByRole("button", { name: "Actualizar estado" }));
    expect(detail.reload).toHaveBeenCalledOnce();
    expect(react.reactivar).not.toHaveBeenCalled();
  });

  it("si falla la lectura posterior, no afirma una pantalla actualizada", async () => {
    const user = userEvent.setup();
    traduccionReactivada();
    detail.state = { status: "error", message: "Red no disponible" };
    detail.refreshing = false;
    abrir();

    expect(
      screen.getByText("Reactivación confirmada, lectura pendiente"),
    ).toBeTruthy();
    for (const close of screen.getAllByRole("button", { name: /Cerrar mensaje/ })) await user.click(close);
    expect(screen.queryByRole("button", { name: "Reactivar" })).toBeNull();
    expect(react.reactivar).not.toHaveBeenCalled();
    for (const restore of screen.getAllByRole("button", { name: "Mostrar mensaje" })) await user.click(restore);
    expect(screen.getByRole("button", { name: "Reintentar lectura" })).toBeTruthy();
  });

  it("mueve el foco al encabezado al cerrar el aviso confirmado", async () => {
    traduccionReactivada();
    detail.state = {
      status: "success",
      detalle: { ...detalleBase, estado: "Activo" },
    };
    detail.refreshing = false;
    detail.reload.mockClear();
    const user = userEvent.setup();
    abrir();

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Categoría reactivada" }),
    );

    await waitFor(() => {
      const activo = document.activeElement as HTMLElement | null;
      expect(activo?.tagName).toMatch(/^H[1-6]$/);
      expect(activo).toBe(
        screen.getByRole("heading", { name: "Información general" }),
      );
    });
  });
});
