import { test, expect, type Page } from "@playwright/test";
import { findInventoryAlert } from "./support/inventoryAlerts";

test("Control de stock recupera la misma entrada inicial tras recargar", async ({ page }) => {
  const sku = "ALT-RUN-41-BLU";
  const movementId = "1e5d1f42-d40b-4ee1-9b89-c6a5bd3a095c";
  const fixture = "/tests/harness/inventory-adapter.html?stock-initial=1&path=";
  const attempts: { key: string; body: Record<string, unknown> }[] = [];
  await page.route("**/api/v1/inventario/administracion/stock-inicial", async route => {
    const request = route.request();
    expect(request.method()).toBe("POST");
    const key = await request.headerValue("Idempotency-Key");
    const body = request.postDataJSON() as Record<string, unknown>;
    expect(key).toBe(body.operation_id);
    attempts.push({ key: key!, body });
    if (attempts.length === 1) return route.abort();
    await route.fulfill({ json: {
      operation_id: key, movement_id: movementId, source_ref: body.source_ref,
      sku: body.sku, location_id: "9129b578-631e-1735-8427-b683fb524380",
      on_hand: 10, available: 10, reserved: 0, blocked: 0, stock_version: 1,
    } });
  });

  await page.goto(fixture + "/inventario");
  await page.getByRole("textbox", { name: "Buscar por SKU exacto" }).fill(sku);
  await page.getByRole("button", { name: "Consultar SKU borrador en Catálogo" }).click();
  await expect(page.getByText("Producto de entrada. SKU preparado en Inventario.")).toBeVisible();
  const confirm = page.getByRole("button", { name: "Confirmar stock inicial" });
  const quantity = page.getByLabel("Cantidad inicial");
  const reference = page.getByLabel("Referencia de entrada");
  await expect(confirm).toBeDisabled();
  await quantity.fill("10");
  await expect(confirm).toBeDisabled();
  await reference.fill("Guía de entrada 001");
  await confirm.click();
  await expect(page.getByText("No se confirmó el stock inicial.", { exact: false })).toBeVisible();
  const stockUrl = new URL(page.url());
  await page.goto(fixture + encodeURIComponent(stockUrl.pathname + stockUrl.search));
  await expect(quantity).toHaveValue("10");
  await expect(reference).toHaveValue("Guía de entrada 001");
  await expect(page.getByText("Producto de entrada. SKU preparado en Inventario.")).toHaveCount(0);
  await expect(quantity).toBeDisabled();
  await expect(reference).toBeDisabled();
  await page.getByRole("button", { name: "Repetir el mismo intento" }).click();
  await expect(page.getByText("Stock inicial registrado en ALM-LURIN.", { exact: true })).toBeVisible();
  await expect(page.getByText(`Movimiento ${movementId}`, { exact: true })).toBeVisible();
  await expect(confirm).toHaveCount(0);
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  const confirmedAttempt = attempts[1]!;
  expect(confirmedAttempt.body).toEqual({
    operation_id: confirmedAttempt.key, product_id: "346db615-17e7-428b-8478-d69951e374d9",
    sku, quantity: 10, source_ref: "Guía de entrada 001",
  });
  await page.goto(fixture + encodeURIComponent(stockUrl.pathname + stockUrl.search));
  await expect(page.getByRole("button", { name: "Repetir el mismo intento" })).toHaveCount(0);
});

async function setAuditFlag(
  page: Page,
  flag: "failRead" | "failReceive" | "empty",
  value: boolean,
): Promise<void> {
  await page.evaluate(
    ({ flag, value }) => {
      const audit = (
        window as unknown as { inventoryAudit: Record<string, boolean> }
      ).inventoryAudit;
      audit[flag] = value;
    },
    { flag, value },
  );
}

test("Umbrales conservan un negativo visible, restauran el valor y solo escriben el cero explícito", async ({ page }) => {
  const route = "/tests/harness/inventory-adapter.html?path=/inventario/umbrales";
  await page.goto(route);
  const global = page.getByLabel("Umbral global de stock bajo", { exact: true });
  const sku = page.getByLabel("Umbral específico por SKU", { exact: true });
  const saveGlobal = page.getByRole("button", { name: "Guardar umbral global" });
  const saveSku = page.getByRole("button", { name: "Aplicar a SKU" });
  const writes = () => page.evaluate(() =>
    window.inventoryAudit.calls.filter(({ operation }) => /update(Global|Sku)Threshold/.test(operation)));
  const selectSku = async () => {
    const select = page.getByRole("combobox", { name: "Seleccionar SKU para umbral" });
    if (!(await select.inputValue()).startsWith("ALT-RUN-41-BLU")) {
      await select.click();
      await page.getByRole("option", { name: /^ALT-RUN-41-BLU/ }).click();
    }
    await expect(sku).toBeEnabled();
  };
  await expect(global).toBeVisible();
  await selectSku();
  const savedGlobal = await global.inputValue();
  const savedSku = await sku.inputValue();
  for (const [input, save] of [[global, saveGlobal], [sku, saveSku]] as const) {
    await input.fill("-5");
    await input.blur();
    await expect(input).toHaveValue("-5");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(save).toBeDisabled();
  }
  expect(await writes()).toEqual([]);

  await global.fill(savedGlobal);
  await sku.fill(savedSku);
  await page.getByRole("link", { name: "Volver a Control de stock" }).click();
  await expect(page).toHaveURL(/\/inventario$/);
  await expect(page.getByRole("dialog", { name: "Cambios sin guardar" })).toHaveCount(0);

  await page.goto(route);
  await global.fill("0");
  await saveGlobal.click();
  await expect(page.getByText("Umbral global actualizado correctamente.")).toBeVisible();
  await selectSku();
  await sku.fill("0");
  await saveSku.click();
  await expect(page.getByText("Umbral para SKU ALT-RUN-41-BLU actualizado correctamente.")).toBeVisible();
  expect(await writes()).toEqual([
    { operation: "updateGlobalThreshold", args: 0 },
    { operation: "updateSkuThreshold", args: { sku: "ALT-RUN-41-BLU", threshold: 0 } },
  ]);
});

test("Control de stock recupera el filtro de ubicación sin perder la búsqueda", async ({ page }) => {
  await page.goto(
    "/tests/harness/inventory-adapter.html?path=/inventario&fail-locations=1&fail-categories=1&fail-brands=1",
    { waitUntil: "commit" },
  );
  const notice = page.getByText("No se pudo cargar el filtro de ubicación", { exact: true });
  const search = page.getByRole("textbox", { name: "Buscar SKU o producto" });
  const table = page.getByRole("table", { name: "Tabla de inventario por SKU y ubicación física" });
  await expect(notice).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Filtrar por estado" })).toBeEnabled();
  await search.fill("ALT-RUN-41-BLU");
  await expect(page).toHaveURL(/search=ALT-RUN-41-BLU/);
  await expect(table.getByRole("cell", { name: "ALT-RUN-41-BLU", exact: true })).toBeVisible();
  await expect(table.getByRole("cell", { name: "ALT-POL-M-RED", exact: true })).toHaveCount(0);

  await page.evaluate(() => { window.inventoryAudit.failLocations = false; });
  await page.getByRole("button", { name: "Reintentar filtros" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reintentar filtros" })).toHaveCount(0);
  await expect(search).toHaveValue("ALT-RUN-41-BLU");
  await page.getByRole("combobox", { name: "Filtrar por ubicación" }).click();
  await expect(page.getByRole("option", { name: "Tienda Cusco Imperial", exact: true })).toBeVisible();
});

test.describe("P2: Independencia de mocks con AlternateInventoryRepository", () => {
  test("Lectura de stock autoritativo desde repositorio alternativo (sin mocks)", async ({
    page,
  }) => {
    await page.goto("/tests/harness/inventory-adapter.html?path=/inventario");

    await expect(
      page.getByRole("heading", { name: "Control de stock y disponibilidad" }),
    ).toBeVisible();

    // Comprobar que se cargan los items del repositorio alternativo
    await expect(page.getByText("ALT-RUN-41-BLU")).toBeVisible();
    await expect(page.getByText("ALT-POL-M-RED")).toBeVisible();
    await expect(page.getByText("ALT-GOR-U-BLK", { exact: true })).toBeVisible();

    // Comprobar que NO contiene los datos de MockInventoryAdapter/fixtures
    await expect(page.getByText("ZAP-TRL-40-BLK")).toHaveCount(0);
  });

  test("Filtros de busqueda y estado funcionan sobre el repositorio alternativo", async ({
    page,
  }) => {
    await page.goto("/tests/harness/inventory-adapter.html?path=/inventario");

    const searchInput = page.getByRole("textbox", {
      name: "Buscar SKU o producto",
    });
    await searchInput.fill("Runner");

    await expect(page.getByText("ALT-RUN-41-BLU")).toBeVisible();
    await expect(page.getByText("ALT-POL-M-RED")).not.toBeVisible();
    await expect(page.getByText("ALT-GOR-U-BLK", { exact: true })).not.toBeVisible();

    await page.getByRole("button", { name: "Limpiar" }).click();
    await expect(page.getByText("ALT-POL-M-RED")).toBeVisible();
  });

  test("Resultados vacios renderizan estado amigable", async ({ page }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario&empty=1",
    );

    await expect(
      page.getByText("No se encontraron saldos de stock"),
    ).toBeVisible();
  });

  test("Manejo de errores del repositorio alternativo muestra reintento", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario&fail-read=1",
    );

    await expect(
      page.getByRole("button", { name: "Reintentar consulta" }),
    ).toBeVisible();
  });

  test("Recepcion de traslados acredita stock y refresca vistas", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario/traslados",
    );

    await expect(
      page.getByRole("heading", { name: "Traslados y recepciones de inventario" }),
    ).toBeVisible();

    await expect(page.getByText("TR-ALT-901")).toBeVisible();

    await page.getByRole("button", { name: "Recepcionar" }).first().click();

    const dialog = page.getByRole("dialog", { name: /Registrar recep/i });
    await expect(dialog).toBeVisible();

    const qtyInput = dialog.getByRole("textbox", {
      name: /Cantidad recibida/i,
    });
    await qtyInput.fill("20");

    await dialog
      .getByRole("button", { name: /Confirmar recep/i })
      .click();

    await expect(
      page.getByText("Operación completada"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Cerrado" }),
    ).toBeVisible();
  });

  test("Dashboard analitico procesa metricas y alertas con repositorio alternativo", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario/dashboard",
    );

    await expect(
      page.getByRole("heading", { name: "Dashboard analítico y alertas de stock" }),
    ).toBeVisible();

    // Verificar distribución y KPIs alternativos, sin tabla SKU duplicada.
    const distribution = page.getByRole("region", { name: "Distribución de stock por ubicación física" });
    await expect(distribution.getByRole("cell", { name: /Centro de Distribucion Arequipa/ })).toBeVisible();
    await expect(distribution.getByRole("cell", { name: /Tienda Cusco Imperial/ })).toBeVisible();
    await expect(page.getByLabel("Indicadores de inventario")).toBeVisible();
    await expect(page.getByRole("table", { name: "Existencias detalladas filtrables en almacenes y tiendas" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Ir a Control de stock", exact: true }).first()).toHaveAttribute("href", "/inventario");

    // Verificar alertas generadas dinamicamente
    await expect(
      page.getByRole("heading", { name: "Alertas operativas de inventario" }),
    ).toBeVisible();
    await expect(await findInventoryAlert(page, "Quiebre de stock: ALT-GOR-U-BLK", "críticas")).toBeVisible();
  });
});

test.describe("P1: Reintentos reales, idempotencia y estado del modal", () => {
  test("El reintento de stock vuelve a consultar sin cambiar los filtros", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario&fail-read=1",
    );

    await expect(
      page.getByRole("button", { name: "Reintentar consulta" }),
    ).toBeVisible();
    await expect(page.getByText("ALT-RUN-41-BLU")).toHaveCount(0);

    // El repositorio vuelve a responder y el usuario reintenta SIN tocar filtros.
    await setAuditFlag(page, "failRead", false);
    await page.getByRole("button", { name: "Reintentar consulta" }).click();

    await expect(page.getByText("ALT-RUN-41-BLU")).toBeVisible();
  });

  test("El reintento de traslados vuelve a consultar sin cambiar los filtros", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario/traslados&fail-read=1",
    );

    await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();

    await setAuditFlag(page, "failRead", false);
    await page.getByRole("button", { name: "Reintentar" }).click();

    await expect(page.getByText("TR-ALT-901")).toBeVisible();
  });

  test("El reintento del dashboard recarga KPIs, alertas y distribucion", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario/dashboard&fail-read=1",
    );

    await expect(
      page.getByText("No se pudieron cargar los indicadores"),
    ).toBeVisible();

    await setAuditFlag(page, "failRead", false);
    await page.getByRole("button", { name: "Reintentar" }).first().click();

    await expect(await findInventoryAlert(page, "Quiebre de stock: ALT-GOR-U-BLK", "críticas")).toBeVisible();
    if (await page.getByRole("dialog").isVisible()) await page.keyboard.press("Escape");
    const distribution = page.getByRole("region", { name: "Distribución de stock por ubicación física" });
    await expect(distribution.getByRole("cell", { name: /Centro de Distribucion Arequipa/ })).toBeVisible();
    await expect(
      page.getByLabel("Indicadores de inventario"),
    ).toBeVisible();
  });

  test("La identidad de recepcion cambia solo cuando cambia la intencion", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario/traslados&fail-receive=1",
    );

    await page.getByRole("button", { name: "Recepcionar" }).first().click();
    const dialog = page.getByRole("dialog", { name: /Registrar recep/i });
    const qty = dialog.getByRole("textbox", { name: /Cantidad recibida/i });
    const confirm = dialog.getByRole("button", { name: /Confirmar recep/i });

    // 1er intento (cantidad 5)
    await qty.fill("5");
    await confirm.click();
    await expect(
      dialog.getByText("No se pudo registrar la recepción"),
    ).toBeVisible();

    // Reintento identico: debe conservar operationId y receivedAt inmutables
    await page.waitForTimeout(20);
    await confirm.click();

    // Nueva intencion (cantidad 8): debe generar una identidad distinta
    await qty.fill("8");
    await confirm.click();

    const payloads = await page.evaluate(() => {
      const audit = (
        window as unknown as {
          inventoryAudit: {
            calls: {
              operation: string;
              args?: {
                operationId?: string;
                receivedAt?: string;
                quantityReceived?: number;
              };
            }[];
          };
        }
      ).inventoryAudit;
      return audit.calls
        .filter((call) => call.operation === "receiveTransfer")
        .map((call) => call.args);
    });

    expect(payloads).toHaveLength(3);
    expect(payloads[0]?.operationId).toBe(payloads[1]?.operationId); // mismo intent -> misma identidad
    expect(payloads[0]?.receivedAt).toBe(payloads[1]?.receivedAt); // TAC-P0-01: mismo timestamp en reintento
    expect(payloads[2]?.operationId).not.toBe(payloads[1]?.operationId); // intent distinto -> nueva identidad
  });

  test("El error de una recepcion previa se limpia al cerrar y reabrir el modal", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario/traslados&fail-receive=1",
    );

    await page.getByRole("button", { name: "Recepcionar" }).first().click();
    const dialog = page.getByRole("dialog", { name: /Registrar recep/i });
    await dialog.getByRole("textbox", { name: /Cantidad recibida/i }).fill("5");
    await dialog.getByRole("button", { name: /Confirmar recep/i }).click();

    await expect(
      dialog.getByText("No se pudo registrar la recepción"),
    ).toBeVisible();

    // Descartar el borrador fallido y reabrir una recepción limpia.
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Cambios sin guardar" }).getByRole("button", { name: "Descartar y salir" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Recepcionar" }).first().click();
    const reopened = page.getByRole("dialog", { name: /Registrar recep/i });
    await expect(reopened).toBeVisible();
    await expect(
      reopened.getByText("No se pudo registrar la recepción"),
    ).toHaveCount(0);
  });

  test("Las alertas por ubicacion conservan el locationId en el enlace al saldo", async ({
    page,
  }) => {
    await page.goto(
      "/tests/harness/inventory-adapter.html?path=/inventario/dashboard",
    );

    await expect(
      page.getByRole("heading", { name: "Alertas operativas de inventario" }),
    ).toBeVisible();

    const alert = await findInventoryAlert(page, "Quiebre de stock: ALT-GOR-U-BLK", "críticas");
    const detailLink = alert.getByRole("link", { name: "Ver detalle" });

    await expect(detailLink).toHaveAttribute("href", /search=ALT-GOR-U-BLK/);
    await expect(detailLink).toHaveAttribute("href", /locationId=ALT-LOC-02/);

    await detailLink.click();

    // La navegación es cliente: esperar a que el dashboard haya desmontado por
    // completo antes de consultar la tabla de stock (evita solapamiento).
    await expect(page).toHaveURL(/search=ALT-GOR-U-BLK/);
    await expect(page).toHaveURL(/locationId=ALT-LOC-02/);
    await expect(
      page.getByRole("heading", { name: "Dashboard analítico y alertas de stock" }),
    ).toHaveCount(0);
    await expect(page.getByRole("cell", { name: "ALT-GOR-U-BLK" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "ALT-RUN-41-BLU" })).toHaveCount(0);
  });
});
