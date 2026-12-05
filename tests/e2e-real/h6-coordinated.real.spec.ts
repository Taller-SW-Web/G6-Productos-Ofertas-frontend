import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import {
  assertRealStackPreflight,
  issueTokenFromTrustedG7,
  verifyGatewayAndServicesReady,
} from "./realStackPreflight.ts";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("Integración cruzada H6 coordinada (Frontend #120 + Backend #362 + Docs #171)", () => {
  test("cubre subida gestionada, rechazo URL externa, Bulk ALTA con imagen gestionada, Pricing histórico y Combos G6-01/G6-02", async ({
    request,
  }) => {
    const env = assertRealStackPreflight();
    await verifyGatewayAndServicesReady(env.gatewayUrl);

    const token = await issueTokenFromTrustedG7(
      env.g7ApiBase,
      "gestor@example.test",
    );
    const jsonHeaders = () => ({
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Content-Type": "application/json",
    });

    // 1. Maestros en Taxonomy-svc (categoría, marca, tipo de producto)
    const slug = `cat-h6-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers: jsonHeaders(),
      data: {
        nombre: `Cat H6 ${slug}`,
        slugConfirmado: slug,
        categoriaPadreId: null,
      },
    });
    expect([200, 201]).toContain(catRes.status());
    const { categoriaId } = (await catRes.json()) as { categoriaId: string };

    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Correlation-Id": randomUUID(),
      },
      multipart: {
        nombre: `Marca H6 ${randomUUID().slice(0, 6)}`,
        logo: {
          name: "logo.png",
          mimeType: "image/png",
          buffer: readFileSync(logoPath),
        },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const { marcaId } = (await brandRes.json()) as { marcaId: string };

    const typeRes = await request.post(
      `${env.gatewayUrl}/api/v1/tipos-producto`,
      {
        headers: jsonHeaders(),
        data: { nombre: `Tipo H6 ${randomUUID().slice(0, 6)}` },
      },
    );
    expect([200, 201]).toContain(typeRes.status());
    const { tipoProductoId } = (await typeRes.json()) as {
      tipoProductoId: string;
    };

    // 2. P0: Subida gestionada + rechazo explícito de URL externa arbitraria
    const externalProdRes = await request.post(
      `${env.gatewayUrl}/api/v1/productos`,
      {
        headers: jsonHeaders(),
        data: {
          nombre: `Prod Externo ${randomUUID().slice(0, 6)}`,
          descripcion: "Debe rechazar URL externa sin recibo",
          categoriaId,
          marcaId,
          tipoProductoId,
          skuBase: `EXT-${randomUUID().slice(0, 6).toUpperCase()}`,
          tieneVariantes: false,
          precioBaseInicial: 29.9,
          imagenes: [{ url: "https://external.invalid/evil.png", principal: true }],
        },
      },
    );
    expect(externalProdRes.status()).toBe(422);

    const uploadRes1 = await request.post(
      `${env.gatewayUrl}/api/v1/productos/imagenes`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
          "Idempotency-Key": `h6-real-img-${randomUUID()}`,
        },
        multipart: {
          file: {
            name: "managed.png",
            mimeType: "image/png",
            buffer: PNG_1X1,
          },
        },
      },
    );
    expect(uploadRes1.status()).toBe(201);
    const img1 = (await uploadRes1.json()) as {
      imageId: string;
      url: string;
      verified: boolean;
    };
    expect(img1.imageId).toBeTruthy();
    expect(img1.verified).toBe(true);

    const managedSku = `MGD-${randomUUID().slice(0, 6).toUpperCase()}`;
    const createProdRes = await request.post(
      `${env.gatewayUrl}/api/v1/productos`,
      {
        headers: jsonHeaders(),
        data: {
          nombre: `Producto Gestionado ${managedSku}`,
          descripcion: "Alta real con imagen administrada H6",
          categoriaId,
          marcaId,
          tipoProductoId,
          skuBase: managedSku,
          tieneVariantes: false,
          precioBaseInicial: 49.9,
          imagenes: [{ imageId: img1.imageId, principal: true }],
          perfilFisico: {
            pesoKg: 1,
            dimensionesCm: { largo: 10, ancho: 10, alto: 10 },
          },
        },
      },
    );
    expect(createProdRes.status()).toBe(201);
    const createdProd = (await createProdRes.json()) as {
      product_id: string;
      images_metadata?: Array<{ image_id?: string; verified?: boolean }>;
    };
    expect(createdProd.images_metadata?.[0]?.verified).toBe(true);
    expect(createdProd.images_metadata?.[0]?.image_id).toBe(img1.imageId);

    // 3. P0-2: Carga masiva Bulk v2 con imagen gestionada PENDIENTE del mismo actor
    const uploadRes2 = await request.post(
      `${env.gatewayUrl}/api/v1/productos/imagenes`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
          "Idempotency-Key": `h6-real-bulk-${randomUUID()}`,
        },
        multipart: {
          file: {
            name: "bulk-managed.png",
            mimeType: "image/png",
            buffer: PNG_1X1,
          },
        },
      },
    );
    expect(uploadRes2.status()).toBe(201);
    const img2 = (await uploadRes2.json()) as { url: string };

    const tmplRes = await request.get(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/plantilla?formato=CSV&tipo=vacia`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(tmplRes.status()).toBe(200);
    const headerLine = (await tmplRes.text()).trim();
    const bulkSku = `BLK-${randomUUID().slice(0, 6).toUpperCase()}`;
    const csvPayload = [
      headerLine,
      `ALTA,,,${bulkSku},,Producto Bulk Gestionado,Alta masiva H6 con imagen,${categoriaId},${marcaId},${tipoProductoId},false,55.00,[],,${img2.url},0`,
    ].join("\r\n");

    const bulkImportRes = await request.post(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
        },
        multipart: {
          template_version: "2",
          file: {
            name: "bulk-h6.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(csvPayload, "utf8"),
          },
        },
      },
    );
    expect([200, 202]).toContain(bulkImportRes.status());
    const batch = (await bulkImportRes.json()) as { batch_id: string };
    expect(batch.batch_id).toBeTruthy();

    // 4. G6-08: Consulta de precio actual e histórico
    const priceRes = await request.get(
      `${env.gatewayUrl}/api/v1/precios/administracion/productos/${createdProd.product_id}`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect([200, 404]).toContain(priceRes.status());

    // 5. G6-01: Consulta de combos administrativos y disponibilidad
    const combosRes = await request.get(
      `${env.gatewayUrl}/api/v1/combos/administracion?pagina=1&tamanio=10`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(combosRes.status()).toBe(200);
    const combosBody = (await combosRes.json()) as { items?: Array<{ comboId: string }> };
    if (combosBody.items && combosBody.items.length > 0) {
      const availRes = await request.get(
        `${env.gatewayUrl}/api/v1/combos/${combosBody.items[0]!.comboId}/disponibilidad`,
        { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
      );
      expect(availRes.status()).toBe(200);
    }
  });
});
