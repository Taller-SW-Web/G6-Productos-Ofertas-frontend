// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DataModeContext } from "../../../app/config/DataModeContext";

const api = vi.hoisted(() => ({
  crear: vi.fn(),
  actualizar: vi.fn(),
  obtener: vi.fn(),
  list: vi.fn(),
}));

vi.mock("../services/brandService", () => ({ brandService: api }));

import { BrandFormPage } from "../pages/BrandFormPage";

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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderPage() {
  const router = createMemoryRouter(
    [
      { path: "/marcas/nueva", element: <BrandFormPage /> },
      { path: "/marcas", element: <div>Listado de marcas</div> },
      { path: "/marcas/:id", element: <div>Detalle de marca</div> },
    ],
    { initialEntries: ["/marcas/nueva"] },
  );
  render(
    <MantineProvider>
      <DataModeContext.Provider value="mock">
        <RouterProvider router={router} />
      </DataModeContext.Provider>
    </MantineProvider>,
  );
  return router;
}

async function prepararEnvioConHashDiferido() {
  const user = userEvent.setup();
  const hash = deferred<void>();
  let hashCalls = 0;

  await user.type(screen.getByLabelText(/Nombre/), "Marca concurrencia");
  const fileInput = document.querySelector<HTMLInputElement>(
    'input[type="file"]',
  );
  if (!fileInput) throw new Error("No se encontró el input de logo.");
  await user.upload(
    fileInput,
    new File(["logo"], "logo.png", { type: "image/png" }),
  );

  const uploaded = fileInput.files?.[0];
  if (!uploaded) throw new Error("El archivo no quedó asociado al input.");
  Object.defineProperty(uploaded, "arrayBuffer", {
    configurable: true,
    value: async () => {
      hashCalls += 1;
      await hash.promise;
      return new Uint8Array([1, 2, 3]).buffer;
    },
  });

  return {
    hash,
    hashCalls: () => hashCalls,
    submit: () => {
      const form = document.querySelector("form");
      if (!form) throw new Error("Formulario no montado.");
      fireEvent.submit(form);
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  api.obtener.mockResolvedValue(null);
  api.list.mockResolvedValue({ items: [] });
  api.crear.mockResolvedValue({
    marcaId: "marca-1",
    nombre: "Marca concurrencia",
    estado: "Activo",
    version: 1,
  });
  api.actualizar.mockResolvedValue(null);
});

afterEach(() => cleanup());

it("adquiere el bloqueo antes del hash y ejecuta una sola mutación ante doble envío", async () => {
  renderPage();
  const { hash, hashCalls, submit } = await prepararEnvioConHashDiferido();

  submit();
  fireEvent.submit(document.querySelector("form")!);

  await waitFor(() => expect(hashCalls()).toBe(1));
  expect(hashCalls()).toBe(1);
  expect(api.crear).not.toHaveBeenCalled();

  hash.resolve();
  await waitFor(() => expect(api.crear).toHaveBeenCalledTimes(1));
  expect(api.crear).toHaveBeenCalledTimes(1);
});

it("bloquea la navegación durante el hash y mantiene deshabilitado el descarte", async () => {
  const router = renderPage();
  const { hash, hashCalls, submit } = await prepararEnvioConHashDiferido();

  submit();
  await waitFor(() => expect(hashCalls()).toBe(1));
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Crear marca" }).getAttribute(
        "data-loading",
      ),
    ).not.toBeNull(),
  );

  void router.navigate("/marcas");
  expect(
    await screen.findByRole("dialog", { name: "Cambios sin guardar" }),
  ).toBeTruthy();
  expect(await screen.findByText(/guardado en curso/)).toBeTruthy();
  const discard = screen.getByRole("button", {
    name: "Descartar y salir",
  }) as HTMLButtonElement;
  expect(discard.disabled).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: "Seguir editando" }));
  hash.resolve();
  await waitFor(() => expect(api.crear).toHaveBeenCalledTimes(1));
});

it("crea una marca sin adjuntar imagen", async () => {
  const user = userEvent.setup();
  renderPage();
  await user.type(screen.getByLabelText(/Nombre/), "Marca sin logo");
  await user.click(screen.getByRole("button", { name: "Crear marca" }));

  await waitFor(() => expect(api.crear).toHaveBeenCalledTimes(1));
  expect(api.crear).toHaveBeenCalledWith(
    expect.objectContaining({
      nombre: "Marca sin logo",
      logoFile: null,
      descripcion: null,
      paisOrigenIso: null,
    }),
    expect.any(AbortSignal),
  );
});

it("no ejecuta la mutación si el formulario se desmonta durante el hash", async () => {
  const view = render(
    <MantineProvider>
      <DataModeContext.Provider value="mock">
        <RouterProvider
          router={createMemoryRouter(
            [{ path: "/marcas/nueva", element: <BrandFormPage /> }],
            { initialEntries: ["/marcas/nueva"] },
          )}
        />
      </DataModeContext.Provider>
    </MantineProvider>,
  );
  const { hash, hashCalls, submit } = await prepararEnvioConHashDiferido();

  submit();
  await waitFor(() => expect(hashCalls()).toBe(1));

  view.unmount();
  await act(async () => {
    hash.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(api.crear).not.toHaveBeenCalled();
});
