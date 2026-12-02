
import type { CatalogRepository, ProductView } from "../../catalog/services/catalogRepository";
import { listVariantsByProduct } from "../../inventory/adapters/catalogSkuSnapshot";
import type { PricingCatalogSelection, PricingProductOption, PriceTarget } from "../services/pricingRepository";

function productOption(product: ProductView): PricingProductOption {
  if (!product.id || !(product.commerciallyActive || product.status === "ACTIVO")) {
    throw new Error("Catálogo devolvió una identidad de producto no disponible.");
  }
  return {
    target: {
      id: product.id,
      label: product.name,
      productId: product.id,
      kind: "product",
      hasVariants: product.hasVariants,
      ...(product.skuBase ? { referenceSku: product.skuBase } : {}),
    },
    hasVariants: product.hasVariants,
  };
}

function variantTarget(productId: string, label: string, sku: string): Extract<PriceTarget, { kind: "variant" }> {
  return { id: "sku:" + sku, label, productId, productTargetId: productId, kind: "variant", sku };
}

export function createPricingCatalogSelection(
  commercial: CatalogRepository,
  administrative: CatalogRepository,
): PricingCatalogSelection {
  return {
    async products(page, signal) {
      const result = await commercial.list({ page, pageSize: 100, status: "all" }, undefined, signal);
      return {
        items: result.items.map(productOption),
        hasNext: page * result.pageSize < result.total,
      };
    },
    async variants(product, signal) {
      const variants = (await listVariantsByProduct(commercial, [{ id: product.productId }], 100, signal))
        .get(product.productId) ?? [];
      const active = variants.filter(row => row.status === "ACTIVA");
      if (new Set(active.map(row => row.sku)).size !== active.length) {
        throw new Error("Catálogo devolvió SKU de variante duplicados.");
      }
      return active.map(row => variantTarget(product.productId, row.sku, row.sku));
    },
    async resolve(targetId, signal) {
      if (targetId.startsWith("sku:")) {
        const sku = targetId.slice(4);
        if (!sku) return null;
        if (!administrative.resolveComboSkus) throw new Error("Catálogo no ofrece la resolución de SKU.");
        const [result] = await administrative.resolveComboSkus([sku], signal);
        if (!result?.productId || !result.productoPadre || result.productoPadre.estado !== "ACTIVO" ||
            result.variante?.estado !== "ACTIVA" || result.resultado === "NO_ENCONTRADO") return null;
        return { ...variantTarget(result.productId, result.nombre ?? sku, sku), productName: result.productoPadre.nombre };
      }
      if (!commercial.getIdentity) throw new Error("Catálogo no ofrece la lectura de identidad.");
      const product = await commercial.getIdentity(targetId, signal);
      return product ? productOption(product).target : null;
    },
  };
}
