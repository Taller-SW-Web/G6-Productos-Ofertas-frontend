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
  actualizar: vi.fn(),
}));

vi.mock("../hooks/useCharacteristicDetail", () => ({
  useCharacteristicDetail: () => ({
    state: detail.state,
    reload: vi.fn(),
    refreshing: false,
  }),
}));

vi.mock("../hooks/useUpdateCharacteristic", () => ({
  useUpdateCharacteristic: () => ({
    phase: update.resultado ? "actualizado" : "idle",
    error: null,
    resultado: update.resultado,
    secuencia: update.secuencia,
    actualizar: update.actualizar,
    reiniciar: vi.fn(),
  }),
}));

import { CharacteristicEditPage } from "./CharacteristicEditPage";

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
  id: "char-1",
  nombre: "Talla",
  tipo: "NUMERO" as const,
  estado: "Activo" as const,
  unidad: "cm",
  valoresActivos: null,
  version: 0,
};

function abrir() {
  return render(
    <MemoryRouter initialEntries={["/caracteristicas/char-1/editar"]}>
      <MantineProvider>
        <Routes>
          <Route
            path="/caracteristicas/:id/editar"
            element={<CharacteristicEditPage />}
          />
        </Routes>
      </MantineProvider>
    </MemoryRouter>,
  );
}

describe("CharacteristicEditPage — P1-03 cierre sin perder el comprobante", () => {
  beforeEach(() => {
    detail.state = { status: "success", detalle: { ...detalleBase } };
    update.resultado = null;
    update.secuencia = 0;
    update.actualizar.mockReset();
  });

  afterEach(cleanup);

  it("la X oculta el aviso y conserva el comprobante sin reabrir el formulario", async () => {
    update.resultado = { ...detalleBase, nombre: "Talla ajustada" };
    const user = userEvent.setup();
    abrir();

    await user.click(
      screen.getByRole("button", {
        name: "Cerrar mensaje: Característica actualizada",
      }),
    );

    expect(screen.queryByRole("button", { name: /Cerrar mensaje/ })).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Comprobante de edición" }),
    ).toBeTruthy();
    expect(screen.getByText(/Se actualizó «Talla ajustada»/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull();
    expect(update.actualizar).not.toHaveBeenCalled();
  });

  it("no habilita un reenvío accidental de la edición confirmada", async () => {
    update.resultado = { ...detalleBase, nombre: "Talla ajustada" };
    const user = userEvent.setup();
    abrir();

    await user.click(
      screen.getByRole("button", {
        name: "Cerrar mensaje: Característica actualizada",
      }),
    );

    expect(screen.queryByLabelText("Nombre")).toBeNull();
    expect(screen.queryByLabelText(/Unidad/)).toBeNull();
  });

  it("una nueva edición con el mismo resultado vuelve a notificar", async () => {
    update.resultado = { ...detalleBase, nombre: "Talla ajustada" };
    update.secuencia = 1;
    const user = userEvent.setup();
    const view = abrir();

    await user.click(
      screen.getByRole("button", {
        name: "Cerrar mensaje: Característica actualizada",
      }),
    );
    expect(screen.queryByRole("button", { name: /Cerrar mensaje/ })).toBeNull();

    update.secuencia = 2;
    view.rerender(
      <MemoryRouter initialEntries={["/caracteristicas/char-1/editar"]}>
        <MantineProvider>
          <Routes>
            <Route
              path="/caracteristicas/:id/editar"
              element={<CharacteristicEditPage />}
            />
          </Routes>
        </MantineProvider>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("button", {
        name: "Cerrar mensaje: Característica actualizada",
      }),
    ).toBeTruthy();
  });
});
