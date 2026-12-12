import { describe, expect, it } from "vitest";
import {
  activeProductIdsOf,
  applyAllActiveProducts,
  areAllActiveProductsSelected,
} from "./campaignScopeSelection";
import { campaignWriteTimeoutMs } from "../adapters/httpPromotionServices";
import type { CampaignDraft } from "./campaignRepository";
import type { CatalogProductChoice } from "./catalogRepository";

const catalog: CatalogProductChoice[] = [
  {
    id: "prod-1",
    name: "Camiseta Running",
    categoryId: "cat-1",
    active: true,
    skus: [{ sku: "SKU-1", label: "S", active: true }],
  },
  {
    id: "prod-2",
    name: "Casaca Trail",
    categoryId: "cat-1",
    active: true,
    skus: [{ sku: "SKU-2", label: "M", active: true }],
  },
  {
    id: "prod-inactive",
    name: "Zapatilla Descontinuada",
    categoryId: "cat-2",
    active: false,
    skus: [{ sku: "SKU-OLD", label: "42", active: false }],
  },
];

describe("campaignScopeSelection", () => {
  it("selects all active products, clears redundant active SKUs, and excludes inactive products", () => {
    expect(activeProductIdsOf(catalog)).toEqual(["prod-1", "prod-2"]);
    expect(areAllActiveProductsSelected(["prod-1"], catalog)).toBe(false);

    const next = applyAllActiveProducts(
      { productIds: ["prod-1"], skus: ["SKU-2"] },
      catalog,
    );
    expect(next).toEqual({
      productIds: ["prod-1", "prod-2"],
      skus: [],
    });
    expect(areAllActiveProductsSelected(next.productIds, catalog)).toBe(true);
  });

  it("preserves historical inactive references when applying all active products during edit", () => {
    const next = applyAllActiveProducts(
      { productIds: ["prod-inactive"], skus: ["SKU-OLD", "SKU-1"] },
      catalog,
    );
    expect(next).toEqual({
      productIds: ["prod-inactive", "prod-1", "prod-2"],
      skus: ["SKU-OLD"],
    });
  });

  it("returns false for empty or inactive-only catalog", () => {
    expect(areAllActiveProductsSelected([], [])).toBe(false);
    expect(areAllActiveProductsSelected(["prod-inactive"], [catalog[2]!])).toBe(
      false,
    );
  });
});

describe("campaignWriteTimeoutMs", () => {
  const baseDraft: CampaignDraft = {
    name: "10 % en todo el catálogo",
    mode: "coupon",
    status: "active",
    discountType: "percentage",
    benefit: "10",
    priority: "1",
    validFrom: "2026-12-12T10:00",
    validUntil: "2027-01-01T00:00",
    channels: ["marketplace"],
    productIds: ["prod-1"],
    skus: [],
    combination: { pricing: true, automatic: true, coupon: true },
  };

  it("keeps 7500 ms for small promotions and scales up to 35000 ms for full-catalog writes", () => {
    expect(campaignWriteTimeoutMs(baseDraft)).toBe(7500);
    const sixty = Array.from({ length: 60 }, (_, i) => `prod-${i + 1}`);
    expect(campaignWriteTimeoutMs({ ...baseDraft, productIds: sixty })).toBe(
      12000,
    );
    expect(
      campaignWriteTimeoutMs({
        ...baseDraft,
        productIds: Array.from({ length: 300 }, (_, i) => `prod-${i + 1}`),
      }),
    ).toBe(35000);
  });
});
