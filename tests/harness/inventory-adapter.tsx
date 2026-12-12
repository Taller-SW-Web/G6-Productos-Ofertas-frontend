import { InventoryError } from "../../src/features/inventory/services/inventoryErrors";
import { createRoot } from "react-dom/client";
import { MantineProvider } from "@mantine/core";
import "@mantine/core/styles.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/oswald/latin-700.css";
import "../../src/theme/global.css";
import { theme, cssVariablesResolver } from "../../src/theme/theme";
import { DataModeContext } from "../../src/app/config/DataModeContext";
import { AdminApiContext } from "../../src/app/config/AdminApiContext";
import { AuthSessionContext } from "../../src/app/config/AuthSessionContext";
import { createCatalogFixtureSession } from "./catalogSession";
import { CatalogServicesContext } from "../../src/features/catalog/services/CatalogServicesContext";
import { createCatalogServices } from "../../src/features/catalog/services/catalogServices";
import { createUnavailableApiCatalogRepository } from "../../src/features/catalog/adapters/unavailableApiCatalogRepository";
import { createHttpInventoryRepository } from "../../src/features/inventory/adapters/apiInventoryAdapter";
import type { ProductDetailView } from "../../src/features/catalog/services/catalogRepository";
import { resetInventoryRepository } from "../../src/features/inventory/services/inventoryProvider";
import type { StockFiltersQuery } from "../../src/features/inventory/services/inventoryTypes";
import {
  AlternateInventoryRepository,
  type AlternateInventoryAudit,
} from "../adapters/alternateInventoryRepository";

declare global {
  interface Window {
    inventoryAudit: AlternateInventoryAudit;
    releaseInventoryPage?: () => void;
    releaseFilterOptions?: () => void;
    filterOptionsRequested?: boolean;
  }
}

const params = new URLSearchParams(window.location.search);
const repository = new AlternateInventoryRepository();
window.inventoryAudit = repository.audit;
if (params.has("deny-transfers")) {
  repository.getTransfers = async () => { throw new InventoryError("SIN_PERMISO", "Acceso denegado"); };
}
repository.audit.failRead = params.get("fail-read") === "1";
repository.audit.failReceive = params.get("fail-receive") === "1";
repository.audit.empty = params.get("empty") === "1";
repository.audit.failCategories = params.get("fail-categories") === "1";
repository.audit.failBrands = params.get("fail-brands") === "1";
repository.audit.failLocations = params.get("fail-locations") === "1";
const paginatedStock = params.get("stock-pagination") === "1";
const apiAdmin = params.get("api-admin") === "1";
const stockInitial = params.has("stock-initial");
const session = stockInitial ? createCatalogFixtureSession() : null;
const catalog = stockInitial ? createCatalogServices("api", {
  apiCatalog: () => {
    const product: ProductDetailView = {
      id: "346db615-17e7-428b-8478-d69951e374d9", name: "Producto de entrada", skuBase: "ALT-RUN-41-BLU",
      hasVariants: false, status: "BORRADOR", preparationSummary: "COMPLETED", catalogVersion: 1,
      categoryId: "test-category", categoryName: "Calzado", brandId: "test-brand", brandName: "Inka",
      typeId: "test-type", typeName: "Simple", description: "", images: [], attributes: [],
      physicalProfile: null, variants: [],
      preparation: {
        productId: "346db615-17e7-428b-8478-d69951e374d9", hasVariants: false,
        pricing: { status: "COMPLETED", manualRetryAllowed: false },
        inventario: { status: "COMPLETED", manualRetryAllowed: false }, variantes: [],
      },
    };
    return {
      ...createUnavailableApiCatalogRepository(),
      list: async () => ({ items: [product], total: 1, page: 1, pageSize: 100 }),
      getPreparation: async () => product.preparation!,
    };
  },
}) : null;
if (stockInitial) {
  const http = createHttpInventoryRepository({ transport: { request: (path, request) => fetch(path, request) } });
  Object.assign(repository, { registerInitialStock: http.registerInitialStock });
}
if (params.get("defer-options") === "1") {
  window.filterOptionsRequested = false;
  const optionsGate = new Promise<void>((resolve) => {
    window.releaseFilterOptions = resolve;
  });
  const baseCategories = repository.getCategories?.bind(repository);
  const baseBrands = repository.getBrands?.bind(repository);
  const baseLocations = repository.getLocations?.bind(repository);
  repository.getCategories = async () => {
    window.filterOptionsRequested = true;
    await optionsGate;
    return baseCategories ? baseCategories() : [];
  };
  repository.getBrands = async () => {
    window.filterOptionsRequested = true;
    await optionsGate;
    return baseBrands ? baseBrands() : [];
  };
  repository.getLocations = async () => {
    window.filterOptionsRequested = true;
    await optionsGate;
    return baseLocations ? baseLocations() : [];
  };
}
if (paginatedStock) {
  const response = new Promise<void>((resolve) => { window.releaseInventoryPage = resolve; });
  Object.assign(repository, {
    async getStockPage(filters: StockFiltersQuery, page: number, pageSize: number) {
      await response;
      const [fixture] = await repository.getStockItems(filters);
      const total = 30;
      const offset = (page - 1) * pageSize;
      const count = Math.max(0, Math.min(pageSize, total - offset));
      return {
        items: fixture ? Array.from({ length: count }, (_, index) => ({
          ...fixture,
          sku: `PAG-STOCK-${offset + index + 1}`,
        })) : [],
        total,
        pages: Math.ceil(total / pageSize),
      };
    },
  });
}

// Inyectar el repositorio alternativo en el singleton
resetInventoryRepository(repository);

window.history.replaceState(null, "", params.get("path") ?? "/inventario");

const { FeatureTestApp: App } = await import("./FeatureTestApp");

createRoot(document.getElementById("root")!).render(
  <MantineProvider
    theme={theme}
    cssVariablesResolver={cssVariablesResolver}
    forceColorScheme="light"
  >
    <DataModeContext.Provider value={paginatedStock || apiAdmin || stockInitial ? "api" : "mock"}>
      <AdminApiContext.Provider value={paginatedStock || apiAdmin || stockInitial}>
        <CatalogServicesContext.Provider value={catalog}>
          <AuthSessionContext.Provider value={session}>
            <App />
          </AuthSessionContext.Provider>
        </CatalogServicesContext.Provider>
      </AdminApiContext.Provider>
    </DataModeContext.Provider>
  </MantineProvider>,
);
