import type { CatalogServices } from "../../catalog/services/catalogServices";
import type { ComboSkuResolution, ProductView } from "../../catalog/services/catalogRepository";
import type { InventoryCatalogSku } from "./apiInventoryAdapter";

async function loadMissing<T>(
  ids: Iterable<string>,
  resolved: Map<string, T>,
  read: (id: string) => Promise<T>,
) {
  const missing = [...new Set(ids)].filter(id => !resolved.has(id));
  for (let offset = 0; offset < missing.length; offset += 4) {
    await Promise.all(missing.slice(offset, offset + 4).map(async id => {
      resolved.set(id, await read(id));
    }));
  }
}

export function createInventoryCatalogResolver(services: CatalogServices, owner: () => string | null) {
  const newCache = (identity: string) => ({
    identity,
    expiresAt: Date.now() + 30_000,
    products: new Map<string, ProductView | null>(),
    categoryNames: new Map<string, string | null>(),
    brandNames: new Map<string, string | null>(),
  });
  let cache: ReturnType<typeof newCache> | undefined;
  return async (skus: readonly string[], signal?: AbortSignal): Promise<InventoryCatalogSku[]> => {
    signal?.throwIfAborted();
    if (!skus.length) return [];
    const identity = owner();
    if (!identity) throw new Error("Inicia sesión para consultar Catálogo.");
    const { catalog, taxonomy } = services;
    const { resolveComboSkus, getIdentity } = catalog;
    if (!resolveComboSkus || !getIdentity) {
      throw new Error("La resolución administrativa de SKU no está configurada.");
    }
    if (!cache || cache.identity !== identity || cache.expiresAt <= Date.now()) {
      cache = newCache(identity);
    }
    const { products, categoryNames, brandNames } = cache;
    const bounded = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(20_000)]);
    const requested = [...new Set(skus)];
    const resolved: ComboSkuResolution[] = [];
    const assertOwner = () => {
      bounded.throwIfAborted();
      if (owner() !== identity) throw new Error("La sesión cambió durante la consulta de Catálogo.");
    };
    for (let offset = 0; offset < requested.length; offset += 100) {
      assertOwner();
      const batch = requested.slice(offset, offset + 100);
      const rows = await resolveComboSkus(batch, bounded);
      if (rows.length !== batch.length || rows.some((row, index) => row.sku !== batch[index])) {
        throw new Error("Catálogo devolvió identidades SKU incompletas o reordenadas.");
      }
      resolved.push(...rows);
    }
    const ids = resolved.flatMap(row => row.productId ? [row.productId] : []);
    await loadMissing(ids, products, async id => {
      assertOwner();
      const product = await getIdentity(id, bounded);
      assertOwner();
      return product;
    });
    const selected = ids.flatMap(id => {
      const product = products.get(id);
      return product ? [product] : [];
    });
    const name = async (read: Promise<string | null> | undefined) => {
      const result = await read?.catch(() => null);
      assertOwner();
      return result ?? null;
    };
    await loadMissing(selected.map(product => product.categoryId), categoryNames,
      id => name(taxonomy.getCategoryName?.(id, bounded)));
    await loadMissing(selected.map(product => product.brandId), brandNames,
      id => name(taxonomy.getBrandName?.(id, bounded)));
    assertOwner();
    return resolved.flatMap(row => {
      const product = row.productId ? products.get(row.productId) : null;
      if (!product) return [];
      return [{
        sku: row.sku, productId: product.id, productName: row.nombre ?? product.name,
        categoryId: product.categoryId, categoryName: categoryNames.get(product.categoryId) ?? "Categoría no disponible",
        brandId: product.brandId, brandName: brandNames.get(product.brandId) ?? "Marca no disponible",
      }];
    });
  };
}
