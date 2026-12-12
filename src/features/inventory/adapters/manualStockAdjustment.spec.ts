import { describe, expect, it, vi } from "vitest";
import { createHttpInventoryRepository } from "./apiInventoryAdapter";
import { InventoryError } from "../services/inventoryErrors";

const OP_ID = "a2c80b21-6ff7-4b42-ae65-284bb1294e91";
const PRODUCT_ID = "11111111-1111-4111-8111-111111111111";
const MOVEMENT_ID = "22222222-2222-4222-8222-222222222222";
const LOCATION_ID = "33333333-3333-4333-8333-333333333333";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("apiInventoryAdapter — adjustManualStock (HOTFIX H6)", () => {
  const input = {
    operation_id: OP_ID,
    product_id: PRODUCT_ID,
    sku: "ADI-ARS-LOCAL-ROJ-M",
    expected_stock_version: 4,
    target_on_hand: 35,
    source_ref: "Reposición de mercadería",
  };

  it("sends POST /api/v1/inventario/administracion/ajustes-stock with Idempotency-Key and validates 200 payload", async () => {
    const request = vi.fn(async () =>
      jsonResponse(200, {
        operation_id: OP_ID,
        movement_id: MOVEMENT_ID,
        sku: "ADI-ARS-LOCAL-ROJ-M",
        location_id: LOCATION_ID,
        source_ref: "Reposición de mercadería",
        on_hand: 35,
        reserved: 3,
        blocked: 2,
        available: 30,
        stock_version: 5,
      }),
    );

    const repo = createHttpInventoryRepository({
      transport: { request },
      currentUserScope: () => "user-1",
    });

    const result = await repo.adjustManualStock!(input);

    expect(request).toHaveBeenCalledWith(
      "/api/v1/inventario/administracion/ajustes-stock",
      expect.objectContaining({
        method: "POST",
        headers: {
          "Idempotency-Key": OP_ID,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(input),
      }),
    );
    expect(result).toEqual({
      operation_id: OP_ID,
      movement_id: MOVEMENT_ID,
      sku: "ADI-ARS-LOCAL-ROJ-M",
      location_id: LOCATION_ID,
      source_ref: "Reposición de mercadería",
      on_hand: 35,
      reserved: 3,
      blocked: 2,
      available: 30,
      stock_version: 5,
    });
  });

  it("maps 403, 404, 409 (VERSION_STALE / IDEMPOTENCY_CONFLICT), 422 business codes, and 503 uncertain errors", async () => {
    const cases: Array<[number, string, string]> = [
      [403, "SCOPE_INSUFICIENTE", "SIN_PERMISO"],
      [404, "SKU_NO_ENCONTRADO", "SKU_NO_ENCONTRADO"],
      [409, "VERSION_STALE", "VERSION_STALE"],
      [409, "IDEMPOTENCY_CONFLICT", "IDEMPOTENCY_CONFLICT"],
      [422, "TARGET_BELOW_COMMITTED_UNITS", "TARGET_BELOW_COMMITTED_UNITS"],
      [422, "UBICACION_NO_ENCONTRADA", "UBICACION_NO_ENCONTRADA"],
      [422, "SKU_NO_ELEGIBLE_AJUSTE", "SKU_NO_ELEGIBLE_AJUSTE"],
      [422, "AJUSTE_SIN_CAMBIOS", "AJUSTE_SIN_CAMBIOS"],
      [503, "SERVICIO_NO_DISPONIBLE", "RESULTADO_INCIERTO"],
    ];

    for (const [status, problemCode, expectedCode] of cases) {
      const repo = createHttpInventoryRepository({
        transport: {
          request: async () =>
            jsonResponse(status, { status, code: problemCode, title: "Error" }),
        },
      });
      await expect(repo.adjustManualStock!(input)).rejects.toSatisfy(
        (error: unknown) =>
          error instanceof InventoryError && error.code === expectedCode,
      );
    }
  });

  it("treats inconsistent 200 DTO as RESULTADO_INCIERTO", async () => {
    const repo = createHttpInventoryRepository({
      transport: {
        request: async () =>
          jsonResponse(200, {
            operation_id: OP_ID,
            movement_id: "not-a-uuid",
            sku: input.sku,
            location_id: LOCATION_ID,
            source_ref: input.source_ref,
            on_hand: 35,
            reserved: 3,
            blocked: 2,
            available: 30,
            stock_version: 5,
          }),
      },
    });

    await expect(repo.adjustManualStock!(input)).rejects.toMatchObject({
      code: "RESULTADO_INCIERTO",
    });
  });

  it("enriches StockItem with locationCode and productId from physical stock and Catalog resolver", async () => {
    const repo = createHttpInventoryRepository({
      transport: {
        request: async () =>
          jsonResponse(200, {
            items: [
              {
                sku: "ADI-ARS-LOCAL-ROJ-M",
                ubicacion: {
                  locationId: LOCATION_ID,
                  codigo: "ALM-LURIN",
                  nombre: "Almacén Lurín",
                  tipo: "ALMACEN",
                  activa: true,
                },
                skuActivo: true,
                onHand: 15,
                reserved: 3,
                blocked: 2,
                available: 10,
                umbralEfectivo: 5,
                estado: "DISPONIBLE",
                stockVersion: 4,
                actualizadoEn: "2026-12-12T10:00:00Z",
              },
            ],
            meta: { pagina: 1, tamanio: 20, total: 1, totalPaginas: 1 },
          }),
      },
      resolveCatalogSkus: async () => [
        {
          sku: "ADI-ARS-LOCAL-ROJ-M",
          productId: PRODUCT_ID,
          productName: "Adidas Arsenal Camiseta Local — M",
          categoryId: "cat-1",
          categoryName: "Camisetas",
          brandId: "brand-1",
          brandName: "Adidas",
        },
      ],
    });

    const page = await repo.getStockPage!({}, 1, 20);
    expect(page.items[0]).toMatchObject({
      sku: "ADI-ARS-LOCAL-ROJ-M",
      productId: PRODUCT_ID,
      locationCode: "ALM-LURIN",
      stockVersion: 4,
    });
  });
});
