// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const crearMock = vi.hoisted(() => vi.fn());

vi.mock("../hooks/useCreateCharacteristic", () => ({
  useCreateCharacteristic: () => ({
    phase: "editando",
    error: null,
    creado: null,
    crear: crearMock,
    reiniciar: vi.fn(),
    reconciliar: vi.fn(),
  }),
}));

import { CharacteristicCreatePage } from "./CharacteristicCreatePage";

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

describe("CharacteristicCreatePage (G6-16)", () => {
  beforeEach(() => {
    crearMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("exige al menos un valor en LISTA, rechaza duplicados, permite reordenar 3 valores y envía el orden elegido", async () => {
    render(
      <MemoryRouter>
        <MantineProvider>
          <CharacteristicCreatePage />
        </MantineProvider>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Nombre/i), {
      target: { value: "Acabado" },
    });
    fireEvent.click(screen.getByRole("combobox", { name: "Tipo" }));
    fireEvent.click(await screen.findByRole("option", { name: "Lista" }));

    const submit = screen.getByRole("button", { name: "Crear característica" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    expect(screen.getByRole("alert").textContent).toContain(
      "al menos un valor inicial",
    );

    const input = screen.getByLabelText(/Valores permitidos iniciales/i);
    const addBtn = screen.getByRole("button", { name: "Agregar valor" });

    for (const val of ["Verde", "Azul", "Rojo"]) {
      fireEvent.change(input, { target: { value: val } });
      fireEvent.click(addBtn);
    }

    // Rechaza duplicado normalizado ("azul").
    fireEvent.change(input, { target: { value: "azul" } });
    fireEvent.click(addBtn);
    expect(screen.getByText("Ese valor ya está en la lista inicial.")).toBeTruthy();

    // Reordena: sube "Azul" (de índice 1 a 0) y sube "Rojo" (de índice 2 a 1).
    fireEvent.click(screen.getByRole("button", { name: "Subir Azul" }));
    fireEvent.click(screen.getByRole("button", { name: "Subir Rojo" }));

    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    await waitFor(() => {
      expect(crearMock).toHaveBeenCalledWith({
        nombre: "Acabado",
        tipo: "LISTA",
        estado: "Activo",
        unidad: undefined,
        valores: ["Azul", "Rojo", "Verde"],
      });
    });
  });
});
