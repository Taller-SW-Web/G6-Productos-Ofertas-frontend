import { expect, test } from "@playwright/test";
import { gotoPricingReview } from "./support/pricingReview";

declare global {
  interface Window {
    recordSearch(q: string): Promise<void>;
    releaseFilterOptions?: () => void;
    releaseInventoryPage?: () => void;
    filterOptionsRequested?: boolean;
  }
}

test("recepción conserva el borrador, enfoca la cantidad inválida y admite descartar sin escribir", async ({ page }) => {
  await page.goto("/inventario/traslados");
  const row = page.getByRole("row", { name: /TR-2026-091/ });
  const open = row.getByRole("button", { name: "Recepcionar" });
  await open.click();
  const editor = page.getByRole("dialog", { name: /Registrar recepción/ });
  const quantity = editor.getByLabel("Cantidad recibida físicamente");
  const original = await quantity.inputValue();
  await quantity.fill("");
  await editor.getByRole("button", { name: /^Confirmar recepción/ }).click();
  await expect(quantity).toBeFocused();
  await expect(editor.getByRole("button", { name: "Cantidad recibida", exact: true })).toBeVisible();
  await quantity.fill("1");
  await page.keyboard.press("Escape");
  const discard = page.getByRole("dialog", { name: "Cambios sin guardar" });
  await discard.getByRole("button", { name: "Seguir editando" }).click();
  await expect(quantity).toHaveValue("1");
  await quantity.fill(original);
  await editor.getByRole("button", { name: "Cancelar" }).click();
  await expect(editor).toBeHidden();
  await open.click();
  await quantity.fill("1");
  await editor.getByRole("button", { name: "Cancelar" }).click();
  await discard.getByRole("button", { name: "Descartar y salir" }).click();
  await open.click();
  await expect(quantity).toHaveValue(original);
});

test("dashboard recuerda el orden y favoritos válidos en la pestaña y permite restablecerlos", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  const personalize = page.getByRole("button", { name: "Personalizar panel" });
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  await personalize.focus();
  await page.keyboard.press("Enter");
  for (let step = 0; step < 3; step += 1) {
    await dialog.getByRole("button", { name: "Subir Traslados", exact: true }).click();
  }
  await dialog.getByLabel("Saldos", { exact: true }).uncheck();
  await dialog.getByLabel("Umbrales", { exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(personalize).toBeFocused();
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("g6:inventario:vista:v1")!));
  expect(stored).toEqual({
    version: 2,
    order: ["traslados", "saldos", "sku", "reservas"],
    hidden: ["saldos"],
    favorites: ["/inventario/umbrales"],
  });
  await page.reload();
  const grid = page.getByLabel("Indicadores de inventario");
  await expect(grid).toBeVisible();
  await expect(grid.locator(":scope > *").first()).toContainText("Traslados en tránsito");
  await expect(grid.getByText("Unidades disponibles", { exact: true })).toHaveCount(0);
  await page.getByRole("main").getByRole("link", { name: "Umbrales" }).click();
  await expect(page).toHaveURL(/inventario\/umbrales$/);
  await page.goBack();
  await personalize.click();
  await dialog.getByRole("button", { name: "Restablecer vista" }).click();
  await dialog.getByRole("button", { name: "Listo" }).click();
  await expect(grid.getByText("Unidades disponibles", { exact: true })).toBeVisible();
  await expect(grid.locator(":scope > *").first()).toContainText("Unidades disponibles");
  await expect(page.getByRole("main").getByRole("link", { name: "Umbrales" })).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem("g6:inventario:vista:v1", JSON.stringify({
    version: 2, order: ["saldos", "saldos", "desconocido"], hidden: [], favorites: ["https://example.invalid/privado"],
  })));
  await page.reload();
  await expect(personalize).toBeVisible();
  await expect(grid.locator(":scope > *")).toHaveCount(12);
  await expect(grid.locator(":scope > *").first()).toContainText("Unidades disponibles");
  await expect(page.locator('a[href*="example.invalid"]')).toHaveCount(0);
});

test("reordenar con teclado conserva el foco, anuncia la posición y respeta el orden al ocultar", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  const personalize = page.getByRole("button", { name: "Personalizar panel" });
  await personalize.click();
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  const upReservas = dialog.getByRole("button", { name: "Subir Riesgos y reservas", exact: true });
  await upReservas.focus();
  await page.keyboard.press("Enter");
  await expect(upReservas).toBeFocused();
  await expect(dialog.getByRole("status")).toContainText("Riesgos y reservas está ahora en la posición 2 de 4.");

  // Ocultar y volver a mostrar debe conservar la posición elegida.
  await dialog.getByLabel("Riesgos y reservas", { exact: true }).uncheck();
  await page.keyboard.press("Escape");
  await personalize.click();
  await dialog.getByLabel("Riesgos y reservas", { exact: true }).check();
  await dialog.getByRole("button", { name: "Listo" }).click();
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("g6:inventario:vista:v1")!));
  expect(stored.order).toEqual(["saldos", "reservas", "sku", "traslados"]);
});

test("mover un grupo hacia abajo conserva el foco y anuncia la posición", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  await page.getByRole("button", { name: "Personalizar panel" }).click();
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  const downSaldos = dialog.getByRole("button", { name: "Bajar Saldos", exact: true });
  await downSaldos.focus();
  await page.keyboard.press("Enter");
  await expect(downSaldos).toBeFocused();
  await expect(dialog.getByRole("status")).toContainText("Saldos está ahora en la posición 2 de 4.");
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("g6:inventario:vista:v1")!));
  expect(stored.order).toEqual(["sku", "saldos", "reservas", "traslados"]);
});

test("el foco pasa al botón opuesto al alcanzar los extremos del orden", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  await page.getByRole("button", { name: "Personalizar panel" }).click();
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  const upTraslados = dialog.getByRole("button", { name: "Subir Traslados", exact: true });
  const downTraslados = dialog.getByRole("button", { name: "Bajar Traslados", exact: true });

  for (let step = 0; step < 3; step += 1) await upTraslados.click();
  await expect(upTraslados).toBeDisabled();
  await expect(downTraslados).toBeFocused();

  for (let step = 0; step < 3; step += 1) await downTraslados.click();
  await expect(downTraslados).toBeDisabled();
  await expect(upTraslados).toBeFocused();
});

test("restablecer el orden se anuncia en la región de estado", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  await page.getByRole("button", { name: "Personalizar panel" }).click();
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  await dialog.getByRole("button", { name: "Bajar Saldos", exact: true }).click();
  await dialog.getByRole("button", { name: "Restablecer vista" }).click();
  await expect(dialog.getByRole("status")).toContainText("Vista restablecida al orden predeterminado.");
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("g6:inventario:vista:v1")!));
  expect(stored.order).toEqual(["saldos", "sku", "reservas", "traslados"]);
});

test("el panel de orden se opera en viewport estrecho sin desbordamiento horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/inventario/dashboard");
  await page.getByRole("button", { name: "Personalizar panel" }).click();
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  await expect(dialog.getByText("Orden de los grupos", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Subir Traslados", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("Traslados está ahora en la posición 3 de 4.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
});

test("recepción limpia el error obsoleto al editar la cantidad sin perder el borrador", async ({ page }) => {
  await page.goto("/inventario/traslados");
  const row = page.getByRole("row", { name: /TR-2026-091/ });
  await row.getByRole("button", { name: "Recepcionar" }).click();
  const editor = page.getByRole("dialog", { name: /Registrar recepción/ });
  const quantity = editor.getByLabel("Cantidad recibida físicamente");
  const note = editor.getByRole("textbox", { name: /Nota u observación de recepción/ });

  await note.fill("Empaque revisado en rampa");
  await quantity.fill("99");
  await editor.getByRole("button", { name: /^Confirmar recepción/ }).click();

  await expect(quantity).toBeFocused();
  await expect(quantity).toHaveAttribute("aria-invalid", "true");
  const describedBy = await quantity.getAttribute("aria-describedby");
  expect(describedBy).toBeTruthy();
  await expect(editor.getByRole("alert")).toContainText("Cantidad recibida");
  await expect(editor.locator(`#${describedBy!.split(/\s+/)[0]}`)).toContainText(
    /no puede ser mayor que la cantidad pendiente/,
  );

  // Corregir la cantidad debe retirar el feedback obsoleto conservando el borrador de la nota
  await quantity.fill("5");
  await expect(
    editor.getByRole("alert").filter({ hasText: "Cantidad recibida" }),
  ).toHaveCount(0);
  await expect(
    editor.getByRole("button", { name: "Cantidad recibida", exact: true }),
  ).toHaveCount(0);
  await expect(editor.locator(`#${describedBy!.split(/\s+/)[0]}`)).toHaveCount(0);
  await expect(quantity).not.toHaveAttribute("aria-invalid", "true");
  await expect(note).toHaveValue("Empaque revisado en rampa");
});

test("Pricing dirige el foco por teclado al control correcto y conserva asociaciones accesibles", async ({ page }) => {
  await gotoPricingReview(page, "/precios/editar?target=base");

  const regularInput = page.getByRole("textbox", { name: "Nuevo precio regular", exact: true });
  const offerAction = page.getByRole("radio", { name: "Establecer oferta", exact: true });
  const reasonInput = page.getByRole("textbox", { name: "Motivo del cambio", exact: true });

  await regularInput.fill("0");
  await offerAction.check();
  const offerInput = page.getByRole("textbox", { name: "Nuevo importe de oferta", exact: true });
  await offerInput.fill("0");
  await reasonInput.fill("");

  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();

  const summary = page.getByRole("alert");
  await expect(summary).toBeVisible();

  for (const [buttonName, control, errorText] of [
    ["Precio regular", regularInput, "El precio regular debe ser mayor que cero."],
    ["Oferta", offerInput, "La oferta debe ser positiva y menor que el precio regular. Revisa la acción de oferta."],
    ["Motivo", reasonInput, "Indica el motivo del cambio."],
  ] as const) {
    const jump = summary.getByRole("button", { name: buttonName, exact: true });
    await jump.focus();
    await page.keyboard.press("Enter");
    await expect(control).toBeFocused();
    await expect(control).toHaveAttribute("aria-invalid", "true");
    const errorId = await control.getAttribute("aria-describedby");
    expect(errorId).toBeTruthy();
    await expect(page.locator(`#${errorId!.split(/\s+/)[0]}`)).toContainText(errorText);
  }
});

test("Pricing limpia y recalcula errores al corregir campos dependientes y enfoca el radio de oferta", async ({ page }) => {
  await gotoPricingReview(page, "/precios/editar?target=base");

  const regularInput = page.getByRole("textbox", { name: "Nuevo precio regular", exact: true });
  const keepOfferRadio = page.getByRole("radio", { name: "Conservar oferta", exact: true });
  const setOfferRadio = page.getByRole("radio", { name: "Establecer oferta", exact: true });
  const reasonInput = page.getByRole("textbox", { name: "Motivo del cambio", exact: true });
  const saveButton = page.getByRole("button", { name: "Guardar cambios", exact: true });

  // Conservar oferta actual (219.90) con precio regular 100 provoca error dependiente sobre la acción de oferta
  await regularInput.fill("100");
  await reasonInput.fill("");
  await saveButton.click();

  const summary = page.getByRole("alert");
  await expect(summary).toBeVisible();

  // Al enviar, el foco aterriza en el grupo de radios (no en un radio interno)
  // y el grupo anuncia el error asociado al mensaje del resumen.
  const offerGroup = page.getByRole("group", {
    name: "Revisar acción para la oferta",
    exact: true,
  });
  await expect(offerGroup).toBeFocused();
  await expect(offerGroup).toHaveAttribute(
    "aria-describedby",
    "price-offer-error",
  );
  await expect(page.locator("#price-offer-error")).toContainText(
    "La oferta debe ser positiva y menor que el precio regular. Revisa la acción de oferta.",
  );

  const offerJump = summary.getByRole("button", { name: "Oferta", exact: true });
  await expect(offerJump).toBeVisible();
  await offerJump.focus();
  await page.keyboard.press("Enter");
  await expect(keepOfferRadio).toBeFocused();

  // Corregir el precio regular por encima de 219.90 limpia el error dependiente de Oferta sin reenviar
  await regularInput.fill("250.00");
  await expect(summary.getByRole("button", { name: "Oferta", exact: true })).toHaveCount(0);
  await expect(page.getByText("La oferta debe ser positiva y menor que el precio regular. Revisa la acción de oferta.")).toHaveCount(0);

  // Cambiar a Establecer oferta con 0 vuelve a mostrar error de oferta y corregirlo lo limpia en campo y resumen
  await setOfferRadio.check();
  const offerInput = page.getByRole("textbox", { name: "Nuevo importe de oferta", exact: true });
  await offerInput.fill("0");
  await saveButton.click();
  await expect(summary.getByRole("button", { name: "Oferta", exact: true })).toBeVisible();

  await offerInput.fill("200.00");
  await expect(summary.getByRole("button", { name: "Oferta", exact: true })).toHaveCount(0);
  await expect(offerInput).not.toHaveAttribute("aria-invalid", "true");

  // Completar motivo elimina por completo el resumen y preserva los valores válidos para guardar una sola vez
  await reasonInput.fill("Corrección verificada");
  await expect(summary).toHaveCount(0);
  await expect(regularInput).toHaveValue("250.00");
  await expect(offerInput).toHaveValue("200.00");

  await saveButton.click();
  const confirmDialog = page.getByRole("dialog", { name: "Confirmar cambio de precio" });
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Confirmar cambio de precio", exact: true }).click();
  await expect(page.getByText("Precio actualizado", { exact: true })).toBeVisible();
});

test("favorito hacia Traslados sin permiso G7 advierte dependencia y recupera explícitamente", async ({ page }) => {
  await page.goto("/tests/harness/inventory-adapter.html?path=/inventario/dashboard&api-admin=1&deny-transfers=1");
  const personalize = page.getByRole("button", { name: "Personalizar panel" });
  await personalize.click();
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  await expect(dialog.getByText(/tu sesión G7 valida los permisos efectivos al abrir cada vista/)).toBeVisible();
  await dialog
    .getByRole("group", { name: "Favoritos de acceso rápido" })
    .getByLabel("Traslados", { exact: true })
    .check();
  await dialog.getByRole("button", { name: "Listo" }).click();

  await page.getByRole("main").getByRole("link", { name: "Traslados", exact: true }).click();
  await expect(page).toHaveURL(/\/inventario\/traslados$/);
  await expect(page.getByText("Traslados sin permiso de lectura")).toBeVisible();
  await expect(page.getByText(/compruebe tu permiso de lectura de traslados/)).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Recepcionar" })).toHaveCount(0);

  await page.getByRole("link", { name: "Volver al Dashboard de Inventario" }).click();
  await expect(page).toHaveURL(/\/inventario\/dashboard$/);
});

test("restauración de filtros valida opciones vigentes, descarta obsoletos y limpia completamente", async ({ page }) => {
  await page.goto("/inventario/dashboard?category=categoria-obsoleta&brand=marca-fantasma&locationId=LOC-404&status=ESTADO_INVALIDO&search=Medias");

  await expect(page.getByRole("combobox", { name: "Filtrar por categoría" })).toHaveValue("Todas las categorías");
  await expect(page.getByRole("combobox", { name: "Filtrar por marca" })).toHaveValue("Todas las marcas");
  await expect(page.getByRole("combobox", { name: "Filtrar por ubicación" })).toHaveValue("Todas las ubicaciones");
  await expect(page.getByRole("combobox", { name: "Filtrar por estado" })).toHaveValue("Todos los estados");
  await expect(page.getByRole("textbox", { name: "Buscar en inventario" })).toHaveValue("Medias");

  await expect(page).not.toHaveURL(/category=|brand=|locationId=|status=/);
  await expect(page).toHaveURL(/search=Medias/);
  await expect(page.getByLabel("Indicadores de inventario")).toBeVisible();
  await expect(page.getByRole("region", { name: "Listado de alertas operativas" })).not.toHaveAttribute("aria-busy", "true");

  const categorySelect = page.getByRole("combobox", { name: "Filtrar por categoría" });
  await expect(categorySelect).toBeEnabled();
  await categorySelect.click();
  await page.getByRole("option", { name: "Calzado", exact: true }).click();
  await expect(page).toHaveURL(/category=CALZADO/);
  const locationSelect = page.getByRole("combobox", { name: "Filtrar por ubicación" });
  await expect(locationSelect).toBeEnabled();
  await locationSelect.click();
  await page.getByRole("option", { name: "Almacén Central Lima", exact: true }).click();
  await expect(page).toHaveURL(/locationId=/);
  await page.getByRole("button", { name: "Limpiar", exact: true }).click();

  await expect(page).toHaveURL(/\/inventario\/dashboard$/);
  await expect(page.getByRole("textbox", { name: "Buscar en inventario" })).toHaveValue("");

  // También en Control de stock se descartan parámetros obsoletos en URL
  await page.goto("/inventario?locationId=NO-EXISTE&status=RARO&search=MED-CP-U-BLK");
  await expect(page.getByRole("combobox", { name: "Filtrar por ubicación" })).toHaveValue("Todas las ubicaciones");
  await expect(page.getByRole("combobox", { name: "Filtrar por estado" })).toHaveValue("Todos los estados");
  await expect(page).not.toHaveURL(/locationId=|status=/);
  await expect(page.getByText("MED-CP-U-BLK")).toBeVisible();
});

test("no consulta el repositorio con filtros sin validar mientras cargan las opciones y reinicia pagina en Stock", async ({ page }) => {
  const dashboardPath = encodeURIComponent(
    "/inventario/dashboard?category=cat-invalida&brand=br-invalida&locationId=LOC-404&search=Alternate",
  );
  await page.goto(
    `/tests/harness/inventory-adapter.html?path=${dashboardPath}&defer-options=1`,
  );

  await expect.poll(async () => page.evaluate(() => window.filterOptionsRequested)).toBe(true);

  // Mientras las opciones siguen pendientes, NO deben haberse disparado consultas de datos con filtros inválidos
  const pendingCalls = await page.evaluate(() => window.inventoryAudit.calls);
  expect(
    pendingCalls.filter((c) =>
      ["getDashboardKpis", "getLocationDistribution", "getDashboardAlerts", "getStockItems"].includes(c.operation),
    ),
  ).toEqual([]);

  await page.evaluate(() => window.releaseFilterOptions?.());

  await expect(page).not.toHaveURL(/category=|brand=|locationId=/);
  await expect(page).toHaveURL(/search=Alternate/);
  await expect(page.getByLabel("Indicadores de inventario")).toBeVisible();

  const resolvedCalls = await page.evaluate(() => window.inventoryAudit.calls);
  const dataCalls = resolvedCalls.filter((c) =>
    ["getDashboardKpis", "getLocationDistribution", "getDashboardAlerts", "getStockItems"].includes(c.operation),
  );
  expect(dataCalls.length).toBeGreaterThan(0);
  for (const call of dataCalls) {
    const serialized = JSON.stringify(call.args ?? {});
    expect(serialized).not.toContain("cat-invalida");
    expect(serialized).not.toContain("br-invalida");
    expect(serialized).not.toContain("LOC-404");
  }

  // En Control de stock paginado, eliminar una ubicación inválida también debe reiniciar `pagina` a 1
  const stockPath = encodeURIComponent("/inventario?locationId=LOC-404&pagina=2");
  await page.goto(
    `/tests/harness/inventory-adapter.html?path=${stockPath}&stock-pagination=1&defer-options=1`,
  );
  await expect.poll(async () => page.evaluate(() => window.filterOptionsRequested)).toBe(true);

  const pendingStockCalls = await page.evaluate(() =>
    window.inventoryAudit.calls.filter((c) => c.operation === "getStockItems"),
  );
  expect(pendingStockCalls).toEqual([]);

  await page.evaluate(() => {
    window.releaseFilterOptions?.();
    window.releaseInventoryPage?.();
  });

  await expect(page).toHaveURL(/\/inventario$/);
  await expect(page.getByText("PAG-STOCK-1", { exact: true })).toBeVisible();
  await expect(page.getByText("PAG-STOCK-21", { exact: true })).toHaveCount(0);
});

test("skeleton frío del Dashboard reserva favoritos en viewport estrecho sin salto de geometría", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    sessionStorage.setItem(
      "g6:inventario:vista:v1",
      JSON.stringify({
        version: 1,
        first: "traslados",
        hidden: [],
        favorites: ["/inventario", "/inventario/umbrales"],
      }),
    );
  });

  let releaseModule!: () => void;
  const moduleGate = new Promise<void>((resolve) => {
    releaseModule = resolve;
  });
  await page.route(/\/InventoryDashboardPage\.tsx(?:\?.*)?$/, async (route) => {
    await moduleGate;
    await route.continue();
  });

  await page.goto("/productos", { waitUntil: "commit" });
  await expect(page.getByRole("heading", { name: "Gestión de productos" })).toBeVisible({ timeout: 25_000 });

  await page.getByRole("button", { name: "Abrir menú de navegación" }).click();
  await page.getByRole("navigation").getByRole("link", { name: "Dashboard analítico", exact: true }).click();

  const moduleLoading = page.locator('[data-inventory-route-loading="dashboard"]');
  await expect(moduleLoading).toBeVisible();
  // Debe reservar espacio tanto para los 2 favoritos como para Personalizar panel
  await expect(moduleLoading.getByText("Control de stock", { exact: true })).toBeVisible();
  await expect(moduleLoading.getByText("Umbrales", { exact: true })).toBeVisible();
  await expect(moduleLoading.getByText("Personalizar panel", { exact: true })).toBeVisible();
  const coldKpiY = (await page.getByRole("heading", { name: "Resumen de indicadores clave" }).boundingBox())!.y;

  releaseModule();
  await expect(moduleLoading).toHaveCount(0);
  const liveKpiY = (await page.getByRole("heading", { name: "Resumen de indicadores clave" }).boundingBox())!.y;
  expect(Math.abs(liveKpiY - coldKpiY)).toBeLessThanOrEqual(4);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("filtro sin coincidencias sobrevive a recarga y se limpia desde el panel", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  await page.getByRole("textbox", { name: "Buscar en inventario" }).fill("SKU-INEXISTENTE-H6");
  await expect(page).toHaveURL(/search=SKU-INEXISTENTE-H6/);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Buscar en inventario" })).toHaveValue("SKU-INEXISTENTE-H6");
  await page.getByRole("button", { name: "Limpiar", exact: true }).click();
  await expect(page).not.toHaveURL(/search=/);
  await expect(page.getByRole("textbox", { name: "Buscar en inventario" })).toHaveValue("");
  await expect(page.getByRole("table").last().getByRole("row").nth(1)).toBeVisible();
});

test("navegación estrecha y teclado conservan acceso al panel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/inventario/dashboard");
  const menu = page.getByRole("button", { name: "Abrir menú de navegación" });
  await menu.focus();
  await page.keyboard.press("Enter");
  const stock = page.getByRole("navigation").getByRole("link", { name: "Control de stock" });
  await expect(stock).toBeVisible();
  await stock.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Control de stock y disponibilidad");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("Catálogo consulta solo el texto final al escribir rápidamente", async ({ page }) => {
  const searches: string[] = [];
  await page.exposeFunction("recordSearch", (query: string) => searches.push(query));
  await page.addInitScript(() => window.addEventListener("catalog-test-list", event => {
    void window.recordSearch((event as CustomEvent<string>).detail);
  }));
  await page.goto("/tests/harness/catalog-adapter.html?navigation=1&path=/productos");
  const input = page.getByRole("textbox", { name: "Búsqueda" });
  await expect(input).toBeVisible();
  await page.clock.install();
  await input.pressSequentially("guante");
  await page.clock.fastForward(249);
  expect(searches.filter(Boolean)).toEqual([]);
  await page.clock.fastForward(1);
  await expect.poll(() => searches.filter(Boolean)).toEqual(["guante"]);
});

test("Traslados explica el permiso de lectura ante un 403 y conserva la navegación", async ({ page }) => {
  await page.goto("/tests/harness/inventory-adapter.html?path=/inventario/traslados&deny-transfers=1");
  await expect(page.getByText(/compruebe tu permiso de lectura de traslados/)).toBeVisible();
  await expect(page.getByText("Acceso denegado Tu sesión")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Reintentar", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Volver a Control de stock" })).toBeVisible();
});

test("Dashboard, Stock y Traslados pausan consultas ante fallo de catálogo y recuperan al reintentar o retirar el filtro", async ({ page }) => {
  // 1. Dashboard: URL con categoría CALZADO y catálogo de categorías con fallo -> cero consultas generales a "all"
  const dashboardUrl = encodeURIComponent("/inventario/dashboard?category=CALZADO&search=Alternate");
  await page.goto(
    `/tests/harness/inventory-adapter.html?path=${dashboardUrl}&fail-categories=1`,
  );
  await expect(page.getByRole("button", { name: "Reintentar filtros" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Retirar filtros pendientes" }).first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Filtrar por categoría" })).toHaveValue("CALZADO");

  const pausedDashboardCalls = await page.evaluate(() =>
    window.inventoryAudit.calls.filter((c) =>
      ["getDashboardKpis", "getLocationDistribution", "getDashboardAlerts", "getStockItems"].includes(c.operation),
    ),
  );
  expect(pausedDashboardCalls).toEqual([]);

  // Recuperar catálogo de categorías y reintentar -> consulta con category="CALZADO" validada
  await page.evaluate(() => {
    window.inventoryAudit.failCategories = false;
  });
  await page.getByRole("button", { name: "Reintentar filtros" }).first().click();
  await expect(page.getByLabel("Indicadores de inventario")).toBeVisible();
  await expect(page).toHaveURL(/category=CALZADO/);

  // 2. Dashboard con ubicación fallida -> retirar expresamente el filtro pendiente permite continuar
  const dashLocationUrl = encodeURIComponent("/inventario/dashboard?locationId=ALT-LOC-01&search=Alternate");
  await page.goto(
    `/tests/harness/inventory-adapter.html?path=${dashLocationUrl}&fail-locations=1`,
  );
  await expect(page.getByRole("button", { name: "Retirar filtros pendientes" }).first()).toBeVisible();
  await expect
    .poll(async () =>
      page.evaluate(() =>
        window.inventoryAudit.calls.filter((c) =>
          ["getDashboardKpis", "getStockItems"].includes(c.operation),
        ).length,
      ),
    )
    .toBe(0);
  await page.getByRole("button", { name: "Retirar filtros pendientes" }).first().click();
  await expect(page).not.toHaveURL(/locationId=/);
  await expect(page).toHaveURL(/search=Alternate/);
  await expect(page.getByLabel("Indicadores de inventario")).toBeVisible();

  // 3. Control de stock con locationId activo y fallo de ubicaciones -> pausa y recupera
  const stockUrl = encodeURIComponent("/inventario?locationId=ALT-LOC-01");
  await page.goto(
    `/tests/harness/inventory-adapter.html?path=${stockUrl}&fail-locations=1`,
  );
  await expect(page.getByRole("button", { name: "Retirar filtro de ubicación" }).first()).toBeVisible();
  const pausedStockCalls = await page.evaluate(() =>
    window.inventoryAudit.calls.filter((c) => c.operation === "getStockItems"),
  );
  expect(pausedStockCalls).toEqual([]);

  await page.evaluate(() => {
    window.inventoryAudit.failLocations = false;
  });
  await page.getByRole("button", { name: "Reintentar filtros" }).first().click();
  await expect(page.getByText("ALT-RUN-41-BLU")).toBeVisible();
  await expect(page.getByText("ALT-GOR-U-BLK")).toHaveCount(0);

  // 4. Traslados con targetLocationId activo y fallo de ubicaciones -> pausa y recupera
  const transfersUrl = encodeURIComponent("/inventario/traslados?targetLocationId=ALT-LOC-02");
  await page.goto(
    `/tests/harness/inventory-adapter.html?path=${transfersUrl}&fail-locations=1`,
  );
  await expect(page.getByRole("button", { name: "Retirar filtro de destino" }).first()).toBeVisible();
  const pausedTransferCalls = await page.evaluate(() =>
    window.inventoryAudit.calls.filter((c) => c.operation === "getTransfers"),
  );
  expect(pausedTransferCalls).toEqual([]);

  await page.evaluate(() => {
    window.inventoryAudit.failLocations = false;
  });
  await page.getByRole("button", { name: "Recargar destinos" }).first().click();
  await expect(page.getByText("TR-ALT-901", { exact: true })).toBeVisible();
});

test("Dashboard sincroniza búsquedas en navegación Atrás y Adelante sin sobrescribir por debounce", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  const searchBox = page.getByRole("textbox", { name: "Buscar en inventario" });

  await searchBox.fill("Medias");
  await expect(page).toHaveURL(/search=Medias/);
  await expect(page.getByRole("link", { name: "Ir a Control de stock", exact: true }).first()).toHaveAttribute("href", "/inventario?search=Medias");
  await expect(page.getByText("ZAP-TRL-40-BLK", { exact: true })).toHaveCount(0);

  await searchBox.fill("Zapatilla");
  await expect(page).toHaveURL(/search=Zapatilla/);
  await expect(page.getByRole("link", { name: "Ir a Control de stock", exact: true }).first()).toHaveAttribute("href", "/inventario?search=Zapatilla");
  await expect(page.getByText("MED-CP-U-BLK", { exact: true })).toHaveCount(0);

  // Volver atrás -> debe restaurar URL, input y resultados de "Medias" sin rebote hacia "Zapatilla"
  await page.goBack();
  await expect(page).toHaveURL(/search=Medias/);
  await expect(searchBox).toHaveValue("Medias");
  await expect(page.getByRole("link", { name: "Ir a Control de stock", exact: true }).first()).toHaveAttribute("href", "/inventario?search=Medias");
  await expect(page.getByText("ZAP-TRL-40-BLK", { exact: true })).toHaveCount(0);
  await page.waitForTimeout(350);
  await expect(page).toHaveURL(/search=Medias/);
  await expect(searchBox).toHaveValue("Medias");

  // Avanzar -> debe restaurar "Zapatilla" limpiamente
  await page.goForward();
  await expect(page).toHaveURL(/search=Zapatilla/);
  await expect(searchBox).toHaveValue("Zapatilla");
  await expect(page.getByRole("link", { name: "Ir a Control de stock", exact: true }).first()).toHaveAttribute("href", "/inventario?search=Zapatilla");
  await page.waitForTimeout(350);
  await expect(page).toHaveURL(/search=Zapatilla/);
  await expect(searchBox).toHaveValue("Zapatilla");
});
