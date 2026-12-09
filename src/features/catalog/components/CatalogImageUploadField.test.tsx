// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CatalogImageUploadField } from "./CatalogImageUploadField";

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

describe("CatalogImageUploadField", () => {
  afterEach(() => {
    cleanup();
  });

  it("genera una nueva clave de idempotencia cuando el usuario reintenta manualmente el mismo archivo tras un timeout y no reintenta automáticamente", async () => {
    const keys: Array<string | undefined> = [];
    const onChange = vi.fn();
    const uploadImage = vi
      .fn()
      .mockImplementationOnce(async (_file: File, key?: string) => {
        keys.push(key);
        throw new Error("Tiempo de espera agotado al subir la imagen.");
      })
      .mockImplementationOnce(async (_file: File, key?: string) => {
        keys.push(key);
        return {
          imageId: "22222222-2222-4222-8222-222222222222",
          objectPath: "products/actor/22222222-2222-4222-8222-222222222222.png",
          url: "https://assets.local.test/catalog/products/actor/22222222-2222-4222-8222-222222222222.png",
          mimeType: "image/png",
          sizeBytes: 68,
          status: "PENDIENTE" as const,
          verified: true,
        };
      });

    render(
      <MantineProvider>
        <CatalogImageUploadField
          label="Imagen principal"
          onChange={onChange}
          uploadImage={uploadImage}
        />
      </MantineProvider>,
    );

    const file = new File([new Uint8Array([137, 80, 78, 71])], "foto.png", {
      type: "image/png",
      lastModified: 1700000000000,
    });
    const input = screen.getByLabelText("Imagen principal") as HTMLInputElement;

    // 1. Primer intento: falla por timeout -> muestra alerta y NO reintenta automáticamente.
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Tiempo de espera agotado",
      );
    });
    expect(uploadImage).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();

    // 2. Segundo intento manual con el mismo archivo -> nueva clave de idempotencia y éxito.
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith({
        imageId: "22222222-2222-4222-8222-222222222222",
        imageUrl:
          "https://assets.local.test/catalog/products/actor/22222222-2222-4222-8222-222222222222.png",
        verified: true,
      });
    });
    expect(uploadImage).toHaveBeenCalledTimes(2);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBeTruthy();
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("distingue subida PENDIENTE de imagen asociada y verificada, y oculta insignia positiva si falla la vista previa (P2-07)", async () => {
    const onChange = vi.fn();
    const uploadImage = vi.fn().mockResolvedValue({
      imageId: "33333333-3333-4333-8333-333333333333",
      objectPath: "products/actor/33333333-3333-4333-8333-333333333333.png",
      url: "https://assets.local.test/catalog/products/actor/33333333-3333-4333-8333-333333333333.png",
      mimeType: "image/png",
      sizeBytes: 68,
      status: "PENDIENTE" as const,
      verified: true,
    });

    const view = render(
      <MantineProvider>
        <CatalogImageUploadField
          label="Imagen principal"
          onChange={onChange}
          uploadImage={uploadImage}
        />
      </MantineProvider>,
    );

    const file = new File([new Uint8Array([137, 80, 78, 71])], "nueva.png", {
      type: "image/png",
      lastModified: 1700000001000,
    });
    fireEvent.change(screen.getByLabelText("Imagen principal"), {
      target: { files: [file] },
    });

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    view.rerender(
      <MantineProvider>
        <CatalogImageUploadField
          label="Imagen principal"
          imageId="33333333-3333-4333-8333-333333333333"
          imageUrl="https://assets.local.test/catalog/products/actor/33333333-3333-4333-8333-333333333333.png"
          verified={true}
          onChange={onChange}
          uploadImage={uploadImage}
        />
      </MantineProvider>,
    );
    expect(
      screen.getByText("Archivo validado · pendiente de guardar/asociar"),
    ).toBeTruthy();
    expect(screen.queryByText("Imagen asociada y verificada")).toBeNull();

    // Si falla la vista previa, no mantiene insignia positiva.
    const img = screen.getByAltText("Vista previa de imagen de catálogo");
    fireEvent.error(img);
    expect(screen.getByText("Vista previa no disponible")).toBeTruthy();
    expect(
      screen.queryByText("Archivo validado · pendiente de guardar/asociar"),
    ).toBeNull();

    // Una imagen ya persistida (sin subida pendiente) muestra "Imagen asociada y verificada".
    view.unmount();
    render(
      <MantineProvider>
        <CatalogImageUploadField
          label="Imagen principal"
          imageId="44444444-4444-4444-8444-444444444444"
          imageUrl="https://assets.local.test/catalog/products/actor/44444444-4444-4444-8444-444444444444.png"
          verified={true}
          onChange={onChange}
        />
      </MantineProvider>,
    );
    expect(screen.getByText("Imagen asociada y verificada")).toBeTruthy();
  });
});
