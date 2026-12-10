// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

const useCreateState = vi.hoisted(() => ({
  crearMock: vi.fn(),
  cerrarResultadoMock: vi.fn(),
  creado: null as null | {
    id: string;
    nombre: string;
    tipo: "TEXTO" | "NUMERO" | "LISTA";
    estado: "Activo" | "Inactivo";
    valores?: Array<{ valorId: string; nombre: string; estado: "Activo" | "Inactivo"; version?: number }>;
  },
}));

vi.mock("../hooks/useCreateCharacteristic", () => ({
  useCreateCharacteristic: () => ({
    phase: useCreateState.creado ? "creado" : "editando",
    error: null,
    creado: useCreateState.creado,
    secuencia: 0,
    crear: useCreateState.crearMock,
    cerrarResultado: useCreateState.cerrarResultadoMock,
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

describe("CharacteristicCreatePage (G6-16 / P1-03 / P2-01)", () => {
  beforeEach(() => {
    useCreateState.crearMock.mockReset();
    useCreateState.cerrarResultadoMock.mockReset();
    useCreateState.creado = null;
  });

  afterEach(() => {
    cleanup();
  });

  it("no ofrece selector de estado inicial ignorado, exige >= 1 valor LISTA, rechaza duplicados, reordena 3 valores y muestra valores confirmados", async () => {
    const view = render(
      <MemoryRouter>
        <MantineProvider>
          <CharacteristicCreatePage />
        </MantineProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByRole("combobox", { name: "Estado inicial" })).toBeNull();
    expect(
      screen.getByText(/Toda característica se crea en estado Activo/i),
    ).toBeTruthy();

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

    fireEvent.change(input, { target: { value: "Ázul   claro" } });
    fireEvent.click(addBtn);
    fireEvent.change(input, { target: { value: "AZUL claro" } });
    fireEvent.click(addBtn);
    expect(screen.getByText("Ese valor ya está en la lista inicial.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quitar Ázul claro" }));

    // Reordena: sube "Azul" (de índice 1 a 0) y sube "Rojo" (de índice 2 a 1).
    fireEvent.click(screen.getByRole("button", { name: "Subir Azul" }));
    fireEvent.click(screen.getByRole("button", { name: "Subir Rojo" }));

    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);

    await waitFor(() => {
      expect(useCreateState.crearMock).toHaveBeenCalledWith({
        nombre: "Acabado",
        tipo: "LISTA",
        unidad: undefined,
        valores: ["Azul", "Rojo", "Verde"],
      });
    });

    // P2-01: muestra valores reales confirmados en el orden persistido.
    useCreateState.creado = {
      id: "char-1",
      nombre: "Acabado",
      tipo: "LISTA",
      estado: "Activo",
      valores: [
        { valorId: "v1", nombre: "Azul", estado: "Activo", version: 0 },
        { valorId: "v2", nombre: "Rojo", estado: "Activo", version: 0 },
        { valorId: "v3", nombre: "Verde", estado: "Activo", version: 0 },
      ],
    };
    view.rerender(
      <MemoryRouter>
        <MantineProvider>
          <CharacteristicCreatePage />
        </MantineProvider>
      </MemoryRouter>,
    );
    const confirmedGroup = screen.getByLabelText("Valores iniciales confirmados");
    expect(confirmedGroup.textContent).toContain("Azul");
    expect(confirmedGroup.textContent).toContain("Rojo");
    expect(confirmedGroup.textContent).toContain("Verde");
  });

  it("la X oculta el aviso y conserva el comprobante sin reabrir el formulario", async () => {
    useCreateState.creado = {
      id: "char-1",
      nombre: "Acabado",
      tipo: "LISTA",
      estado: "Activo",
      valores: [{ valorId: "v1", nombre: "Azul", estado: "Activo", version: 0 }],
    };
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MantineProvider>
          <CharacteristicCreatePage />
        </MantineProvider>
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: "Cerrar mensaje: Característica creada" }),
    );

    expect(screen.queryByRole("button", { name: /Cerrar mensaje/ })).toBeNull();
    expect(
      screen.getByRole("heading", { name: "Comprobante de creación" }),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Valores iniciales confirmados").textContent,
    ).toContain("Azul");
    expect(screen.queryByLabelText(/Nombre/)).toBeNull();
    expect(useCreateState.cerrarResultadoMock).not.toHaveBeenCalled();
  });

  it("«Crear otra característica» descarta el comprobante y reabre el formulario", async () => {
    useCreateState.creado = {
      id: "char-1",
      nombre: "Acabado",
      tipo: "LISTA",
      estado: "Activo",
      valores: [{ valorId: "v1", nombre: "Azul", estado: "Activo", version: 0 }],
    };
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MantineProvider>
          <CharacteristicCreatePage />
        </MantineProvider>
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: "Crear otra característica" }),
    );
    expect(useCreateState.cerrarResultadoMock).toHaveBeenCalledOnce();
  });
});
