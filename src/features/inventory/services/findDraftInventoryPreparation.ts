import type { CatalogRepository, PreparationStatus } from "../../catalog/services/catalogRepository";

export async function findDraftInventoryPreparation(
  catalog: Pick<CatalogRepository, "list" | "getPreparation">,
  sku: string,
  signal: AbortSignal,
): Promise<{ inventoryStatus: PreparationStatus; productId: string; productName: string } | null> {
  const pageSize = 100;
  for (let page = 1; ; page += 1) {
    signal.throwIfAborted();
    const result = await catalog.list({ q: sku, status: "BORRADOR", page, pageSize }, undefined, signal);
    signal.throwIfAborted();
    const product = result.items.find(item =>
      item.skuBase === sku && item.status === "BORRADOR" && !item.hasVariants,
    );
    if (product) {
      const preparation = await catalog.getPreparation(product.id, undefined, signal);
      signal.throwIfAborted();
      if (preparation.productId !== product.id || preparation.hasVariants || !preparation.inventario) {
        throw new Error("Catálogo devolvió una preparación que no coincide con el producto.");
      }
      return {
        inventoryStatus: preparation.inventario.status,
        productId: product.id,
        productName: product.name,
      };
    }
    if (page * pageSize >= result.total) return null;
  }
}
