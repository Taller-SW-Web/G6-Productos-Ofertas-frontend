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
    <DataModeContext.Provider value={paginatedStock || apiAdmin ? "api" : "mock"}>
      <AdminApiContext.Provider value={paginatedStock || apiAdmin}>
        <App />
      </AdminApiContext.Provider>
    </DataModeContext.Provider>
  </MantineProvider>,
);
