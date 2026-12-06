import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const screens = [
  {
    id: "catalogo",
    path: "/productos/PROD-RUN-001",
    adapter: "mockCatalogRepository",
    methods: ["getById"],
    variant: "product",
    regions: [
      "header",
      "identity",
      "sku-section",
      "technical-attributes",
      "publication-image",
      "preparation-status",
    ],
    final: "Camiseta Running Endurance",
    section: "Variantes y SKUs Vendibles",
    ownHeader: false,
  },
  {
    id: "catalogo-simple",
    path: "/productos/PROD-MOCH-001",
    adapter: "mockCatalogRepository",
    methods: ["getById"],
    variant: "product",
    regions: ["identity", "sku-section", "technical-attributes", "publication-image"],
    final: "Mochila Deportiva Endurance",
    section: "Perfil Físico del SKU Simple",
    ownHeader: false,
  },
  {
    id: "catalogo-edicion",
    path: "/productos/PROD-MOCH-001/editar",
    adapter: "mockCatalogRepository",
    methods: ["getById"],
    variant: "product-edit",
    regions: [
      "product-form-identity",
      "product-form-sales",
      "product-form-physical",
      "product-form-media",
    ],
    final: "Editar: Mochila Deportiva Endurance",
    ownHeader: false,
  },
  {
    id: "preparacion-producto",
    path: "/productos/PROD-MOCH-001/preparacion",
    adapter: "mockCatalogRepository",
    methods: ["getPreparation"],
    variant: "preparation",
    regions: ["pricing-preparation", "inventory-preparation", "activation-checklist"],
    final: "Preparación del producto",
    section: "Checklist para Activación Comercial",
    ownHeader: false,
  },
  {
    id: "variantes",
    path: "/productos/PROD-RUN-001/variantes",
    adapter: "mockCatalogRepository",
    methods: ["getById"],
    variant: "variant-list",
    regions: ["parent-product", "filters", "table"],
    final: "Variantes de Camiseta Running Endurance",
    ownHeader: false,
  },
  {
    id: "inventario",
    path: "/inventario/dashboard",
    adapter: "scenarioInventoryAdapter",
    methods: ["getDashboardKpis", "getLocationDistribution", "getDashboardAlerts", "getStockItems"],
    variant: "inventory-dashboard",
    regions: [
      "inventory-alerts",
      "inventory-kpis",
      "inventory-distribution",
      "table",
    ],
    final: "Dashboard analítico y alertas de stock",
    section: "Inventario analítico por SKU",
    ownHeader: true,
  },
  {
    id: "precios-edicion",
    path: "/precios/editar?target=base",
    adapter: "mockPricingRepository",
    methods: ["readEditable"],
    variant: "price-edit",
    regions: ["price-summary", "price-proposal", "offer-actions", "change-reason"],
    final: "Editar precio",
    section: "Propuesta de nuevos valores",
    ownHeader: true,
  },
  {
    id: "combos",
    path: "/combos/combo-001",
    adapter: "mockCombosRepository",
    methods: ["getById"],
    variant: "combo",
    regions: ["commercial-summary", "reference-prices", "components", "table"],
    final: "Conjunto Trail Esencial",
    section: "Componentes",
    ownHeader: true,
  },
  {
    id: "taxonomia",
    path: "/marcas/nike",
    adapter: "mockBrandAdapter",
    methods: ["obtener"],
    variant: "brand",
    regions: ["identity", "brand-logo"],
    final: "Nike",
    ownHeader: true,
  },
  {
    id: "categorias",
    path: "/categorias/calzado",
    adapter: "mockCategoryAdapter",
    methods: ["obtener"],
    variant: "category",
    regions: ["identity", "hierarchy"],
    final: "Calzado",
    ownHeader: true,
  },
  {
    id: "valores",
    path: "/caracteristicas/color/valores",
    adapter: "mockCharacteristicAdapter",
    methods: ["obtener"],
    variant: "characteristic-values",
    regions: ["new-value", "value-list", "table"],
    final: "Valores de: Color",
    section: "Agregar valor permitido",
    ownHeader: false,
  },
  {
    id: "asociacion",
    path: "/tipos-producto/accesorios/asociar",
    adapter: "mockProductTypeAdapter",
    methods: ["listarCaracteristicasDisponibles"],
    variant: "characteristic-association",
    regions: ["association-fields"],
    final: "Asociar característica",
    section: "Asociar característica al tipo de producto",
    ownHeader: true,
  },
  {
    id: "promociones",
    path: "/promociones/carrera",
    adapter: "mockCampaignRepository",
    methods: ["read"],
    variant: "campaign",
    regions: ["rule-details", "eligible-products", "combination-policy"],
    section: "Alcance de productos y SKU",
    ownHeader: true,
  },
  {
    id: "recomendaciones",
    path: "/recomendaciones/mejora-rendimiento",
    adapter: "mockRecommendationRepository",
    methods: ["read"],
    variant: "recommendation",
    regions: ["rule-details", "products-and-conditions", "table"],
    final: "Mejora tu rendimiento",
    ownHeader: true,
  },
  {
    id: "cupones",
    path: "/cupones/bienvenida15",
    adapter: "mockCouponRepository",
    methods: ["read"],
    variant: "coupon",
    regions: ["rule-details", "validity-and-limits"],
    section: "Configuración del cupón",
    ownHeader: true,
  },
  {
    id: "carga-masiva",
    path: "/carga-masiva/importaciones/batch-processing",
    adapter: "mockBulkRepository",
    methods: ["getImport"],
    variant: "bulk-progress",
    regions: [
      "batch-status",
      "batch-counters",
      "batch-domain-breakdown",
      "batch-rows",
      "table",
    ],
    final: "Seguimiento de importación: batch-processing",
    section: "Lote de importación: batch-processing",
    ownHeader: true,
    status: "Procesando lote",
  },
  {
    id: "importacion-precios",
    path: "/precios/importaciones/batch-013-01",
    adapter: "mockPricingRepository",
    methods: ["readBatch"],
    variant: "price-batch",
    regions: ["batch-status", "batch-counters", "table"],
    final: "Resultado de importación",
    ownHeader: true,
    status: "Completado parcialmente",
  },
  ...[
    { id: "bulk-exito", batch: "batch-completed", status: "Completado" },
    { id: "bulk-mixto", batch: "batch-partial", status: "Completado con observaciones" },
    { id: "bulk-fallo", batch: "batch-failed-general", status: "Fallo general" },
  ].map(({ id, batch, status }) => ({
    id,
    path: `/carga-masiva/importaciones/${batch}/resultado`,
    adapter: "mockBulkRepository",
    methods: ["getImport"],
    variant: "bulk-result",
    regions: ["batch-status", "batch-counters", "batch-rows", "table"],
    final: `Resultado de importación: ${batch}`,
    ownHeader: true,
    status,
  })),
] as const;

type Gate = { release: () => void; wait: Promise<void> };

/** Holds only a named read in the mock module served to this browser. */
async function holdFixtureRead(
  page: Page,
  adapter: string,
  methods: readonly string[],
  variant: string,
  options: { maxAlerts?: number; transform?: (source: string) => string } = {},
) {
  await page.addInitScript(() => {
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    (window as Window & { g6SkeletonGate?: Gate }).g6SkeletonGate = {
      release,
      wait,
    };
  });
  await page.route(
    new RegExp("/" + adapter + "\\.ts(?:\\?.*)?$"),
    async (route) => {
      const response = await route.fetch();
      const source = await response.text();
      const declaration = new RegExp(
        "(async\\s+(?:" + methods.join("|") + ")\\([^)]*\\)\\s*\\{)",
        "g",
      );
      if (!declaration.test(source))
        throw new Error("No se encontró la lectura del fixture " + adapter);
      const gated = source.replace(
          declaration,
          "$1 if (document.querySelector(" +
            JSON.stringify(`[data-skeleton-variant="${variant}"]`) +
            ")) await globalThis.g6SkeletonGate.wait;",
        );
      const alertRead = "this.delegate.getDashboardAlerts(filters, signal)";
      if (options.maxAlerts !== undefined && !gated.includes(alertRead)) {
        throw new Error("No se encontró el origen de las alertas de prueba");
      }
      const fixture = options.maxAlerts === undefined
        ? gated
        : gated.replace(alertRead, `${alertRead}.then(items => items.slice(0, ${options.maxAlerts}))`);
      await route.fulfill({ response, body: options.transform?.(fixture) ?? fixture });
    },
  );
}

async function captureLoading(
  page: Page,
  directory: string,
  fullPage: boolean,
) {
  await mkdir(directory, { recursive: true });
  const frames: { file: string; time: number }[] = [];
  if (fullPage) {
    await page.screenshot({
      path: join(directory, "estructura.png"),
      fullPage: true,
    });
  }
  const capture = async () => {
    const file = "frame-" + String(frames.length).padStart(3, "0") + ".jpg";
    const time = performance.now();
    await page.screenshot({
      path: join(directory, file),
      type: "jpeg",
      quality: 86,
    });
    frames.push({ file, time });
  };
  const starts = performance.now();
  while (performance.now() - starts < 3900) {
    await capture();
    await pause(Math.max(0, 85 - (performance.now() - frames.at(-1)!.time)));
  }
  return async () => {
    await capture();
    if (fullPage) {
      await page.screenshot({
        path: join(directory, "contenido.png"),
        fullPage: true,
      });
    }
    await writeFile(join(directory, "frames.json"), JSON.stringify(frames));
  };
}

type LayoutRegion = {
  placeholder: string;
  content: Locator;
  maxShift: number;
};

function productLayout(page: Page, variant: string): LayoutRegion[] {
  const region = (name: string) => page.getByRole("region", { name, exact: true });
  if (variant === "product-edit") {
    return [
      { placeholder: "product-form-identity", content: region("1. Identidad y Datos Generales"), maxShift: 8 },
      { placeholder: "product-form-sales", content: region("2. Modelo de Venta y Precio Inicial"), maxShift: 22 },
      { placeholder: "product-form-physical", content: region("3. Perfil Físico"), maxShift: 32 },
      { placeholder: "product-form-media", content: region("4. Imagen y Características Técnicas"), maxShift: 52 },
    ];
  }
  if (variant === "product") {
    return [
      { placeholder: "identity", content: region("Identidad y Clasificación"), maxShift: 8 },
      {
        placeholder: "sku-section",
        content: page.getByRole("region", { name: /Perfil Físico del SKU Simple|Variantes y SKUs Vendibles/ }),
        maxShift: 20,
      },
      { placeholder: "technical-attributes", content: region("Características Técnicas"), maxShift: 100 },
      {
        placeholder: "publication-image",
        content: page.getByText("Imagen de publicación", { exact: true }).locator(".."),
        maxShift: 8,
      },
      {
        placeholder: "preparation-status",
        content: page.getByText("Estado de preparación", { exact: true }).locator("../.."),
        maxShift: 40,
      },
    ];
  }
  return [];
}

for (const screen of screens) {
  test(`UX-P0-02 · ${screen.id}, estructura inicial y contenido final`, async ({
    page,
  }) => {
    await holdFixtureRead(page, screen.adapter, screen.methods, screen.variant);
    await page.goto(screen.path, { waitUntil: "commit" });
    const loading = page.locator(`[data-skeleton-variant="${screen.variant}"]`);
    await expect(loading).toBeVisible({ timeout: 12000 });

    for (const name of screen.regions) {
      await expect(
        loading.locator(`[data-skeleton-region="${name}"]`).first(),
      ).toBeAttached();
    }

    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveCount(screen.ownHeader ? 1 : 0);
    await expect(
      loading.locator('[data-skeleton-region="header"]'),
    ).toHaveCount(screen.ownHeader ? 0 : 1);
    if (screen.variant === "inventory-dashboard") {
      await expect(
        page.getByRole("textbox", { name: "Buscar en inventario" }),
      ).toBeVisible();
      await expect(
        loading.locator('[data-skeleton-region="inventory-kpis"] > *'),
      ).toHaveCount(12);
    }
    if (screen.variant === "product") {
      const sku = loading.locator('[data-skeleton-region="sku-section"]');
      await expect(sku).toBeVisible();
      await expect(sku.locator("table, input, button")).toHaveCount(0);
    }
    if (screen.variant === "bulk-progress" || screen.variant === "bulk-result") {
      await expect(loading.locator('[data-skeleton-region="batch-rows"] thead th')).toHaveCount(8);
    }
    const headerTop = screen.ownHeader
      ? (await heading.boundingBox())?.y
      : undefined;
    const navigation = page.getByRole("navigation", {
      name: "Navegación de la aplicación",
    });
    const initialNavigation = await navigation.boundingBox();
    expect(initialNavigation).not.toBeNull();
    const layout = productLayout(page, screen.variant);
    if (layout.length > 0) await page.evaluate(() => document.fonts.ready);
    const before = await Promise.all(layout.map(({ placeholder }) =>
      loading.locator(`[data-skeleton-region="${placeholder}"]`).boundingBox(),
    ));
    const directory = process.env.G6_SKELETON_ARTIFACT_DIR;
    const captureFinal = directory
      ? await captureLoading(
          page,
          join(directory, screen.id),
          screen.id === "inventario" || layout.length > 0,
        )
      : undefined;
    await page.evaluate(() =>
      (window as Window & { g6SkeletonGate?: Gate }).g6SkeletonGate?.release(),
    );
    await expect(loading).toHaveCount(0);
    await expect(heading).toHaveCount(1);
    if ("final" in screen) await expect(heading).toHaveText(screen.final);
    if (screen.variant === "inventory-dashboard") {
      await expect(page.getByRole("region", { name: "Listado de alertas operativas" }))
        .toHaveAttribute("aria-busy", "false");
      await expect(page.getByRole("button", { name: /Ver más.*Alertas/ }).first()).toBeVisible();
      await expect(page.getByRole("table", { name: "Existencias detalladas filtrables en almacenes y tiendas" }))
        .toBeVisible();
    }
    if ("section" in screen)
      await expect(
        page.getByRole("heading", { name: screen.section }),
      ).toBeVisible();
    if ("status" in screen)
      await expect(
        page.getByText(screen.status, { exact: true }).first(),
      ).toBeVisible();
    if (screen.id === "catalogo") {
      await expect(page.getByRole("columnheader", { name: "SKU Vendible" })).toBeVisible();
      await expect(page.getByRole("region", { name: "Perfil Físico del SKU Simple" })).toHaveCount(0);
    }
    if (screen.id === "catalogo-simple") {
      await expect(page.getByText("Peso", { exact: true })).toBeVisible();
      await expect(page.getByRole("region", { name: "Variantes y SKUs Vendibles" })).toHaveCount(0);
    }
    if (screen.id === "catalogo-edicion") {
      await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeEnabled();
    }
    for (const [index, { placeholder, content, maxShift }] of layout.entries()) {
      await expect(content).toBeVisible();
      const initial = before[index]!;
      const final = (await content.boundingBox())!;
      expect.soft(Math.abs(final.x - initial.x), `${placeholder}: columna`).toBeLessThanOrEqual(2);
      expect.soft(Math.abs(final.width - initial.width), `${placeholder}: ancho`).toBeLessThanOrEqual(2);
      expect.soft(Math.abs(final.y - initial.y), `${placeholder}: inicio ${initial.y} → ${final.y}`).toBeLessThanOrEqual(maxShift);
    }
    if (headerTop !== undefined) {
      const loadedTop = (await heading.boundingBox())?.y;
      expect(Math.abs((loadedTop ?? Infinity) - headerTop)).toBeLessThanOrEqual(
        12,
      );
    }
    expect(await navigation.boundingBox()).toEqual(initialNavigation);
    await captureFinal?.();
  });
}

for (const count of [0, 1, 2, undefined]) {
  const fixture = count === 1 ? "una alerta" : `${count ?? "muchas"} alertas`;
  test(`UX-P0-02 · Inventario conserva la geometría tras resolver ${fixture}`, async ({ page }) => {
    await holdFixtureRead(
      page, "scenarioInventoryAdapter", ["getDashboardAlerts"], "inventory-dashboard", { maxAlerts: count },
    );
    await page.goto("/inventario/dashboard");
    const region = page.getByRole("region", { name: "Listado de alertas operativas" });
    const kpis = page.getByRole("heading", { name: "Resumen de indicadores clave" });
    const distribution = page.getByRole("heading", { name: "Distribución de stock por ubicación física" });
    const skuTable = page.getByRole("heading", { name: "Inventario analítico por SKU" });
    await expect(region).toHaveAttribute("aria-busy", "true");
    // Deja resolver el agregado para medir únicamente el efecto de las alertas.
    await expect(page.getByLabel("Indicadores de inventario")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const anchors = [region, kpis, distribution, skuTable];
    const before = await Promise.all(anchors.map((anchor) => anchor.boundingBox()));
    expect(before.every(Boolean)).toBe(true);

    await page.evaluate(() =>
      (window as Window & { g6SkeletonGate?: Gate }).g6SkeletonGate?.release(),
    );
    await expect(region).toHaveAttribute("aria-busy", "false");
    const expand = region.getByRole("button", { name: /Ver más.*Alertas/ });
    let total = await region.getByRole("link").count();
    const groupCount = await expand.count();
    const evidence = count === undefined && process.env.G6_SKELETON_ARTIFACT_DIR
      ? join(process.env.G6_SKELETON_ARTIFACT_DIR, "inventario")
      : undefined;
    if (count === undefined) {
      expect(groupCount).toBeGreaterThan(0);
      await expect(expand.last()).toBeInViewport();
    }
    if (evidence) {
      await mkdir(evidence, { recursive: true });
      await page.screenshot({ path: join(evidence, "alertas-resumen.png"), animations: "disabled" });
    }
    for (const [index, button] of (await expand.all()).entries()) {
      const size = Number((await button.innerText()).match(/\((\d+)\)/)?.[1]);
      expect(size).toBeGreaterThan(1);
      await button.focus();
      await expect(button).toBeFocused();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("link")).toHaveCount(size);
      if (evidence && index === 0) {
        await page.screenshot({ path: join(evidence, "alertas-agrupadas.png"), animations: "disabled" });
      }
      await dialog.getByRole("button", { name: "Cerrar alertas" }).focus();
      for (let index = 0; index < size; index++) {
        await page.keyboard.press("Tab");
      }
      await expect(dialog.getByRole("link").last()).toBeFocused();
      await expect(dialog.getByRole("link").last()).toBeInViewport();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(button).toBeFocused();
      total += size;
    }
    if (count === undefined) {
      expect(total).toBeGreaterThan(2);
    } else {
      expect(total).toBe(count);
    }
    await expect(page.getByText(total === 1 ? "1 alerta" : `${total} alertas`, { exact: true })).toBeVisible();
    if (count === 0) {
      await expect(region.getByText("Sin alertas operativas activas")).toBeVisible();
      await expect(region).not.toHaveAccessibleDescription("Desplázate para ver más");
    }
    const after = await Promise.all(anchors.map((anchor) => anchor.boundingBox()));
    for (const [index, rect] of after.entries()) {
      expect(rect).not.toBeNull();
      const label = ["región de alertas", "KPIs", "distribución", "tabla SKU"][index];
      expect(Math.abs(rect!.y - before[index]!.y), `${label}: ${before[index]!.y} → ${rect!.y}`).toBeLessThanOrEqual(2);
    }
    expect(after[0]?.height).toBe(before[0]?.height);
  });
}

test("UX-P0-02 · navegación fría a Inventario conserva la estructura durante módulo y consulta", async ({ page }) => {
  test.setTimeout(60_000);
  await holdFixtureRead(page, "scenarioInventoryAdapter", [
    "getDashboardKpis", "getLocationDistribution", "getDashboardAlerts", "getStockItems",
  ], "inventory-dashboard");
  let releaseModule!: () => void;
  const moduleGate = new Promise<void>((resolve) => { releaseModule = resolve; });
  await page.route(/\/InventoryDashboardPage\.tsx(?:\?.*)?$/, async (route) => {
    await moduleGate;
    await route.continue();
  });
  await page.goto("/productos", { waitUntil: "commit" });
  await expect(page.getByRole("heading", { name: "Gestión de productos" })).toBeVisible({ timeout: 25_000 });
  const shellFlashes: string[] = [];
  await page.exposeFunction("reportGenericInventoryFallback", () => shellFlashes.push("shell"));
  await page.evaluate(() => {
    const selector = '[data-skeleton-variant="shell"]';
    const observer = new MutationObserver((changes) => {
      for (const change of changes) {
        for (const node of change.addedNodes) {
          if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) {
            (window as Window & { reportGenericInventoryFallback?: () => void }).reportGenericInventoryFallback?.();
          }
        }
      }
    });
    observer.observe(document.getElementById("contenido")!, { childList: true, subtree: true });
  });
  const nav = page.getByRole("navigation", { name: "Navegación de la aplicación" });
  await nav.getByRole("link", { name: "Dashboard analítico", exact: true }).click();
  const moduleLoading = page.locator('[data-inventory-route-loading="dashboard"]');
  const dataLoading = page.locator('[data-skeleton-variant="inventory-dashboard"]');
  const header = page.getByRole("heading", { name: "Dashboard analítico y alertas de stock" });
  const alerts = page.getByRole("region", { name: "Listado de alertas operativas" });
  const kpis = page.getByRole("heading", { name: "Resumen de indicadores clave" });
  const anchors = [header, alerts, kpis];
  const stock = page.getByRole("region", { name: "Inventario analítico por SKU" });
  const stockFilters = stock.getByRole("region", { name: "Filtros" });
  const stockTable = stock.locator('[data-dashboard-stock="table"]');
  async function stockPositions() {
    const panel = (await stock.boundingBox())!;
    const filters = (await stockFilters.boundingBox())!;
    const table = (await stockTable.boundingBox())!;
    return {
      filtersTop: filters.y - panel.y,
      filtersWidth: filters.width,
      filtersHeight: filters.height,
      tableTop: table.y - panel.y,
      tableWidth: table.width,
    };
  }
  async function positions() {
    await page.evaluate(() => document.fonts.ready);
    return Promise.all(anchors.map(async (anchor) => {
      await expect(anchor).toBeVisible();
      const rect = await anchor.boundingBox();
      expect(rect).not.toBeNull();
      return { x: rect!.x, y: rect!.y, width: rect!.width };
    }));
  }
  async function capturePhase(phase: string) {
    await captureRoutePhase(page, "inventario-ruta-fria", phase, stock);
  }

  await expect(moduleLoading).toBeVisible({ timeout: 25_000 });
  await expect(dataLoading).toHaveCount(0);
  await expect(alerts).toHaveAttribute("aria-busy", "true");
  await expect(moduleLoading.locator('[data-skeleton-region="inventory-kpis"] > *')).toHaveCount(12);
  const cold = await positions();
  await expect(stockFilters.locator(".mantine-Skeleton-root")).toHaveCount(6);
  await expect(stockTable.locator("thead th")).toHaveCount(10);
  const stockCold = await stockPositions();
  await capturePhase("1-modulo");

  releaseModule();
  await expect(moduleLoading).toHaveCount(0);
  await expect(dataLoading).toBeVisible();
  await expect(alerts).toHaveAttribute("aria-busy", "true");
  expect(await positions()).toEqual(cold);
  await expect(stockFilters.getByRole("textbox", { name: "Buscar en inventario" })).toBeVisible();
  await expect(stockFilters.getByRole("button", { name: "Limpiar" })).toBeVisible();
  await expect(stockTable.locator("thead th")).toHaveCount(10);
  const stockQuery = await stockPositions();
  for (const key of Object.keys(stockCold) as (keyof typeof stockCold)[]) {
    expect(Math.abs(stockQuery[key] - stockCold[key]), `Dashboard ${key}: módulo ${stockCold[key]}, consulta ${stockQuery[key]}`).toBeLessThanOrEqual(12);
  }
  await capturePhase("2-consulta");

  await page.evaluate(() => (window as Window & { g6SkeletonGate?: Gate }).g6SkeletonGate?.release());
  await expect(dataLoading).toHaveCount(0);
  await expect(alerts).toHaveAttribute("aria-busy", "false");
  await expect(page.getByLabel("Indicadores de inventario")).toBeVisible();
  expect(await positions()).toEqual(cold);
  await expect(stockTable.getByRole("table", { name: "Existencias detalladas filtrables en almacenes y tiendas" })).toBeVisible();
  await expect(stockTable.locator("tbody tr").first()).toBeVisible();
  expect(await stockPositions()).toEqual(stockQuery);
  await capturePhase("3-contenido");
  expect(shellFlashes).toEqual([]);
});

test("UX-P0-02 · Control de stock anticipa veinte filas en la primera página y el paginador", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/tests/harness/inventory-adapter.html?stock-pagination=1&path=%2Finventario", { waitUntil: "commit" });
  const loading = page.locator('main [role="status"]').filter({ has: page.locator('[data-skeleton-region="table"]') });
  const paginationSkeleton = page.locator('[data-skeleton-region="stock-pagination"]');
  await expect(loading.locator("tbody tr")).toHaveCount(20, { timeout: 25_000 });
  await expect(paginationSkeleton).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const before = await paginationSkeleton.boundingBox();
  expect(before).not.toBeNull();
  const directory = process.env.G6_SKELETON_ARTIFACT_DIR;
  const folder = directory && join(directory, "inventario-stock-paginado");
  if (folder) {
    await mkdir(folder, { recursive: true });
    await page.screenshot({ path: join(folder, "1-consulta.png"), fullPage: true });
  }

  await page.evaluate(() => window.releaseInventoryPage?.());
  const table = page.getByRole("table", { name: "Tabla de inventario por SKU y ubicación física" });
  await expect(table.locator("tbody tr")).toHaveCount(20);
  await expect(table.getByText("PAG-STOCK-1", { exact: true })).toBeVisible();
  const total = page.getByText("30 saldos físicos", { exact: true });
  const pagination = total.locator("..");
  await expect(pagination).toBeVisible();
  await expect(paginationSkeleton).toHaveCount(0);
  const after = await pagination.boundingBox();
  expect(after).not.toBeNull();
  expect(Math.abs(after!.y - before!.y), `Paginación: ${before!.y} → ${after!.y}`).toBeLessThanOrEqual(32);
  expect(after!.width).toBe(before!.width);
  if (folder) await page.screenshot({ path: join(folder, "2-contenido.png"), fullPage: true });

  await pagination.getByRole("button", { name: "2", exact: true }).click();
  await expect(page).toHaveURL(/pagina=2$/);
  await expect(table.locator("tbody tr")).toHaveCount(10);
  await expect(table.getByText("PAG-STOCK-21", { exact: true })).toBeVisible();
});

test("UX-P0-02 · Umbrales mantiene las tarjetas y la sección de excepciones durante ambas cargas", async ({ page }) => {
  test.setTimeout(60_000);
  await holdFixtureRead(page, "scenarioInventoryAdapter", ["getThresholds"], "thresholds");
  let releaseModule!: () => void;
  const moduleGate = new Promise<void>((resolve) => { releaseModule = resolve; });
  await page.route(/\/ThresholdsPage\.tsx(?:\?.*)?$/, async (route) => {
    await moduleGate;
    await route.continue();
  });
  await page.goto("/inventario/umbrales", { waitUntil: "commit" });
  const moduleLoading = page.locator('[data-inventory-route-loading="thresholds"]');
  const queryLoading = page.locator('[data-skeleton-variant="thresholds"]');
  const regions = [
    page.getByRole("region", { name: "Umbral global por defecto" }),
    page.getByRole("region", { name: "Configurar excepción por SKU" }),
    page.getByRole("region", { name: "Excepciones activas por SKU" }),
  ] as const;
  async function capturePhase(phase: string) {
    await captureRoutePhase(page, "inventario-umbrales", phase);
  }
  async function positions() {
    await page.evaluate(() => document.fonts.ready);
    async function measure(region: Locator) {
      await expect(region).toBeVisible();
      return (await region.boundingBox())!;
    }
    return Promise.all([measure(regions[0]), measure(regions[1]), measure(regions[2])]);
  }

  await expect(moduleLoading).toBeVisible({ timeout: 25_000 });
  await expect(queryLoading).toBeVisible();
  const cold = await positions();
  expect(cold[0].y).toBe(cold[1].y);
  expect(cold[1].x).toBeGreaterThan(cold[0].x + cold[0].width);
  expect(cold[2].y).toBeGreaterThan(cold[1].y + cold[1].height);
  await capturePhase("1-modulo");

  releaseModule();
  await expect(moduleLoading).toHaveCount(0);
  await expect(queryLoading).toBeVisible();
  expect(await positions()).toEqual(cold);
  await capturePhase("2-consulta");

  await page.evaluate(() => (window as Window & { g6SkeletonGate?: Gate }).g6SkeletonGate?.release());
  await expect(queryLoading).toHaveCount(0);
  await expect(regions[0].getByLabel("Umbral global de stock bajo")).toBeVisible();
  await expect(regions[1].getByLabel("Seleccionar SKU para umbral")).toBeVisible();
  const loaded = await positions();
  for (const [index, region] of loaded.entries()) {
    const skeleton = cold[index]!;
    expect(region.x).toBe(skeleton.x);
    expect(region.width).toBe(skeleton.width);
    expect(Math.abs(region.y - skeleton.y), `Umbrales región ${index + 1}: ${skeleton.y} → ${region.y}`).toBeLessThanOrEqual(24);
  }
  await capturePhase("3-contenido");
});

async function holdRouteModule(page: Page, module: string) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route(new RegExp("/" + module + "\\.tsx(?:\\?.*)?$"), async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

async function captureRoutePhase(page: Page, family: string, phase: string, focusedRegion?: Locator) {
  const directory = process.env.G6_SKELETON_ARTIFACT_DIR;
  if (!directory) return;
  const folder = join(directory, family, phase);
  await mkdir(folder, { recursive: true });
  const bounds = await focusedRegion?.boundingBox();
  const scrollY = await page.evaluate(() => window.scrollY);
  const focus = bounds && { ...bounds, y: bounds.y + scrollY };
  const duration = phase === "1-modulo" ? 1250 : phase === "2-consulta" ? 4000 : 0;
  const frames: { file: string; time: number }[] = [];
  const started = performance.now();
  do {
    const time = performance.now() - started;
    const file = `frame-${String(frames.length).padStart(3, "0")}.jpg`;
    await page.screenshot({ path: join(folder, file), type: "jpeg", quality: 88, fullPage: true });
    frames.push({ file, time });
    if (duration) await pause(Math.max(0, 90 - (performance.now() - started - time)));
  } while (performance.now() - started < duration);
  await writeFile(join(folder, "frames.json"), JSON.stringify({ frames, focus }));
}

async function releaseRouteRead(page: Page) {
  await page.evaluate(() => (window as Window & { g6SkeletonGate?: Gate }).g6SkeletonGate?.release());
}

const coldRoutes = [
  { id: "precios-edicion", module: "EditPricePage", region: "price-proposal", final: "Propuesta de nuevos valores" },
  { id: "promociones", module: "CampaignDetailPage", region: "eligible-products", final: "Alcance de productos y SKU" },
  { id: "carga-masiva", module: "BulkProgressPage", region: "batch-rows", final: "Lote de importación: batch-processing" },
] as const;

for (const route of coldRoutes) {
  const screen = screens.find(({ id }) => id === route.id)!;
  test(`UX-P0-02 · abrir ${route.id} en frío conserva su familia hasta cargar los datos`, async ({ page }) => {
    test.setTimeout(60_000);
    await holdFixtureRead(page, screen.adapter, screen.methods, screen.variant);
    const releaseModule = await holdRouteModule(page, route.module);
    await page.goto(screen.path, { waitUntil: "commit" });
    const module = page.locator(`[data-route-loading="${screen.variant}"]`);
    const loading = page.locator(`[data-skeleton-variant="${screen.variant}"]`);
    const region = (scope: Locator) => scope.locator(`[data-skeleton-region="${route.region}"]`);

    await expect(region(module)).toBeVisible({ timeout: 25_000 });
    const header = await page.getByRole("navigation", { name: "Navegación de la aplicación" }).boundingBox();
    await captureRoutePhase(page, `fria-${route.id}`, "1-modulo");
    releaseModule();
    await expect(module).toHaveCount(0);
    await expect(region(loading)).toBeVisible();
    await captureRoutePhase(page, `fria-${route.id}`, "2-consulta");
    await releaseRouteRead(page);
    await expect(page.getByText(route.final, { exact: true }).first()).toBeVisible();
    await expect(loading).toHaveCount(0);
    expect(await page.getByRole("navigation", { name: "Navegación de la aplicación" }).boundingBox()).toEqual(header);
    await captureRoutePhase(page, `fria-${route.id}`, "3-contenido");
  });
}

for (const variant of [
  { id: "variante-alta", path: "/productos/PROD-RUN-001/variantes/nueva", module: "VariantCreatePage", reads: ["getById"], title: "Nueva Variante (SKU)" },
  { id: "variante-edicion", path: "/productos/PROD-RUN-001/variantes/VAR-RUN-BLA-M/editar", module: "VariantEditPage", reads: ["getById", "getVariantById"], title: "Editar Variante: CAM-RUN-BLA-M" },
]) {
  test(`UX-P0-02 · ${variant.id} conserva las tres secciones entre módulo, consulta y formulario`, async ({ page }) => {
    test.setTimeout(60_000);
    await holdFixtureRead(page, "mockCatalogRepository", variant.reads, "variant-form");
    const releaseModule = await holdRouteModule(page, variant.module);
    await page.goto(variant.path, { waitUntil: "commit" });
    const module = page.locator('[data-route-loading="variant-form"]');
    const loading = page.locator('[data-skeleton-variant="variant-form"]');
    const fields = ["identity", "attributes", "media"];
    const titles = ["1. Identidad y SKU", "2. Atributos de la Variante (Taxonomía)", "3. Imagen y Perfil Físico"];
    const placeholders = fields.map((field) => loading.locator(`[data-skeleton-region="variant-form-${field}"]`));
    await expect(module).toBeVisible({ timeout: 25_000 });
    await page.evaluate(() => document.fonts.ready);
    const initial = await Promise.all(placeholders.map(async (block) => (await block.boundingBox())!));
    await captureRoutePhase(page, variant.id, "1-modulo");
    releaseModule();
    await expect(module).toHaveCount(0);
    await expect(loading).toBeVisible();
    expect(await Promise.all(placeholders.map((block) => block.boundingBox()))).toEqual(initial);
    await captureRoutePhase(page, variant.id, "2-consulta");
    await releaseRouteRead(page);
    await expect(page.getByRole("heading", { name: variant.title })).toBeVisible();
    await expect(loading).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Guardar (Variante|Cambios)/ }).first()).toBeEnabled();
    for (const [index, title] of titles.entries()) {
      const section = page.getByRole("region", { name: title });
      await expect(section).toBeVisible();
      const before = initial[index]!;
      const after = (await section.boundingBox())!;
      expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(2);
      expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(2);
      if (index === 0) expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(24);
    }
    const media = page.getByRole("region", { name: titles[2] });
    const measures = await Promise.all(["Peso (kg)", "Largo (cm)", "Ancho (cm)", "Alto (cm)"].map((name) => media.getByRole("textbox", { name }).boundingBox()));
    expect(new Set(measures.map((rect) => rect?.y)).size).toBe(1);
    await captureRoutePhase(page, variant.id, "3-contenido");
  });
}

test("UX-P0-02 · listado de Catálogo reserva diez filas y el paginador durante la carga inicial", async ({ page }) => {
  test.setTimeout(60_000);
  await holdFixtureRead(page, "mockCatalogRepository", ["list"], "product-list", {
    transform: (source) => {
      const count = "const total = filtered.length;";
      expect(source).toContain(count);
      return source.replace(count, `
        filtered = filtered.concat(filtered.slice(0, 5).map((product, index) => ({
          ...product, id: "PAG-CAT-" + index, skuBase: "PAG-CAT-" + index,
        })));
        ${count}
      `);
    },
  });
  const releaseModule = await holdRouteModule(page, "ProductsPage");
  await page.goto("/productos", { waitUntil: "commit" });
  const module = page.locator('[data-route-loading="product-list"]');
  const loading = page.locator('[data-skeleton-variant="product-list"]');
  const tableRows = (scope: Locator) => scope.locator('[data-skeleton-region="table"] tbody tr');
  const footerSkeleton = page.locator('[data-skeleton-region="table-pagination"]');
  await expect(module).toBeVisible({ timeout: 25_000 });
  await expect(tableRows(module)).toHaveCount(10);
  await expect(footerSkeleton).toBeVisible();
  await captureRoutePhase(page, "catalogo-listado", "1-modulo");

  releaseModule();
  await expect(module).toHaveCount(0);
  await expect(loading).toBeVisible();
  await expect(tableRows(loading)).toHaveCount(10);
  await expect(page.getByText("Cargando filtros de Taxonomía...")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const before = (await footerSkeleton.boundingBox())!;
  await captureRoutePhase(page, "catalogo-listado", "2-consulta");

  await releaseRouteRead(page);
  const table = page.getByRole("table", { name: "Listado de productos" });
  await expect(table.locator("tbody tr")).toHaveCount(10);
  const total = page.getByText(/^Mostrando 1 a 10 de \d+$/);
  await expect(total).toBeVisible();
  const pagination = total.locator("..");
  const after = (await pagination.boundingBox())!;
  expect(Math.abs(after.y - before.y), `Paginación de Catálogo: ${before.y} → ${after.y}`).toBeLessThanOrEqual(32);
  expect(after.width).toBe(before.width);
  await captureRoutePhase(page, "catalogo-listado", "3-contenido");

  await pagination.getByRole("button", { name: "Página siguiente" }).click();
  await expect(page).toHaveURL(/pagina=2$/);
  await expect(page.getByText(/^Mostrando 11 a \d+ de \d+$/)).toBeVisible();
});
