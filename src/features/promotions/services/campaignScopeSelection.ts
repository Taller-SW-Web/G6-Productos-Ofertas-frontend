import type { CampaignDraft } from "./campaignRepository";
import type { CatalogProductChoice } from "./catalogRepository";

export function activeProductIdsOf(
  products: readonly CatalogProductChoice[],
): string[] {
  return [
    ...new Set(
      products.filter((item) => item.active).map((item) => item.id),
    ),
  ];
}

export function areAllActiveProductsSelected(
  productIds: readonly string[],
  products: readonly CatalogProductChoice[],
): boolean {
  const activeIds = activeProductIdsOf(products);
  if (!activeIds.length) return false;
  const selected = new Set(productIds);
  return activeIds.every((id) => selected.has(id));
}

export function applyAllActiveProducts(
  current: Pick<CampaignDraft, "productIds" | "skus">,
  products: readonly CatalogProductChoice[],
): Pick<CampaignDraft, "productIds" | "skus"> {
  const activeIds = activeProductIdsOf(products);
  const retainedInactiveProducts = current.productIds.filter(
    (id) => !products.find((item) => item.id === id)?.active,
  );
  const retainedInactiveSkus = current.skus.filter(
    (sku) =>
      !products.some(
        (item) =>
          item.active &&
          item.skus.some((choice) => choice.sku === sku && choice.active),
      ),
  );
  return {
    productIds: [...new Set([...retainedInactiveProducts, ...activeIds])],
    skus: retainedInactiveSkus,
  };
}
