import { expect, it, vi } from "vitest";
import type { CatalogRepository, ProductView } from "../../catalog/services/catalogRepository";
import { findDraftInventoryPreparation } from "./findDraftInventoryPreparation";

const draft: ProductView = {
  id: "producto-demo",
  name: "Camiseta de prueba",
  skuBase: "CAMISETA-DEMO",
  hasVariants: false,
  categoryId: "categoria",
  categoryName: "Camisetas",
  typeId: "tipo",
  typeName: "Camiseta",
  brandId: "marca",
  brandName: "Marca",
  status: "BORRADOR",
  preparationSummary: "COMPLETED",
  catalogVersion: 1,
};

it("consulta la preparación del borrador simple cuyo SKU coincide exactamente", async () => {
  const catalog = {
    list: vi.fn<CatalogRepository["list"]>().mockResolvedValue({
      items: [{ ...draft, skuBase: "CAMISETA-DEMO-OTRA" }, draft],
      total: 2,
      page: 1,
      pageSize: 100,
    }),
    getPreparation: vi.fn<CatalogRepository["getPreparation"]>().mockResolvedValue({
      productId: draft.id,
      hasVariants: false,
      pricing: { status: "PENDING", manualRetryAllowed: false },
      inventario: { status: "COMPLETED", manualRetryAllowed: false },
      variantes: [],
    }),
  };
  const { signal } = new AbortController();

  await expect(findDraftInventoryPreparation(catalog, "CAMISETA-DEMO", signal)).resolves.toEqual({
    inventoryStatus: "COMPLETED",
    productId: draft.id,
    productName: draft.name,
  });
  expect(catalog.list).toHaveBeenCalledWith(
    { q: "CAMISETA-DEMO", status: "BORRADOR", page: 1, pageSize: 100 },
    undefined,
    signal,
  );
  expect(catalog.getPreparation).toHaveBeenCalledWith(draft.id, undefined, signal);
});

it("excluye los productos con variantes y los productos activos del resultado", async () => {
  const catalog = {
    list: vi.fn<CatalogRepository["list"]>().mockResolvedValue({
      items: [{ ...draft, hasVariants: true }, { ...draft, status: "ACTIVO" }],
      total: 2,
      page: 1,
      pageSize: 100,
    }),
    getPreparation: vi.fn<CatalogRepository["getPreparation"]>(),
  };

  await expect(
    findDraftInventoryPreparation(catalog, "CAMISETA-DEMO", new AbortController().signal),
  ).resolves.toBeNull();
  expect(catalog.getPreparation).not.toHaveBeenCalled();
});
