import { parseCsvSafely, BULK_TEMPLATE_V2_HEADERS } from "../../src/features/bulk/utils/localFileCheck";
import { randomUUID } from "node:crypto";
import { readFileSync, unlinkSync } from "node:fs";
import { resolve, sep } from "node:path";
import { expect, test } from "@playwright/test";
import {
  assertRealStackPreflight,
  issueTokenFromTrustedG7,
  loginViaReactUi,
  reloadVerifySameSession,
  verifyGatewayAndServicesReady,
} from "./realStackPreflight.ts";

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function uploadManagedImage(
  request: import("@playwright/test").APIRequestContext,
  gatewayUrl: string,
  token: string,
  prefix: string,
) {
  const res = await request.post(`${gatewayUrl}/api/v1/productos/imagenes`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Idempotency-Key": `${prefix}-${randomUUID()}`,
    },
    multipart: {
      archivo: {
        name: `${prefix}.png`,
        mimeType: "image/png",
        buffer: PNG_1X1,
      },
    },
  });
  expect(res.status()).toBe(201);
  const dto = (await res.json()) as {
    imageId: string;
    objectPath: string;
    url: string;
    verified: boolean;
  };
  expect(dto.imageId).toBeTruthy();
  expect(dto.url).toBeTruthy();
  expect(dto.verified).toBe(true);
  return dto;
}

test.describe("Integración cruzada H6 coordinada (Frontend #120 + Backend #362 + Docs #171)", () => {
  test("certifica Catálogo (subida gestionada, rechazo externo e histórico activo), Bulk (ALTA COMPLETED y persistencia), Pricing (vigencia histórica G6-08) y Combos (disponibilidad G6-01 y reactivación G6-02)", async ({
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

    // 1. Maestros reales en Taxonomy-svc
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

    // 2. Catálogo P0 / G6-18 / G6-04: rechazo URL externa arbitraria + alta con imageId gestionado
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
          imagenes: [
            { url: "https://external.invalid/evil.png", principal: true },
          ],
        },
      },
    );
    expect(externalProdRes.status()).toBe(422);
    const externalErr = (await externalProdRes.json()) as { code?: string };
    expect(externalErr.code).toBe("IMAGEN_INVALIDA");

    const img1 = await uploadManagedImage(
      request,
      env.gatewayUrl,
      token,
      "h6-cat",
    );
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

    // 3. Regresión histórica ACTIVO con migración 0006 aplicada:
    // editar producto ACTIVO histórico conservando su imagen sin recibo + idempotencia activar
    const histId = randomUUID();
    const histSku = `HIST-${randomUUID().slice(0, 6).toUpperCase()}`;
    const seedHistRes = await request.post(
      `${env.g5SeedOrigin}/__test/catalog-active-product`,
      {
        data: {
          productId: histId,
          skuBase: histSku,
          categoriaId,
          marcaId,
          tipoProductoId,
        },
      },
    );
    expect(seedHistRes.status()).toBe(201);

    const histDetailBefore = await request.get(
      `${env.gatewayUrl}/api/v1/productos/administracion/${histId}`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(histDetailBefore.status()).toBe(200);
    const histBeforeDto = (await histDetailBefore.json()) as {
      catalog_version: number;
    };
    const histPublicBefore = await request.get(
      `${env.gatewayUrl}/api/v1/productos/${histId}`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(histPublicBefore.status()).toBe(200);
    const histPublicDto = (await histPublicBefore.json()) as {
      images: string[];
    };
    expect(histPublicDto.images.length).toBeGreaterThan(0);

    const editHistRes = await request.patch(
      `${env.gatewayUrl}/api/v1/productos/${histId}`,
      {
        headers: jsonHeaders(),
        data: {
          catalogVersion: histBeforeDto.catalog_version,
          nombre: `Producto Histórico Editado ${histSku}`,
        },
      },
    );
    expect(editHistRes.status()).toBe(200);
    const editHistDto = (await editHistRes.json()) as {
      catalog_version: number;
      status: string;
      images: string[];
    };
    expect(editHistDto.status).toBe("ACTIVO");
    expect(editHistDto.images).toEqual(histPublicDto.images);

    const idemActivateRes = await request.post(
      `${env.gatewayUrl}/api/v1/productos/${histId}/activar`,
      {
        headers: jsonHeaders(),
        data: { catalogVersion: editHistDto.catalog_version },
      },
    );
    expect(idemActivateRes.status()).toBe(200);

    // 4. Bulk P0-2 / G6-06: plantilla ilustrativa rechaza UUIDs sintéticos en entorno real y funciona tras sustituir maestros reales de Taxonomía + imagen gestionada
    const exampleCsvRes = await request.get(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/plantilla?formato=CSV&tipo=ejemplo`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
        },
      },
    );
    expect(exampleCsvRes.status()).toBe(200);
    const exampleCsvText = await exampleCsvRes.text();
    expect(exampleCsvText).toContain("EJEMPLO-ILUSTRATIVO-001");
    expect(exampleCsvText).toContain("Plantilla ilustrativa");

    const exampleXlsxRes = await request.get(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/plantilla?formato=XLSX&tipo=ejemplo`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
        },
      },
    );
    expect(exampleXlsxRes.status()).toBe(200);

    const unmodifiedRes = await request.post(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
        },
        multipart: {
          template_version: "2",
          archivo: {
            name: "plantilla-ilustrativa-sin-editar.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(exampleCsvText, "utf8"),
          },
        },
      },
    );
    expect([200, 202]).toContain(unmodifiedRes.status());
    const { batch_id: unmodifiedBatchId } = (await unmodifiedRes.json()) as {
      batch_id: string;
    };
    let unmodifiedTerminal:
      | {
          status: string;
          completed_rows: number;
          failed_rows: number;
          rows?: Array<{ status: string }>;
        }
      | undefined;
    await expect
      .poll(
        async () => {
          const pollRes = await request.get(
            `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones/${encodeURIComponent(unmodifiedBatchId)}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                "X-Correlation-Id": randomUUID(),
              },
            },
          );
          expect(pollRes.status()).toBe(200);
          unmodifiedTerminal = (await pollRes.json()) as typeof unmodifiedTerminal;
          return unmodifiedTerminal?.status;
        },
        { timeout: 30_000, intervals: [500, 1000, 1500] },
      )
      .toMatch(/^(COMPLETED|FAILED|COMPLETED_WITH_ERRORS)$/);
    expect(unmodifiedTerminal?.completed_rows).toBe(0);
    expect(unmodifiedTerminal?.failed_rows).toBe(1);
    expect(unmodifiedTerminal?.rows?.[0]?.status).toBe("FAILED");

    const imgBulk = await uploadManagedImage(
      request,
      env.gatewayUrl,
      token,
      "h6-bulk",
    );
    const bulkSku = `BLK-${randomUUID().slice(0, 6).toUpperCase()}`;
    const csvPayload = exampleCsvText
      .replace("EJEMPLO-ILUSTRATIVO-001", bulkSku)
      .replace("00000000-0000-4000-8000-000000000001", categoriaId)
      .replace("00000000-0000-4000-8000-000000000002", marcaId)
      .replace("00000000-0000-4000-8000-000000000003", tipoProductoId)
      .replace(/,\[\],,,(\d+)\r?\n?$/, `,[],,${imgBulk.url},$1\r\n`);

    const bulkImportRes = await request.post(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
        },
        multipart: {
          template_version: "2",
          archivo: {
            name: "bulk-h6.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(csvPayload, "utf8"),
          },
        },
      },
    );
    expect([200, 202]).toContain(bulkImportRes.status());
    const { batch_id: batchId } = (await bulkImportRes.json()) as {
      batch_id: string;
    };
    expect(batchId).toBeTruthy();

    let terminalBatch:
      | {
          status: string;
          completed_rows: number;
          failed_rows: number;
          rows?: Array<{ status: string; product_id?: string }>;
        }
      | undefined;
    await expect
      .poll(
        async () => {
          const pollRes = await request.get(
            `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones/${encodeURIComponent(batchId)}`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                "X-Correlation-Id": randomUUID(),
              },
            },
          );
          expect(pollRes.status()).toBe(200);
          terminalBatch = (await pollRes.json()) as typeof terminalBatch;
          return terminalBatch?.status;
        },
        { timeout: 30_000, intervals: [500, 1000, 1500] },
      )
      .toBe("COMPLETED");

    expect(terminalBatch?.completed_rows).toBe(1);
    expect(terminalBatch?.failed_rows).toBe(0);
    expect(terminalBatch?.rows?.[0]?.status).toBe("COMPLETED");

    const bulkProdSearch = await request.get(
      `${env.gatewayUrl}/api/v1/productos/administracion?q=${encodeURIComponent(bulkSku)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
        },
      },
    );
    expect(bulkProdSearch.status()).toBe(200);
    const bulkSearchDto = (await bulkProdSearch.json()) as {
      items: Array<{
        productId: string;
        skuBase: string;
      }>;
    };
    const persistedBulkProd = bulkSearchDto.items.find(
      (p) => p.skuBase === bulkSku,
    );
    expect(persistedBulkProd).toBeDefined();

    const bulkProdDetailRes = await request.get(
      `${env.gatewayUrl}/api/v1/productos/administracion/${encodeURIComponent(persistedBulkProd!.productId)}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
        },
      },
    );
    expect(bulkProdDetailRes.status()).toBe(200);
    const bulkProdDetail = (await bulkProdDetailRes.json()) as {
      imagenes?: Array<{
        url: string;
        imageId: string | null;
        verified: boolean;
      }>;
    };
    expect(bulkProdDetail.imagenes?.[0]?.verified).toBe(true);
    expect(bulkProdDetail.imagenes?.[0]?.imageId).toBe(imgBulk.imageId);

    // 5. Pricing G6-08: precio inicial -> actualización -> consulta histórica antes y después
    const prcProdId = randomUUID();
    const prcSku = `PRC-H6-${randomUUID().slice(0, 6).toUpperCase()}`;
    const seedPrcProd = await request.post(
      `${env.g5SeedOrigin}/__test/catalog-active-product`,
      {
        data: {
          productId: prcProdId,
          skuBase: prcSku,
          categoriaId,
          marcaId,
          tipoProductoId,
        },
      },
    );
    expect(seedPrcProd.status()).toBe(201);

    const patch1Res = await request.patch(
      `${env.gatewayUrl}/api/v1/precios/productos/${encodeURIComponent(prcProdId)}`,
      {
        headers: { ...jsonHeaders(), "Idempotency-Key": randomUUID() },
        data: {
          accionPrecioOferta: "CONSERVAR",
          priceVersion: 0,
          precioRegular: 80,
          moneda: "PEN",
          motivoCambio: "SEED_H6_PRICING",
        },
      },
    );
    expect(patch1Res.status()).toBe(200);
    const p1 = (await patch1Res.json()) as {
      price_version: number;
      precio_regular: number;
      channel_id: string | null;
    };
    expect(p1.precio_regular).toBe(80);

    await new Promise((r) => setTimeout(r, 1100));
    const beforeUpdateIso = new Date().toISOString();
    await new Promise((r) => setTimeout(r, 200));

    const patch2Res = await request.patch(
      `${env.gatewayUrl}/api/v1/precios/productos/${encodeURIComponent(prcProdId)}`,
      {
        headers: { ...jsonHeaders(), "Idempotency-Key": randomUUID() },
        data: {
          accionPrecioOferta: "CONSERVAR",
          priceVersion: p1.price_version,
          precioRegular: 115.5,
          moneda: "PEN",
          motivoCambio: "UPDATE_H6_HISTORICAL",
        },
      },
    );
    expect(patch2Res.status()).toBe(200);
    const p2 = (await patch2Res.json()) as {
      price_version: number;
      precio_regular: number;
      channel_id: string | null;
    };
    expect(p2.precio_regular).toBe(115.5);
    expect(p2.price_version).toBeGreaterThan(p1.price_version);

    await new Promise((r) => setTimeout(r, 200));
    const afterUpdateIso = new Date().toISOString();

    const histBeforeRes = await request.get(
      `${env.gatewayUrl}/api/v1/precios/skus/${encodeURIComponent(prcSku)}?at=${encodeURIComponent(beforeUpdateIso)}`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(histBeforeRes.status()).toBe(200);
    const priceHistBeforeDto = (await histBeforeRes.json()) as {
      sku: string;
      precio_regular: number;
      channel_id: string | null;
      price_version: number;
    };
    expect(priceHistBeforeDto.sku).toBe(prcSku);
    expect(priceHistBeforeDto.precio_regular).toBe(80);
    expect(priceHistBeforeDto.channel_id).toBeNull();
    expect(priceHistBeforeDto.price_version).toBe(p1.price_version);

    const histAfterRes = await request.get(
      `${env.gatewayUrl}/api/v1/precios/skus/${encodeURIComponent(prcSku)}?at=${encodeURIComponent(afterUpdateIso)}`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(histAfterRes.status()).toBe(200);
    const histAfterDto = (await histAfterRes.json()) as {
      sku: string;
      precio_regular: number;
      channel_id: string | null;
      price_version: number;
    };
    expect(histAfterDto.sku).toBe(prcSku);
    expect(histAfterDto.precio_regular).toBe(115.5);
    expect(histAfterDto.channel_id).toBeNull();
    expect(histAfterDto.price_version).toBe(p2.price_version);

    // 6. Combos G6-01 (disponibilidad) y G6-02 (reactivación) sin saltos condicionales
    const skuC2 = `CMB2-${randomUUID().slice(0, 6).toUpperCase()}`;
    const prodC2 = randomUUID();
    const seedC2 = await request.post(
      `${env.g5SeedOrigin}/__test/catalog-active-product`,
      {
        data: {
          productId: prodC2,
          skuBase: skuC2,
          categoriaId,
          marcaId,
          tipoProductoId,
        },
      },
    );
    expect(seedC2.status()).toBe(201);
    const priceC2 = await request.patch(
      `${env.gatewayUrl}/api/v1/precios/productos/${encodeURIComponent(prodC2)}`,
      {
        headers: { ...jsonHeaders(), "Idempotency-Key": randomUUID() },
        data: {
          accionPrecioOferta: "CONSERVAR",
          priceVersion: 0,
          precioRegular: 100,
          moneda: "PEN",
          motivoCambio: "COMBO_COMP_2",
        },
      },
    );
    expect(priceC2.status()).toBe(200);

    const createComboRes = await request.post(
      `${env.gatewayUrl}/api/v1/combos/administracion`,
      {
        headers: { ...jsonHeaders(), "Idempotency-Key": randomUUID() },
        data: {
          nombre: `Combo H6 ${randomUUID().slice(0, 6)}`,
          precioCombo: 180,
          moneda: "PEN",
          componentes: [
            { sku: prcSku, cantidad: 1 },
            { sku: skuC2, cantidad: 1 },
          ],
        },
      },
    );
    expect([200, 201]).toContain(createComboRes.status());
    const createdCombo = (await createComboRes.json()) as {
      combo_id: string;
      status: string;
      version?: number;
    };
    expect(createdCombo.combo_id).toBeTruthy();

    const avail1Res = await request.get(
      `${env.gatewayUrl}/api/v1/combos/${encodeURIComponent(createdCombo.combo_id)}/disponibilidad`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(avail1Res.status()).toBe(200);
    expect(await avail1Res.json()).toMatchObject({
      comboId: createdCombo.combo_id,
      verificable: false,
      estadoActualizacion: "INCOMPLETA",
    });

    const deactComboRes = await request.post(
      `${env.gatewayUrl}/api/v1/combos/${encodeURIComponent(createdCombo.combo_id)}/desactivar`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(deactComboRes.status()).toBe(200);
    const deactComboDto = (await deactComboRes.json()) as {
      status: string;
      version?: number;
    };
    expect(deactComboDto.status).toBe("INACTIVO");

    const reactComboRes = await request.post(
      `${env.gatewayUrl}/api/v1/combos/${encodeURIComponent(createdCombo.combo_id)}/reactivar`,
      {
        headers: jsonHeaders(),
        data:
          deactComboDto.version !== undefined
            ? { version: deactComboDto.version }
            : {},
      },
    );
    expect(reactComboRes.status()).toBe(200);
    expect(await reactComboRes.json()).toMatchObject({
      combo_id: createdCombo.combo_id,
      status: "ACTIVO",
    });

    const avail2Res = await request.get(
      `${env.gatewayUrl}/api/v1/combos/${encodeURIComponent(createdCombo.combo_id)}/disponibilidad`,
      { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() } },
    );
    expect(avail2Res.status()).toBe(200);
    expect(await avail2Res.json()).toMatchObject({
      comboId: createdCombo.combo_id,
    });
  });

  test("P2 integrado UI + API real: primera subida con respuesta perdida, reintento manual con nueva clave, asociación y verificación en PostgreSQL 17", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    // The isolated storage publishes a synthetic hostname. Serve the actual file
    // persisted by Catalog, instead of racing a failed external DNS request.
    await page.route("https://catalog-assets.isolated.test/**", async route => {
      expect(env.catalogImageDir).toBeTruthy();
      const root = resolve(env.catalogImageDir!);
      expect(root).toMatch(/g6-e2e-catalog-images-/);
      const target = resolve(root, decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, ""));
      expect(target.startsWith(root + sep)).toBe(true);
      await route.fulfill({ contentType: "image/png", body: readFileSync(target) });
    });
    const token = await issueTokenFromTrustedG7(
      env.g7ApiBase,
      "gestor@example.test",
    );

    await page.goto(`${env.viteOrigin}/productos/nuevo`);
    await loginViaReactUi(page, "gestor@example.test");
    await expect(page.getByText("Sesión de Gestor Comercial E2E")).toBeVisible({
      timeout: 20_000,
    });
    const fileInput = page.locator('[data-field="imageUrl"] input[type="file"]');
    await expect(fileInput).toBeAttached({ timeout: 20_000 });

    const sentKeys: string[] = [];
    let attempt = 0;

    await page.route("**/api/v1/productos/imagenes", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      attempt += 1;
      const key = route.request().headers()["idempotency-key"] ?? "";
      sentKeys.push(key);
      if (attempt === 1) {
        // Real Backend processes the upload, then client loses HTTP response (timeout).
        await route.fetch();
        await route.abort("timedout");
        return;
      }
      await route.continue();
    });

    const filePayload = {
      name: "retry-real.png",
      mimeType: "image/png",
      buffer: PNG_1X1,
    };

    // 1. Primer intento: respuesta perdida -> muestra alerta y NO reintenta automáticamente.
    await fileInput.setInputFiles(filePayload);
    await expect(page.getByRole("alert").first()).toBeVisible({ timeout: 15_000 });
    expect(attempt).toBe(1);

    // 2. Segundo intento manual del mismo archivo -> nueva Idempotency-Key -> 201 + Imagen verificada.
    const [secondUploadRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname.endsWith("/api/v1/productos/imagenes"),
      ),
      fileInput.setInputFiles(filePayload),
    ]);
    expect(secondUploadRes.status()).toBe(201);
    const secondReceipt = (await secondUploadRes.json()) as {
      imageId: string;
      url: string;
    };
    await expect.poll(() => page.locator('[data-field="imageUrl"] img').evaluate(image => {
      const preview = image as HTMLImageElement;
      return preview.complete && preview.naturalWidth > 0;
    })).toBe(true);
    await expect(
      page.getByText("Archivo validado · pendiente de guardar/asociar", { exact: true }),
    ).toBeVisible({
      timeout: 15_000,
    });
    expect(attempt).toBe(2);
    expect(sentKeys).toHaveLength(2);
    expect(sentKeys[0]).toBeTruthy();
    expect(sentKeys[1]).toBeTruthy();
    expect(sentKeys[1]).not.toBe(sentKeys[0]);

    // 3. Asociar la segunda imagen al producto real y confirmar persistencia de ambas filas en PG17.
    const jsonHeaders = () => ({
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Content-Type": "application/json",
    });
    const slug = `cat-p2-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers: jsonHeaders(),
      data: { nombre: `Cat P2 ${slug}`, slugConfirmado: slug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const { categoriaId } = (await catRes.json()) as { categoriaId: string };

    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() },
      multipart: {
        nombre: `Marca P2 ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const { marcaId } = (await brandRes.json()) as { marcaId: string };

    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers: jsonHeaders(),
      data: { nombre: `Tipo P2 ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const { tipoProductoId } = (await typeRes.json()) as { tipoProductoId: string };

    const prodRes = await request.post(`${env.gatewayUrl}/api/v1/productos`, {
      headers: jsonHeaders(),
      data: {
        nombre: `Prod Retry ${randomUUID().slice(0, 6)}`,
        descripcion: "Validación integrada reintento P2",
        categoriaId,
        marcaId,
        tipoProductoId,
        skuBase: `RTRY-${randomUUID().slice(0, 6).toUpperCase()}`,
        tieneVariantes: false,
        precioBaseInicial: 35.5,
        imagenes: [{ imageId: secondReceipt.imageId, principal: true }],
        perfilFisico: {
          pesoKg: 1,
          dimensionesCm: { largo: 10, ancho: 10, alto: 10 },
        },
      },
    });
    expect(prodRes.status()).toBe(201);
    const createdProd = (await prodRes.json()) as {
      product_id: string;
      images_metadata?: Array<{ image_id?: string; verified?: boolean }>;
    };
    expect(createdProd.images_metadata?.[0]?.image_id).toBe(secondReceipt.imageId);
    expect(createdProd.images_metadata?.[0]?.verified).toBe(true);

    const dbCheck = await request.post(`${env.g5SeedOrigin}/__test/pg-query`, {
      data: {
        sql: `SELECT idempotency_key, id::text AS id, status, product_id::text AS product_id
              FROM catalog.catalog_managed_images
              WHERE idempotency_key = ANY(ARRAY['${sentKeys[0]}', '${sentKeys[1]}'])`,
      },
    });
    expect(dbCheck.ok()).toBe(true);
    const dbRows = (await dbCheck.json()) as {
      rows: Array<{
        idempotency_key: string;
        id: string;
        status: string;
        product_id: string | null;
      }>;
    };
    const byKey = new Map(dbRows.rows.map((r) => [r.idempotency_key, r]));
    expect(byKey.get(sentKeys[0]!)?.status).toBe("PENDIENTE");
    expect(byKey.get(sentKeys[0]!)?.product_id).toBeNull();
    expect(byKey.get(sentKeys[1]!)?.id).toBe(secondReceipt.imageId);
    expect(byKey.get(sentKeys[1]!)?.status).toBe("ASOCIADA");
    expect(byKey.get(sentKeys[1]!)?.product_id).toBe(createdProd.product_id);
  });

  test("G6-09 integrado real: importación masiva de precios CSV con política parcial, idempotencia, lote terminal, persistencia y auditoría causal", async ({
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(
      env.g7ApiBase,
      "gestor@example.test",
    );
    const authHeaders = () => ({
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
    });
    const jsonHeaders = () => ({
      ...authHeaders(),
      "Content-Type": "application/json",
    });

    const slug = `cat-imp-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers: jsonHeaders(),
      data: { nombre: `Cat Imp ${slug}`, slugConfirmado: slug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const { categoriaId } = (await catRes.json()) as { categoriaId: string };

    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: authHeaders(),
      multipart: {
        nombre: `Marca Imp ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const { marcaId } = (await brandRes.json()) as { marcaId: string };

    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers: jsonHeaders(),
      data: { nombre: `Tipo Imp ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const { tipoProductoId } = (await typeRes.json()) as { tipoProductoId: string };

    const sku = `IMP-${randomUUID().slice(0, 8).toUpperCase()}`;
    const prodId = randomUUID();
    const seedProd = await request.post(`${env.g5SeedOrigin}/__test/catalog-active-product`, {
      data: {
        productId: prodId,
        skuBase: sku,
        categoriaId,
        marcaId,
        tipoProductoId,
      },
    });
    expect(seedProd.status()).toBe(201);

    const seedPriceRes = await request.patch(
      `${env.gatewayUrl}/api/v1/precios/skus/${encodeURIComponent(sku)}`,
      {
        headers: { ...jsonHeaders(), "Idempotency-Key": randomUUID() },
        data: {
          accionPrecioOferta: "CONSERVAR",
          priceVersion: 0,
          precioRegular: 100,
          moneda: "PEN",
          motivoCambio: "SEED_G6_09_IMPORT",
        },
      },
    );
    expect(seedPriceRes.status()).toBe(200);
    const initialPrice = (await seedPriceRes.json()) as { price_version: number };

    const csv = [
      "sku,channelId,priceVersion,precioRegular,accionPrecioOferta,precioOferta,moneda,motivoCambio",
      `${sku},,${initialPrice.price_version},145.50,ESTABLECER,129.90,PEN,Importación parcial G6-09`,
      `SKU-NO-EXISTE-${randomUUID().slice(0, 6)},,1,99.00,CONSERVAR,,PEN,Fila inválida esperada`,
    ].join("\r\n") + "\r\n";
    const fileMultipart = {
      name: "import-g6-09.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv, "utf8"),
    };

    const prevalidateRes = await request.post(
      `${env.gatewayUrl}/api/v1/precios/importaciones/prevalidar`,
      {
        headers: authHeaders(),
        multipart: { archivo: fileMultipart, allow_partial: "true" },
      },
    );
    expect(prevalidateRes.status()).toBe(200);
    const prevalidated = (await prevalidateRes.json()) as {
      valid?: boolean;
      total_rows?: number;
      errors?: Array<unknown>;
    };
    expect(prevalidated.valid).toBe(false);
    expect(prevalidated.total_rows).toBe(2);
    expect(prevalidated.errors ?? []).toHaveLength(1);

    const idempotencyKey = `imp-g6-09-${randomUUID()}`;
    const admitRes1 = await request.post(`${env.gatewayUrl}/api/v1/precios/importaciones`, {
      headers: { ...authHeaders(), "Idempotency-Key": idempotencyKey },
      multipart: { archivo: fileMultipart, allow_partial: "true" },
    });
    expect(admitRes1.status()).toBe(202);
    const batch1 = (await admitRes1.json()) as { batch_id: string; status: string };
    expect(batch1.batch_id).toBeTruthy();

    // Reintento con la misma Idempotency-Key devuelve el mismo lote sin duplicar.
    const admitRes2 = await request.post(`${env.gatewayUrl}/api/v1/precios/importaciones`, {
      headers: { ...authHeaders(), "Idempotency-Key": idempotencyKey },
      multipart: { archivo: fileMultipart, allow_partial: "true" },
    });
    expect([200, 202]).toContain(admitRes2.status());
    const batch2 = (await admitRes2.json()) as { batch_id: string };
    expect(batch2.batch_id).toBe(batch1.batch_id);

    let terminalBatch:
      | {
          batch_id: string;
          status: string;
          total_rows?: number;
          completed_rows?: number;
          failed_rows?: number;
        }
      | undefined;
    await expect
      .poll(
        async () => {
          const pollRes = await request.get(
            `${env.gatewayUrl}/api/v1/precios/importaciones/${encodeURIComponent(batch1.batch_id)}`,
            { headers: authHeaders() },
          );
          if (!pollRes.ok()) return "POLL_ERROR";
          terminalBatch = (await pollRes.json()) as {
            batch_id: string;
            status: string;
            total_rows?: number;
            completed_rows?: number;
            failed_rows?: number;
          };
          return terminalBatch.status;
        },
        { timeout: 30_000, intervals: [500, 1000, 1500] },
      )
      .toMatch(/PARTIAL|COMPLETED/);

    expect(terminalBatch?.status).toBe("PARTIAL");
    expect(terminalBatch?.total_rows).toBe(2);
    expect(terminalBatch?.completed_rows).toBe(1);
    expect(terminalBatch?.failed_rows).toBe(1);

    const updatedPriceRes = await request.get(
      `${env.gatewayUrl}/api/v1/precios/administracion/skus/${encodeURIComponent(sku)}`,
      { headers: authHeaders() },
    );
    expect(updatedPriceRes.status()).toBe(200);
    const updatedPrice = (await updatedPriceRes.json()) as {
      sku: string;
      priceVersion: number;
      vigenciaActual: {
        precioRegular: number;
        precioOferta: number | null;
      } | null;
    };
    expect(updatedPrice.sku).toBe(sku);
    expect(updatedPrice.vigenciaActual?.precioRegular).toBe(145.5);
    expect(updatedPrice.vigenciaActual?.precioOferta).toBe(129.9);
    expect(updatedPrice.priceVersion).toBeGreaterThan(initialPrice.price_version);

    await expect
      .poll(
        async () => {
          const auditRes = await request.get(
            `${env.gatewayUrl}/api/v1/auditoria-precios/administracion?sku=${encodeURIComponent(sku)}&pagina=1&tamanio=10`,
            { headers: authHeaders() },
          );
          if (!auditRes.ok()) return false;
          const body = (await auditRes.json()) as {
            items?: Array<{ product_id?: string; sku?: string; motivo_cambio?: string }>;
          };
          return (body.items ?? []).some(
            (item) =>
              item.product_id === prodId &&
              item.sku === sku &&
              item.motivo_cambio === "Importación parcial G6-09",
          );
        },
        { timeout: 25_000, intervals: [500, 1000, 1500] },
      )
      .toBe(true);
  });

  test("G6-06 plantilla Bulk oficial con maestros reales hasta COMPLETED", async ({
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(
      env.g7ApiBase,
      "gestor@example.test",
    );
    const authHeaders = () => ({
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
    });
    const jsonHeaders = () => ({
      ...authHeaders(),
      "Content-Type": "application/json",
    });

    // 1. P2-05 (G6-06): descargar plantilla ejemplo v2, inyectar maestros e imagen reales y someter a importación Bulk.
    const slug = `cat-tpl-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers: jsonHeaders(),
      data: { nombre: `Cat Tpl ${slug}`, slugConfirmado: slug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const { categoriaId } = (await catRes.json()) as { categoriaId: string };

    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: authHeaders(),
      multipart: {
        nombre: `Marca Tpl ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const { marcaId } = (await brandRes.json()) as { marcaId: string };

    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers: jsonHeaders(),
      data: { nombre: `Tipo Tpl ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const { tipoProductoId } = (await typeRes.json()) as { tipoProductoId: string };

    const imgUpload = await request.post(`${env.gatewayUrl}/api/v1/productos/imagenes`, {
      headers: { ...authHeaders(), "Idempotency-Key": randomUUID() },
      multipart: {
        archivo: { name: "tpl.png", mimeType: "image/png", buffer: PNG_1X1 },
      },
    });
    expect(imgUpload.status()).toBe(201);
    const { url: managedImageUrl } = (await imgUpload.json()) as { url: string };

    const tplRes = await request.get(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/plantilla?formato=CSV&tipo=ejemplo`,
      { headers: authHeaders() },
    );
    expect(tplRes.status()).toBe(200);
    const tplCsv = await tplRes.text();
    const parsed = parseCsvSafely(tplCsv.replace(/^\uFEFF/, ""));
    expect(parsed.error).toBeUndefined();
    const [tplHeaders, example] = parsed.rows;
    expect(tplHeaders).toEqual([...BULK_TEMPLATE_V2_HEADERS]);
    expect(example).toHaveLength(16);
    const cols = [...example!];
    const bulkSku = `TPL-${randomUUID().slice(0, 8).toUpperCase()}`;
    const setCol = (name: string, val: string) => {
      const idx = tplHeaders!.indexOf(name);
      expect(idx).toBeGreaterThanOrEqual(0);
      cols[idx] = val;
    };
    setCol("operacion", "ALTA");
    setCol("sku_base", bulkSku);
    setCol("sku_variante", "");
    setCol("nombre", `Prod Plantilla ${bulkSku}`);
    setCol("descripcion", "Producto creado desde plantilla ejemplo oficial");
    setCol("categoria_id", categoriaId);
    setCol("marca_id", marcaId);
    setCol("tipo_producto_id", tipoProductoId);
    setCol("tiene_variantes", "false");
    setCol("precio_regular", "49.90");
    setCol("atributos_producto", "[]");
    setCol("atributos_variante", "");
    setCol("imagen_url", managedImageUrl);
    setCol("stock_inicial", "5");
    const escapeCell = (value: string) => `"${value.replaceAll('"', '""')}"`;
    const readyBulkCsv = [tplHeaders!, cols].map((row) => row.map(escapeCell).join(",")).join("\r\n") + "\r\n";

    const bulkAdmit = await request.post(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones`,
      {
        headers: { ...authHeaders(), "Idempotency-Key": randomUUID() },
        multipart: {
          archivo: {
            name: "plantilla-real.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(readyBulkCsv, "utf8"),
          },
        },
      },
    );
    expect(bulkAdmit.status()).toBe(202);
    const { batch_id: bulkBatchId } = (await bulkAdmit.json()) as { batch_id: string };
    await expect
      .poll(
        async () => {
          const st = await request.get(
            `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones/${encodeURIComponent(bulkBatchId)}`,
            { headers: authHeaders() },
          );
          return st.ok() ? ((await st.json()) as { status: string }).status : "ERR";
        },
        { timeout: 35_000, intervals: [500, 1000, 1500] },
      )
      .toBe("COMPLETED");

    const products = await request.get(`${env.gatewayUrl}/api/v1/productos/administracion?q=${bulkSku}`, { headers: authHeaders() });
    expect(products.status()).toBe(200);
    const list = await products.json() as { items: Array<{ productId: string; skuBase: string }> };
    const product = list.items.find((item) => item.skuBase === bulkSku);
    expect(product).toBeDefined();
    const detail = await request.get(`${env.gatewayUrl}/api/v1/productos/administracion/${product!.productId}`, { headers: authHeaders() });
    expect(detail.status()).toBe(200);
    const persisted = await detail.text();
    for (const value of [bulkSku, categoriaId, marcaId, tipoProductoId, managedImageUrl]) expect(persisted).toContain(value);
  });

  test("G6-09 UI real: recuperación tras respuesta perdida con replay y estado terminal", async ({ page, request }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(
      env.g7ApiBase,
      "gestor@example.test",
    );
    const authHeaders = () => ({
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
    });
    const jsonHeaders = () => ({
      ...authHeaders(),
      "Content-Type": "application/json",
    });

    // 1. P2-05 (G6-06): descargar plantilla ejemplo v2, inyectar maestros e imagen reales y someter a importación Bulk.
    const slug = `cat-tpl-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers: jsonHeaders(),
      data: { nombre: `Cat Tpl ${slug}`, slugConfirmado: slug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const { categoriaId } = (await catRes.json()) as { categoriaId: string };

    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: authHeaders(),
      multipart: {
        nombre: `Marca Tpl ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const { marcaId } = (await brandRes.json()) as { marcaId: string };

    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers: jsonHeaders(),
      data: { nombre: `Tipo Tpl ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const { tipoProductoId } = (await typeRes.json()) as { tipoProductoId: string };

    // 2. P1-02: Recorrido UI /precios/importar con pérdida de respuesta 202, recarga y recuperación con misma Idempotency-Key.
    const priceSku = `UIP-${randomUUID().slice(0, 8).toUpperCase()}`;
    const priceProdId = randomUUID();
    const seedProd = await request.post(`${env.g5SeedOrigin}/__test/catalog-active-product`, {
      data: {
        productId: priceProdId,
        skuBase: priceSku,
        categoriaId,
        marcaId,
        tipoProductoId,
      },
    });
    expect(seedProd.status()).toBe(201);
    const seedPrice = await request.patch(
      `${env.gatewayUrl}/api/v1/precios/skus/${encodeURIComponent(priceSku)}`,
      {
        headers: { ...jsonHeaders(), "Idempotency-Key": randomUUID() },
        data: {
          accionPrecioOferta: "CONSERVAR",
          priceVersion: 0,
          precioRegular: 75,
          moneda: "PEN",
          motivoCambio: "SEED_UI_IMPORT",
        },
      },
    );
    expect(seedPrice.status()).toBe(200);
    const seededPrice = (await seedPrice.json()) as { price_version: number };

    const uiCsv = [
      "sku,channelId,priceVersion,precioRegular,accionPrecioOferta,precioOferta,moneda,motivoCambio",
      `${priceSku},,${seededPrice.price_version},120.00,CONSERVAR,,PEN,UI Import P1-02`,
    ].join("\r\n") + "\r\n";

    await page.goto(`${env.viteOrigin}/precios/importar`);
    await loginViaReactUi(page, "gestor@example.test");
    await expect(page.getByText("Sesión de Gestor Comercial E2E")).toBeVisible({
      timeout: 20_000,
    });

    const sentKeys: string[] = [];
    let firstAdmission: { status: number; batchId?: string } | undefined;
    await page.route("**/api/v1/precios/importaciones", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      sentKeys.push(route.request().headers()["idempotency-key"] ?? "");
      if (sentKeys.length === 1) {
        const response = await route.fetch();
        firstAdmission = {
          status: response.status(),
          batchId: ((await response.json()) as { batch_id?: string }).batch_id,
        };
        await route.abort("timedout");
        return;
      }
      await route.continue();
    });

    const csvInput = page.locator('input[type="file"]');
    await csvInput.setInputFiles({
      name: "ui-import-p1-02.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(uiCsv, "utf8"),
    });
    await page.getByRole("radio", { name: "Permitir resultados parciales" }).check();
    await page.getByRole("button", { name: "Prevalidar archivo" }).click();
    await expect(page.getByText(/Total publicado: 1 filas/)).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Confirmar importación" }).click();

    await expect(page.getByText("No se pudo confirmar el lote", { exact: true })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Importación previa pendiente de verificación")).toBeVisible({
      timeout: 15_000,
    });
    expect(sentKeys).toHaveLength(1);

    expect(sentKeys[0]).toBeTruthy();
    expect(firstAdmission?.status).toBe(202);
    const batchId = firstAdmission?.batchId;
    expect(batchId).toBeTruthy();

    await reloadVerifySameSession(page);
    await expect(page.getByText("Importación previa pendiente de verificación")).toBeVisible({
      timeout: 15_000,
    });

    // Re-seleccionar el mismo CSV y política y reintentar: debe enviar exactamente la misma clave K1.
    await page.locator('input[type="file"]').setInputFiles({
      name: "ui-import-p1-02.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(uiCsv, "utf8"),
    });
    await page.getByRole("radio", { name: "Permitir resultados parciales" }).check();
    const [replay] = await Promise.all([
      page.waitForResponse((response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/v1/precios/importaciones",
      ),
      page.getByRole("button", { name: "Recuperar lote con el mismo archivo" }).click(),
    ]);
    expect(replay.status()).toBe(202);
    expect(await replay.json()).toMatchObject({ batch_id: batchId });
    await expect(page.getByText(`Referencia del lote: ${batchId}`, { exact: false })).toBeVisible();

    expect(sentKeys).toHaveLength(2);
    expect(sentKeys[1]).toBe(sentKeys[0]);
    await expect(page.getByRole("button", { name: "Descartar bloqueo tras verificar" })).toHaveCount(0);
    await page.getByRole("link", { name: "Consultar estado del lote" }).click();
    await expect(page).toHaveURL(`${env.viteOrigin}/precios/importaciones/${batchId}`);
    await expect(async () => {
      await page.getByRole("button", { name: "Consultar estado", exact: true }).click();
      await expect(page.getByText("Completado", { exact: true })).toBeVisible();
    }).toPass({ timeout: 35_000, intervals: [1000] });
  });
  test("G6-18 HTTP real: PNG corrupto 422, sin JWT 401 y sin rol 403 por Gateway", async ({ request }) => {
    const env = assertRealStackPreflight();
    const endpoint = `${env.gatewayUrl}/api/v1/productos/imagenes`;
    const multipart = { archivo: { name: "firma.png", mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) } };
    const anonymous = await request.post(endpoint, { multipart });
    expect(anonymous.status()).toBe(401);
    for (const [email, password, status] of [
      ["sinrol@example.test", "isolated-sinrol-password", 403],
      ["gestor@example.test", "isolated-g7-password", 422],
    ] as const) {
      const token = await issueTokenFromTrustedG7(env.g7ApiBase, email, password);
      const response = await request.post(endpoint, { headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() }, multipart });
      expect(response.status()).toBe(status);
      if (status === 422) expect(await response.json()).toMatchObject({ code: "IMAGEN_INVALIDA" });
    }
  });

  test("G6-04 real PG17 + Storage aislado: detalle, checklist UI, reactivación 422 y update() activo para producto y variante", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(
      env.g7ApiBase,
      "gestor@example.test",
    );
    const authHeaders = () => ({
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
    });
    const jsonHeaders = () => ({
      ...authHeaders(),
      "Content-Type": "application/json",
    });

    const removeIsolatedFixtureObject = (objectPath: string) => {
      expect(env.catalogImageDir).toBeTruthy();
      const root = resolve(env.catalogImageDir!);
      expect(root).toMatch(/g6-e2e-catalog-images-/);
      const target = resolve(root, objectPath);
      expect(target.startsWith(root + sep)).toBe(true);
      unlinkSync(target);
    };

    const slug = `cat-g604-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers: jsonHeaders(),
      data: {
        nombre: `Cat G604 ${slug}`,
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
      headers: authHeaders(),
      multipart: {
        nombre: `Marca G604 ${randomUUID().slice(0, 6)}`,
        logo: {
          name: "logo.png",
          mimeType: "image/png",
          buffer: readFileSync(logoPath),
        },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const { marcaId } = (await brandRes.json()) as { marcaId: string };

    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers: jsonHeaders(),
      data: { nombre: `Tipo G604 ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const { tipoProductoId, schemaVersion } = (await typeRes.json()) as {
      tipoProductoId: string;
      schemaVersion: number;
    };

    const charRes = await request.post(`${env.gatewayUrl}/api/v1/caracteristicas`, {
      headers: jsonHeaders(),
      data: {
        nombre: `Color G604 ${randomUUID().slice(0, 6)}`,
        tipo: "TEXTO",
        unidadMedida: null,
      },
    });
    expect([200, 201]).toContain(charRes.status());
    const { caracteristicaId, nombre: charNombre } = (await charRes.json()) as {
      caracteristicaId: string;
      nombre: string;
    };

    const assocRes = await request.post(
      `${env.gatewayUrl}/api/v1/tipos-producto/${encodeURIComponent(tipoProductoId)}/caracteristicas`,
      {
        headers: jsonHeaders(),
        data: {
          caracteristicaId,
          obligatoria: false,
          schemaVersion,
        },
      },
    );
    expect([200, 201]).toContain(assocRes.status());

    // === A. PRODUCTO SIMPLE (pasos 1-5 y paso 7) ===
    const prodImg = await uploadManagedImage(
      request,
      env.gatewayUrl,
      token,
      "g604-product",
    );
    const created = await request.post(`${env.gatewayUrl}/api/v1/productos`, {
      headers: jsonHeaders(),
      data: {
        nombre: "Producto G6-04 Storage",
        descripcion: "Regresión completa de disponibilidad física",
        categoriaId,
        marcaId,
        tipoProductoId,
        skuBase: `G604-P-${randomUUID().slice(0, 8)}`,
        tieneVariantes: false,
        precioBaseInicial: 50,
        imagenes: [{ imageId: prodImg.imageId, principal: true }],
        perfilFisico: {
          pesoKg: 1,
          dimensionesCm: { largo: 10, ancho: 10, alto: 10 },
        },
      },
    });
    expect(created.status()).toBe(201);
    const { product_id: productId } = (await created.json()) as {
      product_id: string;
    };

    const readAdminProduct = async () => {
      const detail = await request.get(
        `${env.gatewayUrl}/api/v1/productos/administracion/${productId}`,
        { headers: authHeaders() },
      );
      expect(detail.status()).toBe(200);
      return (await detail.json()) as {
        catalogVersion: number;
        estado: string;
        imagenes: Array<{ url: string; imageId: string | null; verified: boolean }>;
      };
    };

    // 1. Comprueba verified: true en el detalle administrativo mientras el archivo existe.
    const detailBefore = await readAdminProduct();
    expect(detailBefore.imagenes[0]?.imageId).toBe(prodImg.imageId);
    expect(detailBefore.imagenes[0]?.verified).toBe(true);

    const productState = async (action: string) => {
      const dto = await readAdminProduct();
      return request.post(
        `${env.gatewayUrl}/api/v1/productos/${productId}/${action}`,
        { headers: jsonHeaders(), data: { catalogVersion: dto.catalogVersion } },
      );
    };
    await expect
      .poll(async () => (await productState("activar")).status(), {
        timeout: 35_000,
        intervals: [1000],
      })
      .toBe(200);

    // 7a. Actualización de producto ACTIVO con imagen disponible -> 200 OK.
    const activeBeforeDelete = await readAdminProduct();
    const validActivePatch = await request.patch(
      `${env.gatewayUrl}/api/v1/productos/${productId}`,
      {
        headers: jsonHeaders(),
        data: {
          catalogVersion: activeBeforeDelete.catalogVersion,
          nombre: "Producto G6-04 Actualizado Con Objeto",
        },
      },
    );
    expect(validActivePatch.status()).toBe(200);

    // 2. Elimina físicamente el objeto del Storage aislado y comprueba que la asociación SQL sigue presente.
    removeIsolatedFixtureObject(prodImg.objectPath);
    const sqlProdCheck = await request.post(`${env.g5SeedOrigin}/__test/pg-query`, {
      data: {
        sql: `SELECT id::text AS id, status, product_id::text AS product_id
              FROM catalog.catalog_managed_images
              WHERE id = '${prodImg.imageId}'::uuid`,
      },
    });
    expect(sqlProdCheck.ok()).toBe(true);
    const sqlProdRows = (await sqlProdCheck.json()) as {
      rows: Array<{ id: string; status: string; product_id: string | null }>;
    };
    expect(sqlProdRows.rows).toHaveLength(1);
    expect(sqlProdRows.rows[0]?.status).toBe("ASOCIADA");
    expect(sqlProdRows.rows[0]?.product_id).toBe(productId);

    // 7b. Actualización de producto ACTIVO con imagen físicamente ausente -> rechazada.
    const activeAfterDelete = await readAdminProduct();
    const rejectedActivePatch = await request.patch(
      `${env.gatewayUrl}/api/v1/productos/${productId}`,
      {
        headers: jsonHeaders(),
        data: {
          catalogVersion: activeAfterDelete.catalogVersion,
          nombre: "Producto G6-04 Debe Rechazar Sin Objeto",
        },
      },
    );
    expect(rejectedActivePatch.status()).toBe(400);
    expect(await rejectedActivePatch.json()).toMatchObject({
      code: "VALIDACION",
    });

    // 3. El detalle administrativo ahora reporta verified: false conservando imageId.
    expect(activeAfterDelete.imagenes[0]?.imageId).toBe(prodImg.imageId);
    expect(activeAfterDelete.imagenes[0]?.verified).toBe(false);

    // Desactiva para probar diálogo de reactivación y rechazo HTTP 422.
    expect((await productState("desactivar")).status()).toBe(200);

    // 4. Abre el diálogo de activación/reactivación después de la eliminación: ya no aparece en verde.
    await page.goto(`${env.viteOrigin}/productos/${productId}`);
    await loginViaReactUi(page, "gestor@example.test");
    await expect(page.getByText("Sesión de Gestor Comercial E2E")).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "Reactivar producto" }).click();
    const prodDialog = page.getByRole("dialog");
    await expect(prodDialog).toBeVisible({ timeout: 15_000 });
    await expect(
      prodDialog.getByText(/Sin verificar — reemplaza con imagen subida/i),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      prodDialog.getByText(/Registrada y verificada/i),
    ).toHaveCount(0);

    // 5. Solicita la reactivación y verifica el rechazo HTTP 422.
    const rejectedProdReactivate = await productState("reactivar");
    expect(rejectedProdReactivate.status()).toBe(422);
    expect(await rejectedProdReactivate.json()).toMatchObject({
      code: "DATOS_INCOMPLETOS",
    });

    // === B. VARIANTE (paso 6 y paso 7) ===
    const parentImg = await uploadManagedImage(
      request,
      env.gatewayUrl,
      token,
      "g604-parent",
    );
    const varImg = await uploadManagedImage(
      request,
      env.gatewayUrl,
      token,
      "g604-variant",
    );
    const draftVarImg = await uploadManagedImage(
      request,
      env.gatewayUrl,
      token,
      "g604-variant-draft",
    );

    const parentCreateRes = await request.post(
      `${env.gatewayUrl}/api/v1/productos`,
      {
        headers: jsonHeaders(),
        data: {
          nombre: "Producto Con Variantes G6-04",
          descripcion: "Padre para regresión de variantes",
          categoriaId,
          marcaId,
          tipoProductoId,
          skuBase: `G604-VP-${randomUUID().slice(0, 8)}`,
          tieneVariantes: true,
          precioBaseInicial: 70,
          imagenes: [{ imageId: parentImg.imageId, principal: true }],
        },
      },
    );
    expect(parentCreateRes.status()).toBe(201);
    const { product_id: parentId } = (await parentCreateRes.json()) as {
      product_id: string;
    };

    const createVariant = async (colorValue: string, imageId: string) => {
      const res = await request.post(
        `${env.gatewayUrl}/api/v1/productos/${parentId}/variantes`,
        {
          headers: jsonHeaders(),
          data: {
            sku: `G604-V-${randomUUID().slice(0, 8)}`,
            atributosIdentificadores: [
              {
                caracteristica_id: caracteristicaId,
                nombre: charNombre,
                valor: colorValue,
              },
            ],
            imageId,
            perfilFisico: {
              pesoKg: 1.2,
              dimensionesCm: { largo: 12, ancho: 12, alto: 12 },
            },
          },
        },
      );
      expect(res.status()).toBe(201);
      return (await res.json()) as {
        variant_id: string;
        catalog_version: number;
      };
    };

    const activeVar = await createVariant("Azul", varImg.imageId);
    const draftVar = await createVariant("Verde", draftVarImg.imageId);

    const readVariantDetail = async (vid: string) => {
      const res = await request.get(
        `${env.gatewayUrl}/api/v1/productos/${parentId}/variantes/${vid}`,
        { headers: authHeaders() },
      );
      expect(res.status()).toBe(200);
      return (await res.json()) as {
        variant_id: string;
        catalog_version: number;
        status: string;
        image_verified?: boolean;
        imageVerified?: boolean;
      };
    };

    // Detalle de variante reporta verificación positiva mientras el objeto existe.
    const varBefore = await readVariantDetail(activeVar.variant_id);
    expect(varBefore.image_verified).toBe(true);
    expect(varBefore.imageVerified).toBe(true);

    // Activar variante y comprobar actualización de variante ACTIVA con objeto disponible -> 200.
    await expect
      .poll(
        async () =>
          (
            await request.post(
              `${env.gatewayUrl}/api/v1/productos/${parentId}/variantes/${activeVar.variant_id}/activar`,
              { headers: authHeaders() },
            )
          ).status(),
        { timeout: 35_000, intervals: [1000] },
      )
      .toBe(200);

    const varActiveBefore = await readVariantDetail(activeVar.variant_id);
    const validVariantPatch = await request.patch(
      `${env.gatewayUrl}/api/v1/productos/${parentId}/variantes/${activeVar.variant_id}`,
      {
        headers: jsonHeaders(),
        data: {
          catalogVersion: varActiveBefore.catalog_version,
          perfilFisico: {
            pesoKg: 1.5,
            dimensionesCm: { largo: 15, ancho: 15, alto: 15 },
          },
        },
      },
    );
    expect(validVariantPatch.status()).toBe(200);

    // Eliminar físicamente el objeto de la variante activa y comprobar que la fila SQL sigue ASOCIADA.
    removeIsolatedFixtureObject(varImg.objectPath);
    const sqlVarCheck = await request.post(`${env.g5SeedOrigin}/__test/pg-query`, {
      data: {
        sql: `SELECT id::text AS id, status, variant_id::text AS variant_id
              FROM catalog.catalog_managed_images
              WHERE id = '${varImg.imageId}'::uuid`,
      },
    });
    expect(sqlVarCheck.ok()).toBe(true);
    const sqlVarRows = (await sqlVarCheck.json()) as {
      rows: Array<{ id: string; status: string; variant_id: string | null }>;
    };
    expect(sqlVarRows.rows).toHaveLength(1);
    expect(sqlVarRows.rows[0]?.status).toBe("ASOCIADA");
    expect(sqlVarRows.rows[0]?.variant_id).toBe(activeVar.variant_id);

    // Actualización de variante ACTIVA con objeto físicamente ausente -> rechazada.
    const varActiveAfter = await readVariantDetail(activeVar.variant_id);
    expect(varActiveAfter.image_verified).toBe(false);
    expect(varActiveAfter.imageVerified).toBe(false);

    const rejectedVariantPatch = await request.patch(
      `${env.gatewayUrl}/api/v1/productos/${parentId}/variantes/${activeVar.variant_id}`,
      {
        headers: jsonHeaders(),
        data: {
          catalogVersion: varActiveAfter.catalog_version,
          perfilFisico: {
            pesoKg: 2.0,
            dimensionesCm: { largo: 16, ancho: 16, alto: 16 },
          },
        },
      },
    );
    expect(rejectedVariantPatch.status()).toBe(400);
    expect(await rejectedVariantPatch.json()).toMatchObject({
      code: "VALIDACION",
    });

    // Desactivar variante y comprobar diálogo de reactivación + rechazo HTTP 422.
    const deactVarRes = await request.post(
      `${env.gatewayUrl}/api/v1/productos/${parentId}/variantes/${activeVar.variant_id}/desactivar`,
      { headers: authHeaders() },
    );
    expect(deactVarRes.status()).toBe(200);

    // Cargar detalle de variante BORRADOR mientras el objeto existe, eliminar sin recargar y abrir VariantActivationDialog (sin verde obsoleto).
    const draftVarBefore = await readVariantDetail(draftVar.variant_id);
    expect(draftVarBefore.image_verified).toBe(true);
    expect(draftVarBefore.imageVerified).toBe(true);

    await page.goto(
      `${env.viteOrigin}/productos/${parentId}/variantes/${draftVar.variant_id}`,
    );
    await expect(page.getByText("Sesión de Gestor Comercial E2E")).toBeVisible({
      timeout: 20_000,
    });
    const activateVariantBtn = page.getByRole("button", {
      name: "Activar Variante",
    });
    await expect(activateVariantBtn).toBeVisible({ timeout: 20_000 });

    removeIsolatedFixtureObject(draftVarImg.objectPath);
    const draftVarDetail = await readVariantDetail(draftVar.variant_id);
    expect(draftVarDetail.image_verified).toBe(false);
    expect(draftVarDetail.imageVerified).toBe(false);

    await activateVariantBtn.click();
    const varActDialog = page.getByRole("dialog");
    await expect(varActDialog).toBeVisible({ timeout: 15_000 });
    await expect(
      varActDialog.getByText(/Sube una imagen válida para completar este requisito/i),
    ).toBeVisible({ timeout: 15_000 });
    await expect(varActDialog.getByText(/^Verificada$/i)).toHaveCount(0);

    // También comprobar diálogo de reactivación de variante INACTIVA (VariantReactivationDialog) en UI.
    await page.goto(
      `${env.viteOrigin}/productos/${parentId}/variantes/${activeVar.variant_id}`,
    );
    await expect(page.getByText("Sesión de Gestor Comercial E2E")).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "Reactivar", exact: true }).click();
    const varReactDialog = page.getByRole("dialog");
    await expect(varReactDialog).toBeVisible({ timeout: 15_000 });
    await expect(
      varReactDialog.getByText(/Sube una imagen válida para completar este requisito/i),
    ).toBeVisible({ timeout: 15_000 });
    await expect(varReactDialog.getByText(/^Verificada$/i)).toHaveCount(0);

    // Solicita reactivación de la variante -> rechazo HTTP 422.
    const rejectedVarReactivate = await request.post(
      `${env.gatewayUrl}/api/v1/productos/${parentId}/variantes/${activeVar.variant_id}/reactivar`,
      { headers: authHeaders() },
    );
    expect(rejectedVarReactivate.status()).toBe(422);
    expect(await rejectedVarReactivate.json()).toMatchObject({
      code: "DATOS_INCOMPLETOS",
    });
  });

});
