// Evidencia histórica L1: Frontend cf634b50d046dbd42035cfd5233021eef769da04; Actions 46106563240.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import {
  assertRealStackPreflight,
  issueTokenFromTrustedG7,
  loginViaReactUi,
  navigateViaSpa,
  navigateViaSubLink,
  reloadVerifySameSession,
  verifyGatewayAndServicesReady,
} from "./realStackPreflight.ts";

test.describe("Recorridos E2E reales por los 8 módulos React -> Gateway -> Microservicios -> PostgreSQL (EJECUTADA_L1)", () => {
  test.beforeEach(async ({ page }) => {
    const env = assertRealStackPreflight();
    await verifyGatewayAndServicesReady(env.gatewayUrl);
    await page.goto("/productos");
    const [loginProductsRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.startsWith("/api/v1/productos"),
      ),
      loginViaReactUi(page, "gestor@example.test", "isolated-g7-password"),
    ]);
    expect(loginProductsRes.status()).toBe(200);
    await expect(page.getByRole("main")).toBeVisible();
  });

  test("1. Catalog: preparar maestros en Taxonomy, crear producto BORRADOR completo via SPA, recargar, restaurar la sesión y verificar lectura administrativa y preparación", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const headers = {
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Content-Type": "application/json",
    };

    const catSlug = `cat-ui-${randomUUID().slice(0, 6)}`;
    const catName = `Cat UI ${catSlug}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers,
      data: { nombre: catName, slugConfirmado: catSlug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const catDto = (await catRes.json()) as { categoriaId: string };
    expect(catDto.categoriaId).toBeTruthy();

    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandName = `Marca UI ${randomUUID().slice(0, 6)}`;
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() },
      multipart: {
        nombre: brandName,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const brandDto = (await brandRes.json()) as { marcaId: string };
    expect(brandDto.marcaId).toBeTruthy();

    const typeName = `Tipo UI ${randomUUID().slice(0, 6)}`;
    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers,
      data: { nombre: typeName },
    });
    expect([200, 201]).toContain(typeRes.status());
    const typeDto = (await typeRes.json()) as { tipoProductoId: string };
    expect(typeDto.tipoProductoId).toBeTruthy();

    const uniqueName = `Producto E2E ${randomUUID().slice(0, 8)}`;
    const skuBase = `SKU-UI-${randomUUID().slice(0, 6).toUpperCase()}`;
    const newBtn = page.locator('a[href="/productos/nuevo"]').first();
    await expect(newBtn).toBeVisible();
    await newBtn.click();

    const nameField = page.getByRole("textbox", { name: /nombre/i }).first();
    await expect(nameField).toBeVisible();
    await nameField.fill(uniqueName);

    const descInput = page.getByRole("textbox", { name: /descripci/i }).first();
    await expect(descInput).toBeVisible();
    await descInput.fill("Descripción completa de producto creada desde React E2E");

    const skuInput = page.getByRole("textbox", { name: /sku/i }).first();
    await expect(skuInput).toBeVisible();
    await skuInput.fill(skuBase);

    const priceInput = page.getByRole('textbox', { name: /Precio base inicial/ });
    await expect(priceInput).toBeVisible();
    await priceInput.fill("120");

    for (const [selectLabel, optionLabel] of [
      [/categor/i, catName],
      [/marca/i, brandName],
      [/tipo/i, typeName],
    ] as const) {
      const sel = page.getByRole("combobox", { name: selectLabel }).first();
      await expect(sel).toBeVisible();
      if (await sel.inputValue() !== optionLabel) {
        await sel.click();
        const opt = page.getByRole("option", { name: optionLabel, exact: true }).first();
        await expect(opt).toBeVisible();
        await opt.click();
      }
      await expect(sel).toHaveValue(optionLabel);
    }

    const submitBtn = page.getByRole("button", { name: /guardar|crear/i }).first();
    await expect(submitBtn).toBeEnabled();
    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/v1/productos",
      ),
      submitBtn.click(),
    ]);
    expect([200, 201]).toContain(createRes.status());
    const createdDto = (await createRes.json()) as { product_id: string };
    expect(createdDto.product_id).toBeTruthy();

    await reloadVerifySameSession(page);
    const [listRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.startsWith("/api/v1/productos"),
      ),
      navigateViaSpa(page, "/productos"),
    ]);
    expect(listRes.status()).toBe(200);
    await expect(page.getByText(uniqueName)).toBeVisible();

    const adminRes = await request.get(
      `${env.gatewayUrl}/api/v1/productos/administracion/${encodeURIComponent(createdDto.product_id)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(adminRes.status()).toBe(200);
    const adminDto = (await adminRes.json()) as {
      productId: string;
      estado: string;
      categoriaId: string;
    };
    expect(adminDto.productId).toBe(createdDto.product_id);
    expect(adminDto.estado).toBe("BORRADOR");
    expect(adminDto.categoriaId).toBeTruthy();

    const prepRes = await request.get(
      `${env.gatewayUrl}/api/v1/productos/${encodeURIComponent(createdDto.product_id)}/preparacion`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(prepRes.status()).toBe(200);
    const prepDto = (await prepRes.json()) as {
      product_id: string;
      pricing: { status: string };
      inventario: { status: string };
    };
    expect(prepDto.product_id).toBe(createdDto.product_id);
    await expect.poll(async () => {
      const result = await request.get(`${env.gatewayUrl}/api/v1/productos/${createdDto.product_id}/preparacion`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(result.status()).toBe(200);
      const preparation = await result.json();
      return [preparation.pricing.status, preparation.inventario.status];
    }, { timeout: 10000 }).toEqual(['COMPLETED', 'COMPLETED']);
  });

  test("2. Taxonomy: crear categoría via SPA, recargar, restaurar la sesión y consultar por categoriaId", async ({
    page,
  }) => {
    const catName = `CatE2E-${randomUUID().slice(0, 6)}`;
    await navigateViaSpa(page, "/categorias");
    const newCat = page.getByRole('button', { name: 'Crear categoría', exact: true });
    await expect(newCat).toBeVisible();
    await newCat.click();

    const nameInput = page.getByRole("textbox", { name: /nombre/i }).first();
    await expect(nameInput).toBeVisible();
    await nameInput.fill(catName);

    const submitBtn = page.getByRole("button", { name: /guardar|crear/i }).first();
    await expect(submitBtn).toBeVisible();
    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/v1/categorias",
      ),
      (async () => {
        await submitBtn.click();
        await page.getByRole('dialog', { name: 'Confirmar slug SEO' })
          .getByRole('button', { name: 'Crear categoría', exact: true }).click();
      })(),
    ]);
    expect([200, 201]).toContain(createRes.status());
    const catDto = (await createRes.json()) as { categoriaId?: string };
    expect(catDto.categoriaId).toBeTruthy();

    await reloadVerifySameSession(page);
    const [treeRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.startsWith("/api/v1/categorias"),
      ),
      navigateViaSpa(page, "/categorias"),
    ]);
    expect(treeRes.status()).toBe(200);
    await expect(page.getByText(catName)).toBeVisible();
  });

  test("3. Pricing: preprovisionar producto ACTIVO y definición vigente, editar vía PriceEditForm + ConfirmDialog (PATCH) y verificar persistencia tras recarga", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const headers = {
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Content-Type": "application/json",
    };

    const catSlug = `cat-prc-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers,
      data: { nombre: `Cat Prc ${catSlug}`, slugConfirmado: catSlug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const catDto = (await catRes.json()) as { categoriaId: string };
    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() },
      multipart: {
        nombre: `Marca Prc ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const brandDto = (await brandRes.json()) as { marcaId: string };
    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers,
      data: { nombre: `Tipo Prc ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const typeDto = (await typeRes.json()) as { tipoProductoId: string };

    const targetProductId = randomUUID();
    const targetSku = `SKU-PRC-${randomUUID().slice(0, 6).toUpperCase()}`;
    const seedProd = await request.post(`${env.g5SeedOrigin}/__test/catalog-active-product`, {
      data: {
        productId: targetProductId,
        skuBase: targetSku,
        categoriaId: catDto.categoriaId,
        marcaId: brandDto.marcaId,
        tipoProductoId: typeDto.tipoProductoId,
      },
    });
    expect(seedProd.status()).toBe(201);

    const seedPriceRes = await request.patch(
      `${env.gatewayUrl}/api/v1/precios/productos/${encodeURIComponent(targetProductId)}`,
      {
        headers: { ...headers, Connection: "close", "Idempotency-Key": randomUUID() },
        data: {
          accionPrecioOferta: "CONSERVAR",
          priceVersion: 0,
          precioRegular: 80,
          moneda: "PEN",
          motivoCambio: "SEED_E2E_PRICING",
        },
      },
    );
    expect(seedPriceRes.status()).toBe(200);
    const initialPriceDto = (await seedPriceRes.json()) as {
      product_id: string;
      price_version: number;
      precio_regular: number;
      channel_id: string | null;
    };
    expect(initialPriceDto.product_id).toBe(targetProductId);
    expect(initialPriceDto.precio_regular).toBe(80);

    await navigateViaSpa(page, "/precios");
    await page.getByRole("combobox", { name: "Producto", exact: true }).click();
    await page.getByRole("option", { name: new RegExp(targetSku) }).click();
    await page.getByRole("button", { name: "Consultar", exact: true }).click();
    const edit = page.getByRole('link', { name: 'Editar precio', exact: true });
    await expect(edit).toHaveAttribute("href", new RegExp("target=" + targetProductId));
    await edit.click();

    const regularInput = page.getByLabel(/nuevo precio regular/i).first();
    await expect(regularInput).toBeVisible();
    await regularInput.fill("99.50");

    const reasonInput = page.getByLabel(/motivo del cambio/i).first();
    await expect(reasonInput).toBeVisible();
    await reasonInput.fill("Ajuste E2E Pricing");

    const saveBtn = page.getByRole("button", { name: "Guardar cambios", exact: true }).first();
    await expect(saveBtn).toBeEnabled();
    await saveBtn.click();

    const confirmBtn = page
      .getByRole("dialog", { name: /confirmar cambio de precio/i })
      .getByRole("button", { name: "Confirmar cambio de precio", exact: true });
    await expect(confirmBtn).toBeVisible();

    const [patchRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "PATCH" &&
          new URL(res.url()).pathname === `/api/v1/precios/productos/${targetProductId}`,
      ),
      confirmBtn.click(),
    ]);
    expect(patchRes.status()).toBe(200);
    const dto = (await patchRes.json()) as {
      product_id: string;
      price_version: number;
      precio_regular: number;
      channel_id: string | null;
    };
    expect(dto.product_id).toBe(targetProductId);
    expect(dto.price_version).toBeGreaterThan(initialPriceDto.price_version);
    expect(dto.precio_regular).toBe(99.5);

    await reloadVerifySameSession(page);
    const persistedRes = await request.get(
      `${env.gatewayUrl}/api/v1/precios/productos/${encodeURIComponent(targetProductId)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(persistedRes.status()).toBe(200);
    const persistedDto = (await persistedRes.json()) as {
      precio_regular: number;
      priceVersion?: number;
      price_version?: number;
    };
    expect(persistedDto.precio_regular).toBe(99.5);
    expect(persistedDto.price_version ?? persistedDto.priceVersion).toBe(dto.price_version);
  });

  test("4. Price Audit: cambio causal en Pricing -> Service Bus aislado -> Price Audit, exportar CSV hasta COMPLETED y verificar contenido", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const headers = {
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Content-Type": "application/json",
    };

    const catSlug = `cat-aud-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers,
      data: { nombre: `Cat Aud ${catSlug}`, slugConfirmado: catSlug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const catDto = (await catRes.json()) as { categoriaId: string };
    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() },
      multipart: {
        nombre: `Marca Aud ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const brandDto = (await brandRes.json()) as { marcaId: string };
    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers,
      data: { nombre: `Tipo Aud ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const typeDto = (await typeRes.json()) as { tipoProductoId: string };

    const causalProductId = randomUUID();
    const causalSku = `SKU-AUD-${randomUUID().slice(0, 6).toUpperCase()}`;
    const seedProd = await request.post(`${env.g5SeedOrigin}/__test/catalog-active-product`, {
      data: {
        productId: causalProductId,
        skuBase: causalSku,
        categoriaId: catDto.categoriaId,
        marcaId: brandDto.marcaId,
        tipoProductoId: typeDto.tipoProductoId,
      },
    });
    expect(seedProd.status()).toBe(201);

    const patchPriceRes = await request.patch(
      `${env.gatewayUrl}/api/v1/precios/productos/${encodeURIComponent(causalProductId)}`,
      {
        headers: { ...headers, "Idempotency-Key": randomUUID() },
        data: {
          accionPrecioOferta: "CONSERVAR",
          priceVersion: 0,
          precioRegular: 145,
          moneda: "PEN",
          motivoCambio: "CAUSAL_AUDIT_E2E",
        },
      },
    );
    expect(patchPriceRes.status()).toBe(200);

    let causalPersisted = false;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const pollAudit = await request.get(
        `${env.gatewayUrl}/api/v1/auditoria-precios/administracion?pagina=1&tamanio=20`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(pollAudit.status()).toBe(200);
      const body = (await pollAudit.json()) as {
        items?: Array<{ product_id?: string; motivo_cambio?: string }>;
      };
      if (
        (body.items ?? []).some(
          (item) =>
            item.product_id === causalProductId &&
            item.motivo_cambio === "CAUSAL_AUDIT_E2E",
        )
      ) {
        causalPersisted = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    expect(causalPersisted).toBe(true);

    const [auditRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.startsWith("/api/v1/auditoria-precios"),
      ),
      navigateViaSpa(page, "/precios/auditoria"),
    ]);
    expect(auditRes.status()).toBe(200);
    await expect(page.getByText(/CAUSAL_AUDIT_E2E|145/).first()).toBeVisible();
    const audit = (await auditRes.json()).items.find((item: { product_id: string; motivo_cambio: string }) =>
      item.product_id === causalProductId && item.motivo_cambio === "CAUSAL_AUDIT_E2E");
    expect(audit?.id_auditoria).toBeTruthy();
    await page.locator(`a[href^="/precios/auditoria/asientos/${encodeURIComponent(audit.id_auditoria)}"]`).click();
    const auditDetail = page.getByRole("dialog", { name: "Detalle del cambio de precio" });
    await expect(auditDetail.getByText("Nombre actual en Catálogo", { exact: false })).toBeVisible();
    await expect(auditDetail.getByText("Actor y datos informados")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(auditDetail).toBeHidden();

    await navigateViaSubLink(page, "/precios/auditoria/exportar/csv");
    const exportBtn = page.getByRole("button", { name: 'Solicitar CSV', exact: true });
    await expect(exportBtn).toBeVisible();
    const [exportRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/v1/auditoria-precios/exportaciones",
      ),
      exportBtn.click(),
    ]);
    expect([200, 202]).toContain(exportRes.status());
    const job = (await exportRes.json()) as { export_id: string; status: string };
    expect(job.export_id).toBeTruthy();

    let exportStatus = job.status ?? "";
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const pollRes = await request.get(
        `${env.gatewayUrl}/api/v1/auditoria-precios/exportaciones/${encodeURIComponent(job.export_id)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(pollRes.status()).toBe(200);
      const pollDto = (await pollRes.json()) as { status?: string };
      exportStatus = pollDto.status ?? "";
      if (exportStatus === "COMPLETED" || exportStatus === "FAILED_GENERAL") break;
      await new Promise((r) => setTimeout(r, 250));
    }
    expect(exportStatus).toBe("COMPLETED");

    const downloadRes = await request.get(
      `${env.gatewayUrl}/api/v1/auditoria-precios/exportaciones/${encodeURIComponent(job.export_id)}/archivo`,
      { headers: { Authorization: `Bearer ${token}`, Accept: "text/csv" } },
    );
    expect(downloadRes.status()).toBe(200);
    expect(downloadRes.headers()["content-type"]).toContain("text/csv");
    const csvText = await downloadRes.text();
    expect(csvText.length).toBeGreaterThan(0);
    expect(csvText).toMatch(/sku|precio|fecha/i);
  });

  test("5. Promotions: crear promoción CUPON vigente y luego cupón asociado via CouponForm (estado, promoción exacta y radio restitución)", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const nowMs = Date.now();
    const promoName = `Promo UI ${randomUUID().slice(0, 6)}`;
    const fixtureHeaders = { Authorization: `Bearer ${token}`, 'X-Correlation-Id': randomUUID() };
    const fixtureSlug = `coupon-ui-${randomUUID().slice(0, 8)}`;
    const fixtureCategory = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers: fixtureHeaders, data: { nombre: fixtureSlug, slugConfirmado: fixtureSlug, categoriaPadreId: null },
    });
    expect(fixtureCategory.status()).toBe(201);
    const fixtureBrand = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: fixtureHeaders, multipart: { nombre: fixtureSlug, logo: {
        name: 'logo.png', mimeType: 'image/png', buffer: readFileSync(resolve(
          process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), '../backend'),
          'apps/taxonomy-svc/test/fixtures/logo.png')),
      } },
    });
    expect(fixtureBrand.status()).toBe(201);
    const fixtureType = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers: fixtureHeaders, data: { nombre: fixtureSlug },
    });
    expect(fixtureType.status()).toBe(201);
    const fixtureProductId = randomUUID();
    const fixtureProduct = await request.post(`${env.g5SeedOrigin}/__test/catalog-active-product`, {
      data: { productId: fixtureProductId, skuBase: `COUPON-${randomUUID().slice(0, 8)}`,
        categoriaId: (await fixtureCategory.json()).categoriaId,
        marcaId: (await fixtureBrand.json()).marcaId,
        tipoProductoId: (await fixtureType.json()).tipoProductoId },
    });
    expect(fixtureProduct.status()).toBe(201);
    const promoRes = await request.post(`${env.gatewayUrl}/api/v1/promociones`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Correlation-Id": randomUUID(),
        "Idempotency-Key": randomUUID(),
        "Content-Type": "application/json",
      },
      data: {
        nombre: promoName,
        tipoDescuento: "PORCENTAJE",
        valor: 15,
        modalidad: "CUPON",
        estado: "ACTIVO",
        validFrom: new Date(nowMs - 60_000).toISOString(),
        validUntil: new Date(nowMs + 24 * 60 * 60 * 1000).toISOString(),
        alcance: { productIds: [fixtureProductId], skus: [] },
        prioridad: 10,
        canalesHabilitados: ["MARKETPLACE"],
        politicaCombinacion: { ofertaPricing: true, promocionAutomatica: false, cupon: true },
      },
    });
    expect([200, 201]).toContain(promoRes.status());
    const promoDto = (await promoRes.json()) as { promotionId: string };
    expect(promoDto.promotionId).toBeTruthy();

    const code = `E2E${randomUUID().slice(0, 6).toUpperCase()}`;
    const [listRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.startsWith("/api/v1/cupones"),
      ),
      navigateViaSpa(page, "/cupones"),
    ]);
    expect(listRes.status()).toBe(200);

    await navigateViaSubLink(page, "/cupones/nuevo");
    const codeInput = page.getByLabel(/c[oó]digo del cup[oó]n/i).first();
    await expect(codeInput).toBeVisible();
    await codeInput.fill(code);

    const promoSelect = page.getByLabel(/promoci[oó]n asociada/i).first();
    await expect(promoSelect).toBeVisible();
    await promoSelect.click();
    const promoOpt = page.getByRole("option", { name: promoName, exact: true }).first();
    await expect(promoOpt).toBeVisible();
    await promoOpt.click();

    const statusSelect = page.getByLabel(/estado inicial/i).first();
    await expect(statusSelect).toBeVisible();
    await statusSelect.click();
    const activeOpt = page.getByRole("option", { name: "Activo", exact: true }).first();
    await expect(activeOpt).toBeVisible();
    await activeOpt.click();

    const restoreRadio = page.getByRole("radio", { name: "Restaurar uso al cancelar" }).first();
    await expect(restoreRadio).toBeVisible();
    await restoreRadio.check();

    const submitBtn = page.getByRole("button", { name: "Crear cupón", exact: true }).first();
    await expect(submitBtn).toBeEnabled();
    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname.startsWith("/api/v1/cupones"),
      ),
      submitBtn.click(),
    ]);
    expect([200, 201]).toContain(createRes.status());

    await reloadVerifySameSession(page);
    const verifyCouponRes = await request.get(
      `${env.gatewayUrl}/api/v1/cupones?codigo=${encodeURIComponent(code)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(verifyCouponRes.status()).toBe(200);
    const couponListDto = (await verifyCouponRes.json()) as {
      items?: Array<{
        codigo?: string;
        promocionId?: string;
        estado?: string;
        politicaCancelacion?: string;
      }>;
    };
    const foundCoupon = (couponListDto.items ?? []).find((c) => c.codigo === code);
    expect(foundCoupon).toBeTruthy();
    expect(foundCoupon?.promocionId).toBe(promoDto.promotionId);
    expect(foundCoupon?.estado).toBe("ACTIVO");
    expect(foundCoupon?.politicaCancelacion).toBe("RESTAURAR_EN_CANCELACION");
  });

  test("6. Inventory: persistir umbral y recepción de traslado desde React y acreditar el saldo de destino", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const transferId = randomUUID();
    const targetLocationId = randomUUID();
    const sku = `E2E-TRASLADO-${transferId.slice(0, 8)}`;
    const code = `E2E-${targetLocationId.slice(0, 8)}`;
    const location = await request.post(`${env.g5SeedOrigin}/__test/inventory-store-location`, {
      data: { locationId: targetLocationId, code },
    });
    expect(location.status()).toBe(201);
    const transfer = await request.post(`${env.g5SeedOrigin}/__test/inventory-transfer`, {
      data: { trasladoId: transferId, sku, targetLocationId },
    });
    expect(transfer.status()).toBe(201);

    const [stockRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.startsWith("/api/v1/inventario"),
      ),
      navigateViaSpa(page, "/inventario"),
    ]);
    expect(stockRes.status()).toBe(200);

    const [thresholdRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/v1/inventario/umbrales",
      ),
      navigateViaSubLink(page, "/inventario/umbrales"),
    ]);
    expect(thresholdRes.status()).toBe(200);

    const thresholdInput = page.getByLabel('Umbral global de stock bajo', { exact: true });
    await expect(thresholdInput).toBeVisible();
    await thresholdInput.fill("12");

    const saveBtn = page.getByRole("button", { name: /guardar|actualizar/i }).first();
    await expect(saveBtn).toBeVisible();
    const [putRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "PUT" &&
          new URL(res.url()).pathname === "/api/v1/inventario/umbrales/global",
      ),
      saveBtn.click(),
    ]);
    expect([200, 204]).toContain(putRes.status());

    await reloadVerifySameSession(page);
    await navigateViaSpa(page, "/inventario");
    const [afterReload] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/v1/inventario/umbrales",
      ),
      navigateViaSubLink(page, "/inventario/umbrales"),
    ]);
    expect(afterReload.status()).toBe(200);
    await expect(page.getByLabel('Umbral global de stock bajo', { exact: true })).toHaveValue("12");

    await navigateViaSpa(page, "/inventario/traslados");
    const row = page.getByRole("row").filter({ hasText: sku });
    await expect(row).toContainText(`Tienda Cert ${code}`);
    await row.getByRole("button", { name: /Recepcionar traslado/ }).click();
    const dialog = page.getByRole("dialog", { name: /Registrar recepción/ });
    await dialog.getByRole("textbox", { name: "Cantidad recibida físicamente" }).fill("5");
    const [reception] = await Promise.all([
      page.waitForResponse((response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === `/api/v1/inventario/traslados/${transferId}/recepciones`,
      ),
      dialog.getByRole("button", { name: "Confirmar recepción" }).click(),
    ]);
    expect(reception.ok()).toBe(true);
    await expect(row.getByText("Completado", { exact: true })).toBeVisible();
    await reloadVerifySameSession(page);
    await expect(row.getByText("Completado", { exact: true })).toBeVisible();

    const persisted = await request.post(`${env.g5SeedOrigin}/__test/pg-query`, {
      data: { sql: `SELECT t.estado AS estado, t.quantity_received::int AS recibidas, s.on_hand::int AS saldo
        FROM inventory.traslados t JOIN inventory.stock_balance s
          ON s.sku_id = t.sku_id AND s.location_id = t.target_location_id
        WHERE t.id = '${transferId}'` },
    });
    expect(persisted.ok()).toBe(true);
    expect((await persisted.json()).rows).toEqual([{ estado: "COMPLETADO", recibidas: 5, saldo: 5 }]);
  });

  test("7. Combos: preprovisionar dos SKU activos con precios, crear combo via SPA con componentes y precioCombo, recargar y verificar composición", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const headers = {
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Content-Type": "application/json",
    };
    const catSlug = `cat-cmb-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers,
      data: { nombre: `Cat Combo ${catSlug}`, slugConfirmado: catSlug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const catDto = (await catRes.json()) as { categoriaId: string };
    expect(catDto.categoriaId).toBeTruthy();
    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() },
      multipart: {
        nombre: `Marca Combo ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const brandDto = (await brandRes.json()) as { marcaId: string };
    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers,
      data: { nombre: `Tipo Combo ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const typeDto = (await typeRes.json()) as { tipoProductoId: string };

    const sku1 = `SKU-C1-${randomUUID().slice(0, 6).toUpperCase()}`;
    const sku2 = `SKU-C2-${randomUUID().slice(0, 6).toUpperCase()}`;
    const prod1 = randomUUID();
    const prod2 = randomUUID();
    for (const [productId, skuBase] of [
      [prod1, sku1],
      [prod2, sku2],
    ] as const) {
      const seedRes = await request.post(`${env.g5SeedOrigin}/__test/catalog-active-product`, {
        data: {
          productId,
          skuBase,
          categoriaId: catDto.categoriaId,
          marcaId: brandDto.marcaId,
          tipoProductoId: typeDto.tipoProductoId,
        },
      });
      expect(seedRes.status()).toBe(201);
      const priceRes = await request.patch(
        `${env.gatewayUrl}/api/v1/precios/productos/${encodeURIComponent(productId)}`,
        {
          headers: { ...headers, "Idempotency-Key": randomUUID() },
          data: {
            accionPrecioOferta: "CONSERVAR",
            priceVersion: 0,
            precioRegular: 100,
            moneda: "PEN",
            motivoCambio: "COMBO_E2E_SEED",
          },
        },
      );
      expect(priceRes.status()).toBe(200);
    }

    const comboName = `ComboE2E-${randomUUID().slice(0, 6)}`;
    const [listRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.startsWith("/api/v1/combos"),
      ),
      navigateViaSpa(page, "/combos"),
    ]);
    expect(listRes.status()).toBe(200);

    await navigateViaSubLink(page, "/combos/nuevo");
    await page.getByRole('textbox', { name: /^Nombre/ }).fill(comboName);

    const productSelector = page.getByLabel("Producto", { exact: true }).first();
    const addComponentBtn = page.getByRole("button", { name: "Agregar componente", exact: true });
    for (const skuItem of [sku1, sku2]) {
      await expect(productSelector).toBeVisible();
      await productSelector.click();
      await productSelector.fill(skuItem);
      const option = page.getByRole("option", { name: new RegExp(skuItem, "i") }).first();
      await expect(option).toBeVisible();
      await option.click();
      await expect(addComponentBtn).toBeEnabled();
      await addComponentBtn.click();
    }

    await expect(page.getByText(sku1, { exact: true })).toBeVisible();
    await expect(page.getByText(sku2, { exact: true })).toBeVisible();

    const comboPriceInput = page.getByLabel("Precio del combo (PEN)", { exact: true }).first();
    await expect(comboPriceInput).toBeVisible();
    await comboPriceInput.fill("180.00");

    await expect(page.getByText("Precio con beneficio económico")).toBeVisible();
    const submitBtn = page.getByRole("button", { name: "Crear combo", exact: true }).first();
    await expect(submitBtn).toBeEnabled();
    const [createRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/v1/combos/administracion",
      ),
      submitBtn.click(),
    ]);
    expect([200, 201]).toContain(createRes.status());
    const comboDto = (await createRes.json()) as { combo_id: string };
    expect(comboDto.combo_id).toBeTruthy();

    await reloadVerifySameSession(page);
    await navigateViaSpa(page, "/combos");
    const [detailRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === `/api/v1/combos/${comboDto.combo_id}`,
      ),
      navigateViaSubLink(page, `/combos/${comboDto.combo_id}`),
    ]);
    expect(detailRes.status()).toBe(200);
    const detailDto = (await detailRes.json()) as {
      combo_id: string;
      components: Array<{ sku: string; quantity: number }>;
    };
    expect(detailDto.combo_id).toBe(comboDto.combo_id);
    expect(detailDto.components).toEqual(expect.arrayContaining([
      { sku: sku1, quantity: 1 }, { sku: sku2, quantity: 1 },
    ]));
    await expect(page.getByRole('heading', { name: comboName, exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Editar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Editar combo" })).toBeVisible();
    const amendedName = comboName + " revisado";
    await page.getByRole("textbox", { name: "Nombre", exact: true }).fill(amendedName);
    const [updateRes] = await Promise.all([
      page.waitForResponse(res => res.request().method() === "PATCH" &&
        new URL(res.url()).pathname.includes(comboDto.combo_id)),
      page.getByRole("button", { name: "Guardar cambios" }).click(),
    ]);
    expect(updateRes.status()).toBe(200);
    await expect(page.getByRole("heading", { name: amendedName, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Desactivar combo" }).click();
    const confirm = page.getByRole("dialog", { name: "Desactivar combo" });
    await confirm.getByRole("button", { name: "Desactivar combo" }).click();
    await expect(page.getByText("INACTIVO", { exact: true }).first()).toBeVisible();
    const inactive = await request.get(`${env.gatewayUrl}/api/v1/combos/${comboDto.combo_id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(inactive.status()).toBe(200);
    expect(await inactive.json()).toMatchObject({ combo_id: comboDto.combo_id, status: "INACTIVO" });
  });

  test("8a. Bulk (admisión HTTP): descargar plantilla CSV V2, preparar maestros reales de Taxonomy, subir lote válido y verificar 202 QUEUED y persistencia inicial", async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const headers = {
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Content-Type": "application/json",
    };

    const catSlug = `cat-blk-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers,
      data: { nombre: `Cat Bulk ${catSlug}`, slugConfirmado: catSlug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const catDto = (await catRes.json()) as { categoriaId: string };
    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() },
      multipart: {
        nombre: `Marca Bulk ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const brandDto = (await brandRes.json()) as { marcaId: string };
    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers,
      data: { nombre: `Tipo Bulk ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const typeDto = (await typeRes.json()) as { tipoProductoId: string };

    await navigateViaSpa(page, "/carga-masiva/descargas");
    const templateBtn = page.getByRole("button", { name: /plantilla|csv/i }).first();
    await expect(templateBtn).toBeVisible();
    const [templateRes, templateDownload] = await Promise.all([
      page.waitForResponse((res) =>
        new URL(res.url()).pathname.startsWith("/api/v1/carga-masiva/productos/plantilla"),
      ),
      page.waitForEvent('download'),
      templateBtn.click(),
    ]);
    expect(templateRes.status()).toBe(200);
    expect(templateRes.headers()["content-type"]).toContain("text/csv");
    const templatePath = await templateDownload.path();
    expect(templatePath).not.toBeNull();
    const templateCsvText = readFileSync(templatePath!, 'utf8');
    const templateHeaderLine = templateCsvText.replace(/^\uFEFF/, "").split(/\r?\n/)[0]?.trim();
    const expectedV2Headers =
      "operacion,producto_id,catalog_version,sku_base,sku_variante,nombre,descripcion,categoria_id,marca_id,tipo_producto_id,tiene_variantes,precio_regular,atributos_producto,atributos_variante,imagen_url,stock_inicial";
    expect(templateHeaderLine).toBe(expectedV2Headers);

    await navigateViaSpa(page, "/carga-masiva");
    const fileInput = page.locator('input[type="file"]').first();
    await expect(fileInput).toBeAttached();
    const bulkRow = [
      "ALTA",
      "",
      "",
      `BULK-E2E-${randomUUID().slice(0, 6).toUpperCase()}`,
      "",
      "Producto Bulk E2E",
      "Descripcion valida para carga masiva V2",
      catDto.categoriaId,
      brandDto.marcaId,
      typeDto.tipoProductoId,
      "false",
      "25.00",
      "[]",
      "",
      "https://example.test/bulk-e2e.png",
      "10",
    ].join(",");
    const csvContent = `${templateHeaderLine}\r\n${bulkRow}\r\n`;
    await fileInput.setInputFiles({
      name: "lote-admision-e2e.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csvContent, "utf8"),
    });
    await page.getByRole('button', { name: 'Continuar a revisión', exact: true }).click();
    const uploadBtn = page.getByRole('button', { name: 'Confirmar importación', exact: true }).first();
    await expect(uploadBtn).toBeVisible();
    const [importRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/v1/carga-masiva/productos/importaciones",
      ),
      uploadBtn.click(),
    ]);
    expect(importRes.status()).toBe(202);
    const batchDto = (await importRes.json()) as { batch_id?: string; status?: string };
    expect(batchDto.batch_id).toBeTruthy();
    expect(batchDto.status).toBe("QUEUED");

    const initialRes = await request.get(
      `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones/${encodeURIComponent(batchDto.batch_id!)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(initialRes.status()).toBe(200);
    const initialSnap = (await initialRes.json()) as {
      batch_id?: string;
      status?: string;
      total_rows?: number;
      rows?: Array<{ row_id?: string; status?: string }>;
    };
    expect(initialSnap.batch_id).toBe(batchDto.batch_id);
    expect(["QUEUED", "PROCESSING", "COMPLETED"]).toContain(initialSnap.status);
    expect(initialSnap.total_rows).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(initialSnap.rows)).toBe(true);
    expect((initialSnap.rows ?? []).length).toBeGreaterThanOrEqual(1);
  });

  for (const format of ["CSV", "XLSX"] as const) test(`8b. Bulk ${format} termina en COMPLETED con datos en los tres dominios`, async ({
    page,
    request,
  }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const headers = {
      Authorization: `Bearer ${token}`,
      "X-Correlation-Id": randomUUID(),
      "Content-Type": "application/json",
    };

    const catSlug = `cat-blk8b-${randomUUID().slice(0, 6)}`;
    const catRes = await request.post(`${env.gatewayUrl}/api/v1/categorias`, {
      headers,
      data: { nombre: `Cat Bulk 8b ${catSlug}`, slugConfirmado: catSlug, categoriaPadreId: null },
    });
    expect([200, 201]).toContain(catRes.status());
    const catDto = (await catRes.json()) as { categoriaId: string };
    const logoPath = resolve(
      process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
      "apps/taxonomy-svc/test/fixtures/logo.png",
    );
    const brandRes = await request.post(`${env.gatewayUrl}/api/v1/marcas`, {
      headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() },
      multipart: {
        nombre: `Marca Bulk 8b ${randomUUID().slice(0, 6)}`,
        logo: { name: "logo.png", mimeType: "image/png", buffer: readFileSync(logoPath) },
      },
    });
    expect([200, 201]).toContain(brandRes.status());
    const brandDto = (await brandRes.json()) as { marcaId: string };
    const typeRes = await request.post(`${env.gatewayUrl}/api/v1/tipos-producto`, {
      headers,
      data: { nombre: `Tipo Bulk 8b ${randomUUID().slice(0, 6)}` },
    });
    expect([200, 201]).toContain(typeRes.status());
    const typeDto = (await typeRes.json()) as { tipoProductoId: string };

    const uploadImageRes = await request.post(
      `${env.gatewayUrl}/api/v1/productos/imagenes`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Correlation-Id": randomUUID(),
          "Idempotency-Key": `bulk8b-${randomUUID()}`,
        },
        multipart: {
          archivo: {
            name: "logo.png",
            mimeType: "image/png",
            buffer: readFileSync(logoPath),
          },
        },
      },
    );
    expect(uploadImageRes.status()).toBe(201);
    const uploadedImage = (await uploadImageRes.json()) as {
      imageId: string;
      url: string;
      verified: boolean;
    };
    expect(uploadedImage.imageId).toBeTruthy();
    expect(uploadedImage.verified).toBe(true);
    const managedImageUrl = uploadedImage.url;

    const v2Headers =
      "operacion,producto_id,catalog_version,sku_base,sku_variante,nombre,descripcion,categoria_id,marca_id,tipo_producto_id,tiene_variantes,precio_regular,atributos_producto,atributos_variante,imagen_url,stock_inicial";
    const sku = "BULK-E2E-INT-" + randomUUID().slice(0, 6).toUpperCase();
    const integralRow = [
      "ALTA",
      "",
      "",
      sku,
      "",
      "Prod Bulk Integral",
      "Descripcion valida para procesamiento integral V2",
      catDto.categoriaId,
      brandDto.marcaId,
      typeDto.tipoProductoId,
      "false",
      "25.00",
      "[]",
      "",
      managedImageUrl,
      "10",
    ];
    const file = format === "CSV"
      ? { name: "lote-integral.csv", mimeType: "text/csv", buffer: Buffer.from(v2Headers + "\r\n" + integralRow.join(",") + "\r\n") }
      : await (async () => {
          const mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
          await navigateViaSpa(page, "/carga-masiva/descargas");
          await page.getByRole("radio", { name: "XLSX", exact: true }).check();
          const [template, download] = await Promise.all([
            page.waitForResponse(response => response.url().endsWith("/plantilla?formato=XLSX&tipo=ejemplo")),
            page.waitForEvent("download"),
            page.getByRole("button", { name: "Descargar XLSX", exact: true }).click(),
          ]);
          expect(template.status()).toBe(200);
          expect(template.headers()["content-type"]).toContain(mimeType);
          expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
          const downloaded = await download.path();
          expect(downloaded).not.toBeNull();
          expect(readFileSync(downloaded!).subarray(0, 4).toString("hex")).toBe("504b0304");
          const workbook = resolve(
            process.env.G6_BACKEND_ROOT ?? resolve(process.cwd(), "../backend"),
            "dist/apps/bulk-svc/domain/bulk-template-v2.js",
          );
          const { createBulkTemplateXlsx } = await import(pathToFileURL(workbook).href) as {
            createBulkTemplateXlsx(rows: readonly (readonly string[])[]): Buffer;
          };
          return { name: "lote-integral.xlsx", mimeType, buffer: createBulkTemplateXlsx([integralRow]) };
        })();
    await navigateViaSpa(page, "/carga-masiva");
    await page.locator('input[type="file"]').first().setInputFiles(file);
    await page.getByRole('button', { name: 'Continuar a revisión', exact: true }).click();
    const uploadBtn = page.getByRole('button', { name: 'Confirmar importación', exact: true }).first();
    await expect(uploadBtn).toBeVisible();
    const [importRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/v1/carga-masiva/productos/importaciones",
      ),
      uploadBtn.click(),
    ]);
    expect(importRes.status()).toBe(202);
    const batchDto = (await importRes.json()) as { batch_id?: string; status?: string };
    expect(batchDto.batch_id).toBeTruthy();
    expect(batchDto.status).toBe("QUEUED");

    let batchSnapshot: {
      batch_id?: string;
      status?: string;
      total_rows?: number;
      completed_rows?: number;
      failed_rows?: number;
      needs_reconciliation?: boolean;
      rows?: Array<{ row_id?: string; status?: string }>;
    } = {};
    // Same 40s asynchronous budget as certify-158-endpoints.mjs. Pricing's
    // relay publishes one durable delivery per second; the preceding admission
    // can leave six deliveries queued before this batch's R14 result.
    const observationStart = Date.now();
    const observationDeadline = observationStart + 40_000;
    while (Date.now() < observationDeadline) {
      const pollRes = await request.get(
        `${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones/${encodeURIComponent(batchDto.batch_id!)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(pollRes.status()).toBe(200);
      batchSnapshot = (await pollRes.json()) as typeof batchSnapshot;
      if (batchSnapshot.status === "COMPLETED" || batchSnapshot.status === "FAILED_GENERAL") {
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    console.log('Bulk terminal observation', { elapsedMs: Date.now() - observationStart, status: batchSnapshot.status });
    expect(batchSnapshot.batch_id).toBe(batchDto.batch_id);
    if (batchSnapshot.status !== 'COMPLETED') {
      const diagnostics = await request.post(`${env.g5SeedOrigin}/__test/pg-query`, {
        data: { sql: `SELECT o.event_name, d.destination, d.sent_at, d.next_attempt_at, d.last_error FROM pricing.outbox o JOIN pricing.outbox_delivery d USING(message_id) WHERE o.payload::text LIKE '%${batchDto.batch_id}%'` },
      });
      console.error('Bulk Pricing delivery diagnostic', await diagnostics.text());
      const brokerResponse = await request.get(`${env.isolatedBusUrl}/__test/broker-evidence`);
      const broker = await brokerResponse.json();
      console.error('Bulk broker diagnostic', JSON.stringify(broker.evidence.filter(
        (event: { queue: string }) => ['g6.pricing.from.bulk', 'g6.bulk.from.pricing'].includes(event.queue),
      )));
    }
    expect(batchSnapshot.status).toBe("COMPLETED");
    expect(batchSnapshot.total_rows).toBeGreaterThanOrEqual(1);
    expect(batchSnapshot.completed_rows).toBe(batchSnapshot.total_rows);
    expect(batchSnapshot.failed_rows).toBe(0);
    expect(batchSnapshot.needs_reconciliation).toBe(false);
    expect(Array.isArray(batchSnapshot.rows)).toBe(true);
    expect((batchSnapshot.rows ?? []).length).toBe(batchSnapshot.total_rows);
    expect(batchSnapshot.rows?.[0]?.status).toBe("COMPLETED");
    const persisted = await request.post(`${env.g5SeedOrigin}/__test/pg-query`, {
      data: { sql: `SELECT
        (SELECT count(*)::int FROM catalog.products WHERE sku_base = '${sku}') AS products,
        (SELECT count(*)::int FROM pricing.prices p JOIN pricing.price_validities v ON v.price_id = p.id
          WHERE p.sku = '${sku}' AND v.precio_regular = 25.00 AND NOT v.is_cancelled) AS prices,
        (SELECT coalesce(sum(on_hand), 0)::int FROM inventory.stock_balance WHERE sku_id = '${sku}') AS on_hand` },
    });
    expect(persisted.ok()).toBe(true);
    expect((await persisted.json()).rows).toEqual([{ products: 1, prices: 1, on_hand: 10 }]);
  });

  test("8c. Bulk rechaza un CSV inválido antes del POST y en el Gateway", async ({ page, request }) => {
    const env = assertRealStackPreflight();
    await navigateViaSpa(page, "/carga-masiva");
    let posts = 0;
    page.on("request", outgoing => {
      if (outgoing.method() === "POST" && outgoing.url().endsWith("/carga-masiva/productos/importaciones")) posts++;
    });
    const invalid = Buffer.from("columna_invalida\r\nvalor_invalido\r\n");
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "lote-invalido-e2e.csv", mimeType: "text/csv", buffer: invalid,
    });
    await expect(page.getByText(/El encabezado no corresponde a la plantilla v2/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Continuar a revisión", exact: true })).toBeDisabled();
    expect(posts).toBe(0);

    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const response = await request.post(`${env.gatewayUrl}/api/v1/carga-masiva/productos/importaciones`, {
      headers: { Authorization: `Bearer ${token}`, "X-Correlation-Id": randomUUID() },
      multipart: {
        template_version: "2",
        archivo: { name: "lote-invalido-e2e.csv", mimeType: "text/csv", buffer: invalid },
      },
    });
    expect([400, 422]).toContain(response.status());
  });

});
