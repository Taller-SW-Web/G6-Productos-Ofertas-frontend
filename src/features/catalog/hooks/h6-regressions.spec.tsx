// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MantineProvider } from "@mantine/core";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { CatalogImageUploadField } from "../components/CatalogImageUploadField";
import { ProductActivationDialog } from "../components/ProductActivationDialog";
import { VariantActivationDialog } from "../components/VariantActivationDialog";
import { VariantReactivationDialog } from "../components/VariantReactivationDialog";
import { CatalogError, type VariantDetailView } from "../services/catalogRepository";
import { CatalogServicesContext } from "../services/CatalogServicesContext";
import { DataModeContext } from "../../../app/config/DataModeContext";
import { ProductFormFields } from "../components/ProductFormFields";
import type { ProductFormData } from "./useProductForm";
import { mapProduct } from "../adapters/httpCatalogMapper";
import { initialProducts } from "../mocks/catalogFixtures";
import { ComboDetailPage } from "../../combos/pages/ComboDetailPage";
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

describe("G6-04 · reintento de disponibilidad", () => {
  afterEach(cleanup);

  it.each([
    ["producto", ProductActivationDialog, "Activar producto"],
    ["variante", VariantActivationDialog, "Activar Variante"],
    ["reactivación", VariantReactivationDialog, "Reactivar Variante"],
  ] as const)("distingue HTTP 503 de una imagen no verificada en %s", async (_target, Dialog, confirmLabel) => {
    const imageUrl = "https://assets.local.test/catalog/products/abc/image.png";
    const product = {
      ...initialProducts[0]!,
      status: "BORRADOR" as const,
      images: [{ url: imageUrl, principal: true, verified: true }],
    };
    const variant: VariantDetailView = {
      variantId: "variant-g6-04",
      productId: product.id,
      sku: "VAR-G6-04",
      status: Dialog === VariantReactivationDialog ? "INACTIVA" : "BORRADOR",
      identifyingAttributes: [],
      nonIdentifyingAttributes: [],
      images: [imageUrl],
      imageUrl,
      imageVerified: true,
      catalogVersion: 1,
      physicalProfile: { pesoKg: 1, largoCm: 10, anchoCm: 10, altoCm: 10 },
      inventoryStatus: "COMPLETED",
      inventoryPreparationStatus: "COMPLETED",
      inventoryManualRetryAllowed: false,
      inventoryPreparationCode: null,
    };
    const unavailable = new CatalogError("server", "HTTP 503");
    const getById = vi.fn().mockRejectedValueOnce(unavailable).mockResolvedValueOnce(product);
    const getVariantById = vi.fn().mockRejectedValueOnce(unavailable).mockResolvedValueOnce(variant);
    const mutate = vi.fn();
    const services = {
      catalog: {
        getById, getVariantById,
        activate: mutate, reactivate: mutate,
        activateVariant: mutate, reactivateVariant: mutate,
      },
    } as never;

    render(
      <DataModeContext.Provider value="api">
        <CatalogServicesContext.Provider value={services}>
          <MantineProvider>
            <Dialog product={product} variant={variant} opened onCancel={() => {}} onSuccess={() => {}} />
          </MantineProvider>
        </CatalogServicesContext.Provider>
      </DataModeContext.Provider>,
    );

    expect(await screen.findByText("No se pudo verificar la disponibilidad de la imagen")).toBeTruthy();
    expect(screen.queryByText(/reemplaza con imagen/i)).toBeNull();
    expect(screen.queryByText(/Registrada y verificada|^Verificada$/i)).toBeNull();
    const confirm = screen.getByRole<HTMLButtonElement>("button", { name: confirmLabel });
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(mutate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Reintentar verificación" }));
    expect(await screen.findByText(/Registrada y verificada|^Verificada$/i)).toBeTruthy();
    expect(screen.queryByText("No se pudo verificar la disponibilidad de la imagen")).toBeNull();
    expect(Dialog === ProductActivationDialog ? getById : getVariantById).toHaveBeenCalledTimes(2);
    expect(mutate).not.toHaveBeenCalled();
  });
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
  it("G6-02: Combos reactiva combo INACTIVO cuando sus SKUs están activos y enriquece productId", async () => {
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

  it("G6-18: fixtures mock de Catálogo usan SVG inline administrado y no URLs externas", () => {
    for (const product of initialProducts) {
      if (product.imageUrl) {
        expect(product.imageUrl.startsWith("data:image/svg+xml")).toBe(true);
      }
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

    expect(options[0]).toMatchObject({ value: "cat-1", label: "Nivel 0 — Calzado" });
    expect(options[1]).toMatchObject({
      value: "cat-2",
      label: "Nivel 1 — Running (en Calzado)",
    });
    expect(options[2]).toMatchObject({
      value: "cat-3",
      label: "Nivel 2 — Asfalto (en Running) · límite máximo",
      disabled: true,
    });

    const created = await mockCharacteristicAdapter.crear({
      nombre: "Material H6",
      tipo: "LISTA",
      valores: ["Algodón", "Poliéster"],
    });
    const detail = await mockCharacteristicAdapter.obtener(created.id);
    expect(detail?.valoresActivos).toBe(2);
    expect(detail?.valores?.map((v) => v.nombre)).toEqual(["Algodón", "Poliéster"]);
  });

  it("P1 (Checklist): httpCatalogMapper conserva images_metadata autoritativo y ProductActivationDialog rechaza verified undefined", async () => {
    const prep = {
      productId: "prod-p1",
      hasVariants: false,
      pricing: { status: "COMPLETED" as const, manualRetryAllowed: false, code: null },
      inventario: { status: "COMPLETED" as const, manualRetryAllowed: false, code: null },
      variantes: [],
    };
    const baseDto = {
      product_id: "prod-p1",
      tiene_variantes: false,
      variants: [],
      images: ["https://cdn.local.test/managed-1.png"],
      name: "Producto P1",
      sku_base: "SKU-P1",
      categoria_id: "cat-1",
      tipo_producto_id: "type-1",
      marca_id: "brand-1",
      status: "BORRADOR",
      catalog_version: 1,
      attributes: [],
      perfil_fisico: {
        pesoKg: 1,
        dimensionesCm: { largo: 10, ancho: 10, alto: 10 },
      },
    };

    const withMetadata = mapProduct(
      {
        ...baseDto,
        images_metadata: [
          {
            url: "https://cdn.local.test/managed-1.png",
            image_id: "img-uuid-1",
            verified: true,
          },
        ],
      },
      prep,
      [],
    );
    expect(withMetadata.images?.[0]).toMatchObject({
      url: "https://cdn.local.test/managed-1.png",
      imageId: "img-uuid-1",
      verified: true,
    });

    const withoutMetadata = mapProduct(baseDto, prep, []);
    expect(withoutMetadata.images?.[0]?.verified).toBe(false);

    const { CatalogServicesContext } = await import("../services/CatalogServicesContext");
    const { DataModeContext } = await import("../../../app/config/DataModeContext");
    const services = { catalog: { activate: vi.fn(), reactivate: vi.fn(), getById: vi.fn() } } as never;

    const productWithUndefinedVerified = {
      ...initialProducts[0]!,
      hasVariants: false,
      status: "BORRADOR" as const,
      physicalProfile: { pesoKg: 1, largoCm: 10, anchoCm: 10, altoCm: 10 },
      preparation: prep,
      variants: [],
      images: [{ url: "https://legacy.invalid/no-verified.png", principal: true }],
    };

    render(
      <DataModeContext.Provider value="mock">
        <CatalogServicesContext.Provider value={services}>
          <MantineProvider>
            <ProductActivationDialog
              product={productWithUndefinedVerified}
              opened
              onCancel={() => {}}
              onSuccess={() => {}}
            />
          </MantineProvider>
        </CatalogServicesContext.Provider>
      </DataModeContext.Provider>,
    );
    expect(await screen.findByText(/Sin verificar — reemplaza con imagen subida/i)).toBeTruthy();
    expect(screen.queryByText(/Registrada y verificada/i)).toBeNull();
  });

  it("G6-04 / P1 (Checklist mixto): exige que TODAS las imágenes estén verificadas cuando hay una verificada y otra sin verificar", async () => {
    const prep = {
      productId: "prod-p1-mixed",
      hasVariants: false,
      pricing: { status: "COMPLETED" as const, manualRetryAllowed: false, code: null },
      inventario: { status: "COMPLETED" as const, manualRetryAllowed: false, code: null },
      variantes: [],
    };
    const { DataModeContext } = await import("../../../app/config/DataModeContext");
    const { CatalogServicesContext } = await import("../services/CatalogServicesContext");
    const { createCatalogServices } = await import("../services/catalogServices");
    const services = createCatalogServices("mock");

    const productWithMixedImages = {
      ...initialProducts[0]!,
      hasVariants: false,
      status: "BORRADOR" as const,
      physicalProfile: { pesoKg: 1, largoCm: 10, anchoCm: 10, altoCm: 10 },
      preparation: prep,
      variants: [],
      images: [
        {
          url: "https://storage.local/verified.png",
          imageId: "11111111-1111-4111-8111-111111111111",
          verified: true,
          principal: true,
        },
        {
          url: "https://legacy.invalid/unverified.png",
          verified: false,
          principal: false,
        },
      ],
    };

    render(
      <DataModeContext.Provider value="mock">
        <CatalogServicesContext.Provider value={services}>
          <MantineProvider>
            <ProductActivationDialog
              product={productWithMixedImages}
              opened
              onCancel={() => {}}
              onSuccess={() => {}}
            />
          </MantineProvider>
        </CatalogServicesContext.Provider>
      </DataModeContext.Provider>,
    );
    expect(await screen.findByText(/Sin verificar — reemplaza con imagen subida/i)).toBeTruthy();
    expect(screen.queryByText(/Registrada y verificada/i)).toBeNull();
  });

  it("P1 (Exportación): mockBulkRepository filtra por tieneVariantes coincidiendo exactamente con ProductsPage", async () => {
    const jobSimple = await mockBulkRepository.createExport("CSV", undefined, false, {
      alcance: "RESULTADOS_FILTRADOS",
      filtros: { tieneVariantes: false },
    });
    expect(jobSimple.filtros).toEqual({ tieneVariantes: false });
    await mockBulkRepository.advanceMockExport?.(jobSimple.export_id);
    await mockBulkRepository.advanceMockExport?.(jobSimple.export_id);
    const simpleFile = await mockBulkRepository.getExportFile(jobSimple.export_id);
    const simpleCsv = await readBlobText(simpleFile!.blob);

    // Productos simples deben aparecer y productos con variantes no
    expect(simpleCsv).toContain("Casaca Cortaviento Trail");
    expect(simpleCsv).not.toContain("Camiseta Running Endurance");

    const jobVariants = await mockBulkRepository.createExport("CSV", undefined, false, {
      alcance: "RESULTADOS_FILTRADOS",
      filtros: { tieneVariantes: true },
    });
    await mockBulkRepository.advanceMockExport?.(jobVariants.export_id);
    await mockBulkRepository.advanceMockExport?.(jobVariants.export_id);
    const variantsFile = await mockBulkRepository.getExportFile(jobVariants.export_id);
    const variantsCsv = await readBlobText(variantsFile!.blob);

    expect(variantsCsv).toContain("Camiseta Running Endurance");
    expect(variantsCsv).not.toContain("Casaca Cortaviento Trail");
  });

  it("G6-01: ComboDetailPage al abrir /no-disponible desde combo recién creado muestra Situación de disponibilidad y Volver a definición", async () => {
    const { CombosContext } = await import("../../combos/services/CombosContext");
    const { createCombosRuntime } = await import("../../combos/services/combosService");
    const { createPricingRuntime } = await import("../../pricing/services/pricingService");

    const pricingRuntime = await createPricingRuntime("mock");
    const runtime = await createCombosRuntime("mock", pricingRuntime);
    const created = await runtime.combos.create({
      name: "Combo Integración G6-01",
      description: "Verificación de disponibilidad",
      components: [
        { sku: "CAM-RUN-BLA-M", quantity: 1 },
        { sku: "CAS-COR-001", quantity: 1 },
      ],
      priceMinor: 9900,
    });

    render(
      <MantineProvider>
        <CombosContext.Provider value={runtime}>
          <MemoryRouter initialEntries={[`/combos/${created.id}`]}>
            <Routes>
              <Route path="/combos/:comboId" element={<ComboDetailPage />} />
              <Route
                path="/combos/:comboId/no-disponible"
                element={<ComboDetailPage unavailable />}
              />
            </Routes>
          </MemoryRouter>
        </CombosContext.Provider>
      </MantineProvider>,
    );

    const btn = await screen.findByRole("link", {
      name: "Ver situación de disponibilidad",
    });
    fireEvent.click(btn);

    expect(
      await screen.findByRole("heading", { name: "Situación de disponibilidad" }),
    ).toBeTruthy();
    const backLink = screen.getByRole("link", { name: "Volver a definición" });
    expect(backLink).toBeTruthy();

    fireEvent.click(backLink);
    expect(
      await screen.findByRole("heading", { name: "Combo Integración G6-01" }),
    ).toBeTruthy();
  });

  it("G6-08: actualizar precio via mockPricingRepository refleja nueva vigencia en readHistorical posterior", async () => {
    let nowIso = "2026-10-18T10:00:00.000Z";
    const repo = createMockPricingRepository({ now: () => nowIso });
    const signal = new AbortController().signal;

    const currentBefore = await repo.read(
      { targetId: "base", channel: "global" },
      signal,
    );
    expect(currentBefore).not.toBeNull();
    const beforeRegular = currentBefore!.price.regular;

    nowIso = "2026-10-18T12:00:00.000Z";
    const updated = await repo.update(
      {
        target: { targetId: "base", channel: "global" },
        version: currentBefore!.price.version,
        draft: {
          regular: "299.50",
          offer: "",
          offerAction: "ELIMINAR",
          currency: currentBefore!.price.currency,
          reason: "Integración G6-08",
        },
      },
      signal,
    );
    expect(updated.regular).toBe("299.50");

    const histOld = await repo.readHistorical(
      { targetId: "base", channel: "global" },
      "2026-10-18T11:00:00.000Z",
      signal,
    );
    const histNew = await repo.readHistorical(
      { targetId: "base", channel: "global" },
      "2026-10-18T12:05:00.000Z",
      signal,
    );
    expect(histOld?.price.regular).toBe(beforeRegular);
    expect(histNew?.price.regular).toBe("299.50");
  });

  it("P1-5: CatalogImageUploadField muestra 'Imagen verificada' exclusivamente con verified === true", async () => {
    const { CatalogImageUploadField } = await import(
      "../components/CatalogImageUploadField"
    );

    const { rerender } = render(
      <MantineProvider>
        <CatalogImageUploadField
          label="Imagen"
          imageId="11111111-1111-4111-8111-111111111111"
          imageUrl="https://storage.example/img.png"
          verified={undefined}
          onChange={() => {}}
        />
      </MantineProvider>,
    );
    expect(screen.queryByText("Imagen verificada")).toBeNull();
    expect(screen.getByText("Verificación pendiente")).toBeTruthy();

    rerender(
      <MantineProvider>
        <CatalogImageUploadField
          label="Imagen"
          imageUrl="https://legacy.example/img.png"
          verified={false}
          onChange={() => {}}
        />
      </MantineProvider>,
    );
    expect(screen.queryByText("Imagen verificada")).toBeNull();
    expect(
      screen.getByText("Imagen histórica sin verificar — reemplaza con una subida"),
    ).toBeTruthy();

    rerender(
      <MantineProvider>
        <CatalogImageUploadField
          label="Imagen"
          imageId="11111111-1111-4111-8111-111111111111"
          imageUrl="https://storage.example/img.png"
          verified={true}
          onChange={() => {}}
        />
      </MantineProvider>,
    );
    expect(screen.getByText("Imagen asociada y verificada")).toBeTruthy();
  });

  it("G6-04 (Diálogos en modo API): refresca detalle al abrir para evitar verde obsoleto en producto y variante", async () => {
    const { CatalogServicesContext } = await import(
      "../services/CatalogServicesContext"
    );
    const { DataModeContext } = await import(
      "../../../app/config/DataModeContext"
    );
    const { VariantActivationDialog } = await import(
      "../components/VariantActivationDialog"
    );
    const { VariantReactivationDialog } = await import(
      "../components/VariantReactivationDialog"
    );
    const { mapVariant } = await import("../adapters/httpCatalogMapper");

    const prep = {
      productId: "prod-g6-04",
      hasVariants: true,
      pricing: { status: "COMPLETED" as const, manualRetryAllowed: false, code: null },
      inventario: null,
      variantes: [
        {
          variantId: "var-g6-04",
          sku: "SKU-VAR-04",
          inventario: {
            status: "COMPLETED" as const,
            manualRetryAllowed: false,
            code: null,
          },
        },
      ],
    };

    // mapVariant interpreta tanto image_verified como alias imageVerified
    const mappedSnakeFalse = mapVariant(
      {
        variant_id: "var-g6-04",
        sku: "SKU-VAR-04",
        status: "BORRADOR",
        images: ["https://assets.local.test/catalog/products/abc/v.png"],
        image_verified: false,
        imageVerified: true,
      },
      "prod-g6-04",
      prep,
      [],
    );
    expect(mappedSnakeFalse.imageVerified).toBe(false);

    const mappedCamelTrue = mapVariant(
      {
        variant_id: "var-g6-04",
        sku: "SKU-VAR-04",
        status: "BORRADOR",
        images: ["https://assets.local.test/catalog/products/abc/v.png"],
        imageVerified: true,
      },
      "prod-g6-04",
      prep,
      [],
    );
    expect(mappedCamelTrue.imageVerified).toBe(true);

    const staleProduct = {
      ...initialProducts[0]!,
      id: "prod-g6-04",
      hasVariants: false,
      status: "INACTIVO" as const,
      physicalProfile: { pesoKg: 1, largoCm: 10, anchoCm: 10, altoCm: 10 },
      preparation: {
        ...prep,
        hasVariants: false,
        inventario: {
          status: "COMPLETED" as const,
          manualRetryAllowed: false,
          code: null,
        },
      },
      variants: [],
      images: [
        {
          url: "https://assets.local.test/catalog/products/abc/p.png",
          imageId: "11111111-1111-4111-8111-111111111111",
          verified: true,
          principal: true,
        },
      ],
    };
    const freshUnverifiedProduct = {
      ...staleProduct,
      images: [{ ...staleProduct.images[0]!, verified: false }],
    };

    const staleVariant = {
      variantId: "var-g6-04",
      productId: "prod-g6-04",
      sku: "SKU-VAR-04",
      status: "BORRADOR" as const,
      catalogVersion: 1,
      identifyingAttributes: [],
      nonIdentifyingAttributes: [],
      images: ["https://assets.local.test/catalog/products/abc/v.png"],
      imageUrl: "https://assets.local.test/catalog/products/abc/v.png",
      imageVerified: true,
      physicalProfile: { pesoKg: 1, largoCm: 10, anchoCm: 10, altoCm: 10 },
      inventoryPreparationStatus: "COMPLETED" as const,
      inventoryStatus: "COMPLETED" as const,
      inventoryManualRetryAllowed: false,
      inventoryPreparationCode: null,
    };
    const freshUnverifiedVariant = { ...staleVariant, imageVerified: false };

    const getById = vi.fn(async () => freshUnverifiedProduct);
    const getVariantById = vi.fn(async () => freshUnverifiedVariant);
    const services = {
      catalog: {
        activate: vi.fn(),
        reactivate: vi.fn(),
        activateVariant: vi.fn(),
        reactivateVariant: vi.fn(),
        getById,
        getVariantById,
      },
    } as never;

    const prodView = render(
      <DataModeContext.Provider value="api">
        <CatalogServicesContext.Provider value={services}>
          <MantineProvider>
            <ProductActivationDialog
              product={staleProduct}
              opened
              onCancel={() => {}}
              onSuccess={() => {}}
            />
          </MantineProvider>
        </CatalogServicesContext.Provider>
      </DataModeContext.Provider>,
    );
    expect(
      await screen.findByText(/Sin verificar — reemplaza con imagen subida/i),
    ).toBeTruthy();
    expect(screen.queryByText(/Registrada y verificada/i)).toBeNull();
    expect(getById).toHaveBeenCalledWith(
      "prod-g6-04",
      undefined,
      expect.any(AbortSignal),
    );
    prodView.unmount();

    const varActView = render(
      <DataModeContext.Provider value="api">
        <CatalogServicesContext.Provider value={services}>
          <MantineProvider>
            <VariantActivationDialog
              product={staleProduct}
              variant={staleVariant}
              opened
              onCancel={() => {}}
              onSuccess={() => {}}
            />
          </MantineProvider>
        </CatalogServicesContext.Provider>
      </DataModeContext.Provider>,
    );
    expect(
      await screen.findByText(/Sube una imagen válida para completar este requisito/i),
    ).toBeTruthy();
    expect(screen.queryByText(/^Verificada$/i)).toBeNull();
    expect(getVariantById).toHaveBeenCalledWith(
      "prod-g6-04",
      "var-g6-04",
      undefined,
      expect.any(AbortSignal),
    );
    varActView.unmount();

    render(
      <DataModeContext.Provider value="api">
        <CatalogServicesContext.Provider value={services}>
          <MantineProvider>
            <VariantReactivationDialog
              product={staleProduct}
              variant={{ ...staleVariant, status: "INACTIVA" }}
              opened
              onCancel={() => {}}
              onSuccess={() => {}}
            />
          </MantineProvider>
        </CatalogServicesContext.Provider>
      </DataModeContext.Provider>,
    );
    expect(
      await screen.findByText(/Sube una imagen válida para completar este requisito/i),
    ).toBeTruthy();
    expect(screen.queryByText(/^Verificada$/i)).toBeNull();
  });
});
