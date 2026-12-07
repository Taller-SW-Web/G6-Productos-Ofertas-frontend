import { expect, test } from "@playwright/test";

declare global { interface Window { recordSearch(q: string): Promise<void> } }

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

test("dashboard recuerda los grupos y favoritos válidos en la pestaña y permite restablecerlos", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  const personalize = page.getByRole("button", { name: "Personalizar panel" });
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  await personalize.focus();
  await page.keyboard.press("Enter");
  await dialog.getByLabel("Mostrar primero").selectOption("traslados");
  await dialog.getByLabel("Saldos", { exact: true }).uncheck();
  await dialog.getByLabel("Umbrales", { exact: true }).check();
  await page.keyboard.press("Escape");
  await expect(personalize).toBeFocused();
  const stored = await page.evaluate(() => JSON.parse(sessionStorage.getItem("g6:inventario:vista:v1")!));
  expect(stored).toEqual({ version: 1, first: "traslados", hidden: ["saldos"], favorites: ["/inventario/umbrales"] });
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
  await expect(page.getByRole("main").getByRole("link", { name: "Umbrales" })).toHaveCount(0);
  await page.evaluate(() => sessionStorage.setItem("g6:inventario:vista:v1", JSON.stringify({
    version: 1, first: "saldos", hidden: [], favorites: ["https://example.invalid/privado"],
  })));
  await page.reload();
  await expect(personalize).toBeVisible();
  await expect(page.locator('a[href*="example.invalid"]')).toHaveCount(0);
});

test("filtro sin coincidencias sobrevive a recarga y se limpia desde la tabla", async ({ page }) => {
  await page.goto("/inventario/dashboard");
  await page.getByRole("textbox", { name: "Buscar en inventario" }).fill("SKU-INEXISTENTE-H6");
  await expect(page).toHaveURL(/search=SKU-INEXISTENTE-H6/);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Buscar en inventario" })).toHaveValue("SKU-INEXISTENTE-H6");
  await page.getByRole("button", { name: "Limpiar filtros", exact: true }).click();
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
  await expect(page.getByRole("button", { name: "Reintentar", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Volver a Control de stock" })).toBeVisible();
});
