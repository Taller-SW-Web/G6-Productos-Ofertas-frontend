// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { MemoryRouter } from "react-router-dom";
import { CatalogImageUploadField } from "../components/CatalogImageUploadField";
import { ProductFormFields } from "../components/ProductFormFields";
import type { ProductFormData } from "./useProductForm";
import { initialProducts } from "../mocks/catalogFixtures";
import { MockCombosRepository } from "../../combos/adapters/mockCombosRepository";
import { comboFixtures } from "../../combos/mocks/comboFixtures";
import { mockBulkRepository } from "../../bulk/adapters/mockBulkRepository";
import { createMockPricingRepository } from "../../pricing/adapters/mockPricingRepository";
import { buildExamplePriceImportCsv } from "../../pricing/services/pricingModels";
import { ThresholdConfigForm } from "../../inventory/components/ThresholdConfigForm";
import { DashboardAlerts } from "../../inventory/components/DashboardAlerts";
import { buildCategoryParentOptions } from "../../taxonomy/services/categoryParentOptions";
import {
  mockCharacteristicAdapter,
  __resetCharacteristicStore,
} from "../../taxonomy/adapters/mockCharacteristicAdapter";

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
  __resetCharacteristicStore();
});

async function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === "function") return blob.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("No se pudo leer el blob."));
    reader.readAsText(blob, "utf-8");
  });
}

describe("Cierre integral H6 — Regresiones unitarias y de componentes", () => {
  it("G6-01/G6-02: Combos reactiva combo INACTIVO cuando sus SKUs están activos y enriquece productId", async () => {
    const inactiveCombo = structuredClone(comboFixtures[0]!);
    inactiveCombo.id = "combo-inactivo-h6";
    inactiveCombo.status = "INACTIVO";
    inactiveCombo.version = 2;

    const repo = new MockCombosRepository({
      seed: [inactiveCombo],
      catalog: {
        listProducts: async () => ({ items: [], total: 0, page: 1, pageSize: 20 }),
        getProduct: async () => null,
        resolveSkus: async (skus) =>
          skus.map((sku) => ({
            sku,
            productId: "PROD-LINK-1",
            productName: `Producto ${sku}`,
            sellable: true,
            productActive: true,
            variantActive: true,
            isCombo: false,
            isVariantParentSku: false,
          })),
      },
      pricing: { readCurrent: async () => [] },
      availability: {
        readStocks: async (skus) =>
          skus.map((sku) => ({
            sku,
            stock: 8,
            stale: false,
            locationsCompatible: true,
          })),
      },
    });

    const fetched = await repo.getById("combo-inactivo-h6");
    expect(fetched?.components[0]?.productId).toBe("PROD-LINK-1");

    await expect(repo.reactivate("combo-inactivo-h6", 99)).rejects.toMatchObject({
      kind: "version_conflict",
    });

    const reactivated = await repo.reactivate("combo-inactivo-h6", 2);
    expect(reactivated.status).toBe("ACTIVO");
    expect(reactivated.version).toBe(3);
  });

  it("G6-03/G6-18: ProductFormFields conserva valores negativos sin autoclampear y usa cargador de imagen sin input URL", () => {
    const formData: ProductFormData = {
      nombre: "Prueba H6",
      descripcion: "Desc",
      categoriaId: "",
      tipoProductoId: "",
      marcaId: "",
      skuBase: "SKU-H6",
      tieneVariantes: false,
      precioBaseInicial: 25,
      imageUrl: "",
      imageId: "",
      imageVerified: true,
      atributos: {},
      pesoKg: 1,
      largoCm: 10,
      anchoCm: 5,
      altoCm: 5,
    };
    const updateField = vi.fn();

    render(
      <MantineProvider>
        <ProductFormFields
          formData={formData}
          updateField={updateField}
          updateAttribute={() => undefined}
          errors={{}}
          categories={[]}
          brands={[]}
          productTypes={[]}
          attributeSchema={[]}
          schemaConfirmed
          isEdit={false}
        />
      </MantineProvider>,
    );

    expect(screen.queryByLabelText(/URL de imagen/i)).toBeNull();
    expect(screen.getByText(/Imagen de publicación/i)).toBeTruthy();

    const priceInput = screen.getByLabelText(/Precio base inicial/i) as HTMLInputElement;
    fireEvent.change(priceInput, { target: { value: "-10" } });
    fireEvent.blur(priceInput);
    expect(updateField).toHaveBeenCalledWith("precioBaseInicial", -10);
  });

  it("G6-18: CatalogImageUploadField valida MIME permitido y peso máximo de 5 MiB", async () => {
    const onChange = vi.fn();
    render(
      <MantineProvider>
        <CatalogImageUploadField
          label="Imagen gestionada"
          onChange={onChange}
          uploadImage={async () => ({
            imageId: "img-1",
            objectPath: "drafts/img-1.png",
            url: "data:image/png;base64,AAA",
            mimeType: "image/png",
            sizeBytes: 120,
            status: "PENDIENTE",
            verified: true,
          })}
        />
      </MantineProvider>,
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const wrongFile = new File(["hello"], "doc.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [wrongFile] } });
    expect(await screen.findByText(/Formato no soportado/i)).toBeTruthy();

    const hugeFile = new File([new Uint8Array(5 * 1024 * 1024 + 10)], "big.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [hugeFile] } });
    expect(await screen.findByText(/5 MiB/i)).toBeTruthy();

    const validFile = new File(["pngbytes"], "ok.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [validFile] } });
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ imageId: "img-1", verified: true }),
      ),
    );
  });

  it("G6-18: fixtures mock de Catálogo no dependen de URLs externas de terceros", () => {
    for (const product of initialProducts) {
      expect((product.imageUrl ?? "").startsWith("https://images.unsplash.com")).toBe(false);
    }
  });

  it("G6-05/G6-06: mockBulkRepository sirve plantillas vacía/ejemplo v2 y filtra exportación por alcance", async () => {
    const emptyRes = await mockBulkRepository.getTemplate("CSV", undefined, "vacia");
    const emptyText = await readBlobText(emptyRes!.blob);
    const emptyLines = emptyText.trim().split(/\r?\n/);
    expect(emptyLines).toHaveLength(1);
    expect(emptyLines[0]).toContain("sku_base");
    expect(emptyLines[0]).toContain("imagen_url");

    const sampleRes = await mockBulkRepository.getTemplate("CSV", undefined, "ejemplo");
    const sampleText = await readBlobText(sampleRes!.blob);
    expect(sampleText.trim().split(/\r?\n/)).toHaveLength(4);

    const job = await mockBulkRepository.createExport("CSV", undefined, false, {
      alcance: "RESULTADOS_FILTRADOS",
      filtros: { q: "Casaca" },
    });
    expect(job.alcance).toBe("RESULTADOS_FILTRADOS");
    await mockBulkRepository.advanceMockExport?.(job.export_id);
    await mockBulkRepository.advanceMockExport?.(job.export_id);
    const file = await mockBulkRepository.getExportFile(job.export_id);
    const csv = await readBlobText(file!.blob);
    expect(csv).toContain("Casaca");
    expect(csv).not.toContain("Camiseta");
  });

  it("G6-09: mockPricingRepository prevalida plantilla oficial de 8 columnas y admite lote consultable", async () => {
    const repo = createMockPricingRepository({ now: () => "2026-10-17T12:00:00.000Z" });
    const file = new File([buildExamplePriceImportCsv()], "precios.csv", {
      type: "text/csv",
    });
    const preview = await repo.prevalidate(
      { file, allowPartial: false },
      new AbortController().signal,
    );
    expect(preview.valid).toBe(true);
    expect(preview.total).toBe(2);

    const admitted = await repo.importPrices!(
      { file, allowPartial: false, idempotencyKey: "h6-mock-batch-1" },
      new AbortController().signal,
    );
    expect(admitted.status).toBe("QUEUED");
    const batch = await repo.readBatch(admitted.id, new AbortController().signal);
    expect(batch?.status).toBe("COMPLETED");
    expect(batch?.total).toBe(2);
  });

  it("G6-11: ThresholdConfigForm rechaza negativos (-5) sin autoclampear ni enviar", async () => {
    const onUpdateGlobal = vi.fn(async () => true);
    render(
      <MantineProvider>
        <ThresholdConfigForm
          thresholds={{ globalThreshold: 10, skuOverrides: {} }}
          stockItems={[
            {
              sku: "SKU-1",
              productName: "Prod 1",
              categoryName: "Cat",
              brandName: "Brd",
              locationId: "LOC-1",
              locationName: "Lima",
              onHand: 20,
              reserved: 0,
              blocked: 0,
              available: 20,
              threshold: 10,
              status: "DISPONIBLE",
              stockVersion: 1,
              updatedAt: "2026-10-10T00:00:00Z",
            },
          ]}
          saving={false}
          onUpdateGlobal={onUpdateGlobal}
          onUpdateSku={async () => true}
        />
      </MantineProvider>,
    );

    const globalInput = screen.getByLabelText("Umbral global de stock bajo") as HTMLInputElement;
    fireEvent.change(globalInput, { target: { value: "-5" } });
    fireEvent.blur(globalInput);

    expect(globalInput.value).toBe("-5");
    expect(
      await screen.findByText("Ingresa un número entero mayor o igual a 0."),
    ).toBeTruthy();
    const saveBtn = screen.getByRole("button", { name: /Guardar umbral global/i }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);
    expect(onUpdateGlobal).not.toHaveBeenCalled();
  });

  it("G6-12: DashboardAlerts agrupa a lo sumo 2 tarjetas en línea y abre modal con Ver más", async () => {
    const alerts = [1, 2, 3, 4].map((idx) => ({
      id: `alt-${idx}`,
      type: idx <= 2 ? ("QUIEBRE_STOCK" as const) : ("STOCK_BAJO" as const),
      severity: idx <= 2 ? ("error" as const) : ("warning" as const),
      title: `Alerta ${idx}`,
      message: `Detalle de alerta ${idx}`,
      targetRoute: `/inventario?sku=SKU-${idx}`,
      actionLabel: "Revisar",
    }));

    render(
      <MemoryRouter>
        <MantineProvider>
          <DashboardAlerts alerts={alerts} />
        </MantineProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText(/2 alertas críticas activas/i)).toBeTruthy();
    expect(screen.getByText(/2 alertas operativas activas/i)).toBeTruthy();
    expect(screen.queryByText("Alerta 4")).toBeNull();

    const verMasButtons = screen.getAllByRole("button", { name: /Ver más/i });
    expect(verMasButtons).toHaveLength(2);
    fireEvent.click(verMasButtons[1]!);

    expect(await screen.findByText("Alerta 3")).toBeTruthy();
    expect(screen.getByText("Alerta 4")).toBeTruthy();
  });

  it("G6-15/G6-16: jerarquía explícita en categorías padre y creación atómica de valores LISTA", async () => {
    const options = buildCategoryParentOptions([
      {
        id: "cat-1",
        nombre: "Calzado",
        slug: "calzado",
        estado: "Activo",
        nivel: 1,
        orden: 1,
        hijas: [
          {
            id: "cat-2",
            nombre: "Running",
            slug: "running",
            estado: "Activo",
            nivel: 2,
            orden: 1,
            hijas: [
              {
                id: "cat-3",
                nombre: "Asfalto",
                slug: "asfalto",
                estado: "Activo",
                nivel: 3,
                orden: 1,
                hijas: [],
              },
            ],
          },
        ],
      },
    ]);

    expect(options[0]).toMatchObject({ value: "cat-1", label: "Nivel 1 — Calzado" });
    expect(options[1]).toMatchObject({
      value: "cat-2",
      label: "Nivel 2 — Running (en Calzado)",
    });
    expect(options[2]).toMatchObject({
      value: "cat-3",
      label: "Nivel 3 — Asfalto (en Running) · límite máximo",
      disabled: true,
    });

    const created = await mockCharacteristicAdapter.crear({
      nombre: "Material H6",
      tipo: "LISTA",
      estado: "Activo",
      valores: ["Algodón", "Poliéster"],
    });
    const detail = await mockCharacteristicAdapter.obtener(created.id);
    expect(detail?.valoresActivos).toBe(2);
    expect(detail?.valores?.map((v) => v.nombre)).toEqual(["Algodón", "Poliéster"]);
  });
});
