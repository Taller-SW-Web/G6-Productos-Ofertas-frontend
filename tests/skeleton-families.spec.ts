import { expect, test, type Page } from "@playwright/test";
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
      "variants",
      "technical-attributes",
      "publication-image",
      "preparation-status",
    ],
    final: "Camiseta Running Endurance",
    section: "Variantes y SKUs Vendibles",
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
    methods: ["getDashboardKpis"],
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
] as const;

type Gate = { release: () => void; wait: Promise<void> };

/** Holds only a named read in the mock module served to this browser. */
async function holdFixtureRead(
  page: Page,
  adapter: string,
  methods: readonly string[],
  variant: string,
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
      await route.fulfill({
        response,
        body: source.replace(
          declaration,
          "$1 if (document.querySelector(" +
            JSON.stringify(`[data-skeleton-variant="${variant}"]`) +
            ")) await globalThis.g6SkeletonGate.wait;",
        ),
      });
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
    const headerTop = screen.ownHeader
      ? (await heading.boundingBox())?.y
      : undefined;
    const navigation = page.getByRole("navigation", {
      name: "Navegación de la aplicación",
    });
    const initialNavigation = await navigation.boundingBox();
    expect(initialNavigation).not.toBeNull();
    const directory = process.env.G6_SKELETON_ARTIFACT_DIR;
    const captureFinal = directory
      ? await captureLoading(
          page,
          join(directory, screen.id),
          screen.id === "inventario",
        )
      : undefined;
    await page.evaluate(() =>
      (window as Window & { g6SkeletonGate?: Gate }).g6SkeletonGate?.release(),
    );
    await expect(loading).toHaveCount(0);
    await expect(heading).toHaveCount(1);
    if ("final" in screen) await expect(heading).toHaveText(screen.final);
    if ("section" in screen)
      await expect(
        page.getByRole("heading", { name: screen.section }),
      ).toBeVisible();
    if ("status" in screen)
      await expect(
        page.getByText(screen.status, { exact: true }).first(),
      ).toBeVisible();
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
