import { expect, test, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Contract provider isolated on loopback. Real browser fetch, no token injection.
let provider: Server;
let base: string;
let mfa: boolean;
let forceJwe: boolean;
let adminApi: boolean;
let failure: string;
let expiry: number;
let roles: string[];
let demo: boolean;
let fullName: string;
let holdRefresh: boolean;
let releaseRefresh: (() => void) | undefined;
let calls: { path: string; body: Record<string, unknown> }[];
const dto = {
  accessToken: "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJpc29sYXRlZCJ9.signature",
  refreshToken: "isolated-contract-refresh", tokenType: "Bearer", expiresIn: 900,
  usuario: { id: "11111111-1111-4111-8111-111111111111", nombreCompleto: "Gestora de prueba", correo: "isolated@example.test", roles: ["GESTOR_COMERCIAL"] },
};
test.beforeEach(async ({ context }) => {
  forceJwe = false; adminApi = false; mfa = false; failure = ""; expiry = 900; calls = []; roles = ["GESTOR_COMERCIAL"]; demo = false; fullName = dto.usuario.nombreCompleto; dto.usuario.id = "11111111-1111-4111-8111-111111111111"; dto.refreshToken = "test-refresh"; holdRefresh = false; releaseRefresh = undefined;
  provider = createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}`);
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }
    let raw = "";
    for await (const chunk of req) raw += String(chunk);
    const body = JSON.parse(raw || "{}") as Record<string, unknown>;
    const path = req.url ?? "";
    calls.push({ path, body });
    res.setHeader("Content-Type", "application/json");
    if (path.endsWith("/logout")) { req.socket.destroy(); return; }
    if (path.endsWith("/refresh") && holdRefresh) await new Promise<void>(resolve => { releaseRefresh = resolve; });
    if (failure) { res.writeHead(failure === "UNAVAILABLE" ? 503 : failure === "OTP_EXPIRADO" ? 410 : 401).end(JSON.stringify({ code: failure, detail: "SENSITIVE_DETAIL" })); return; }
    if (path.endsWith("/login") && mfa) { res.end(JSON.stringify({ mfaRequerido: true, challengeToken: "isolated-challenge", expiraEn: 300 })); return; }
    if (path.endsWith("/solicitar")) { res.writeHead(202).end("{}"); return; }
    res.end(JSON.stringify({ ...dto, ...(forceJwe ? { accessToken: "eyJhbGciOiJkaXIiLCJlbmMiOiJBMjU2R0NNIn0..fixture.iv.tag" } : {}), usuario: { ...dto.usuario, nombreCompleto: fullName, roles }, expiresIn: expiry, ...(path.endsWith("/refresh") ? { refreshToken: `isolated-rotation-${calls.length}` } : {}) }));
  });
  provider.listen(0, "127.0.0.1");
  await once(provider, "listening");
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("NO_PORT");
  base = `http://127.0.0.1:${address.port}/api/v1`;
  await context.route("**/src/main.tsx*", async route => {
    const response = await route.fetch();
    let body = await response.text();
    for (const [key, value] of [["VITE_G6_READ_DEMO", demo ? "true" : "false"], ["VITE_G6_ADMIN_API_ENABLED", String(adminApi)], ["VITE_DATA_MODE", "api"], ["VITE_GATEWAY_ORIGIN", `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}`], ["VITE_G7_API_BASE", base]]) {
      body = body.replaceAll(`import.meta.env.${key}`, JSON.stringify(value));
    }
    await route.fulfill({ response, body });
  });
});
test.afterEach(async ({ context }) => {
  releaseRefresh?.();
  // Logout reloads main.tsx. Drain its configuration route before Playwright
  // disposes the request context and the isolated G7 provider.
  await context.unrouteAll({ behavior: "wait" });
  provider.closeAllConnections();
  await new Promise<void>(resolve => provider.close(() => resolve()));
});
async function login(page: Page) {
  await page.getByRole("textbox", { name: "Correo electrónico", exact: true }).fill("isolated@example.test");
  await page.getByRole("textbox", { name: "Contraseña", exact: true }).fill("isolated-password");
  await page.getByRole("button", { name: "Ingresar al panel", exact: true }).click();
}

for (const scenario of ["selected", "uncertain", "pending-late", "logout", "other-user"] as const) {
  test(`auditoría F12: borrador Bulk tras autenticación ${scenario}`, async ({ page }) => {
    expiry = 120;
    await page.clock.install({ time: new Date("2026-11-28T12:00:00Z") });
    let posts = 0;
    let finishPending: (() => void) | undefined;
    await page.route(`http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}/api/v1/carga-masiva/**`, async route => {
      if (route.request().method() === "POST") posts++;
      if (scenario === "pending-late" && route.request().method() === "POST") await new Promise<void>(resolve => { finishPending = resolve; });
      return route.fulfill({ status: 503, contentType: "application/problem+json", body: JSON.stringify({ status: 503, code: "SERVICE_UNAVAILABLE" }) });
    });
    await page.goto("/carga-masiva");
    await login(page);
    const headers = "operacion,producto_id,catalog_version,sku_base,sku_variante,nombre,descripcion,categoria_id,marca_id,tipo_producto_id,tiene_variantes,precio_regular,atributos_producto,atributos_variante,imagen_url,stock_inicial";
    await page.locator('input[type="file"]').setInputFiles({
      name: "borrador-audit.csv", mimeType: "text/csv",
      buffer: Buffer.from(`${headers}\r\nALTA,,,SKU-AUDIT,,Borrador,,,,,false,10,,,,0\r\n`),
    });
    await page.getByRole("button", { name: "Continuar a revisión", exact: true }).click();
    await expect(page.getByText("borrador-audit.csv", { exact: true })).toBeVisible();
    // Going back to selection and review does not change the selected File.
    await page.getByRole("link", { name: "Volver", exact: true }).click();
    await page.getByRole("button", { name: "Continuar a revisión", exact: true }).click();
    if (scenario === "uncertain" || scenario === "pending-late") {
      await page.getByRole("button", { name: "Confirmar importación", exact: true }).first().click();
      await expect.poll(() => posts).toBe(1);
      await expect(page.getByRole("button", { name: "Confirmar importación", exact: true }).first()).toBeDisabled();
    }
    const intentBefore = await page.evaluate(() => Object.entries(sessionStorage).filter(([key]) => key.startsWith("g6:bulk:admission:v1:")));
    if (scenario === "logout") {
      await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    } else {
      failure = "REFRESCO_INVALIDO";
      await page.clock.fastForward(120001);
    }
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByText("borrador-audit.csv", { exact: true })).toHaveCount(0);
    failure = "";
    expiry = 900;
    if (scenario === "other-user") { dto.usuario.id = "22222222-2222-4222-8222-222222222222"; dto.refreshToken = "other-refresh"; }
    await login(page);
    await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toBeVisible();
    finishPending?.();
    if (scenario === "logout" || scenario === "other-user") {
      await page.evaluate(() => { history.pushState({}, "", "/carga-masiva/revisar"); dispatchEvent(new PopStateEvent("popstate")); });
      await expect(page.getByText("Ningún archivo seleccionado", { exact: true })).toBeVisible();
    } else {
      await expect(page).toHaveURL(/\/carga-masiva\/revisar$/);
      await expect(page.getByText("borrador-audit.csv", { exact: true })).toBeVisible();
      const confirm = page.getByRole("button", { name: "Confirmar importación", exact: true }).first();
      if (scenario === "uncertain" || scenario === "pending-late") {
        await expect(confirm).toBeDisabled();
        expect(await page.evaluate(() => Object.entries(sessionStorage).filter(([key]) => key.startsWith("g6:bulk:admission:v1:")))).toEqual(intentBefore);
      } else await expect(confirm).toBeEnabled();
    }
    expect(posts).toBe(scenario === "uncertain" || scenario === "pending-late" ? 1 : 0);
  });
}

for (const path of ["/inventario", "/precios", "/carga-masiva"]) test(`auditoría: reload de ${path} restaura mediante G7 antes de proteger la ruta`, async ({ page, context }) => {
  await page.goto(path);
  await login(page);
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`${path}$`));
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toBeVisible();
  expect(calls.filter(call => call.path.endsWith("/refresh"))).toHaveLength(1);
  const stored = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }));
  expect(stored).not.toMatch(/eyJ|GESTOR_COMERCIAL|challengeToken|contrasena/);
  const other = await context.newPage();
  await other.goto(path);
  await expect(other).toHaveURL(/\/login$/);
  await expect(other.getByRole("navigation")).toHaveCount(0);
  await other.close();
});

async function draftBeforeRefresh(page: Page) {
  const writes: string[] = [];
  page.on("request", request => {
    if (request.url().startsWith(`http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}/api/v1/`) && ["POST", "PATCH", "PUT", "DELETE"].includes(request.method())) writes.push(request.method());
  });
  await page.clock.install({ time: new Date("2026-11-06T12:00:00Z") });
  expiry = 120;
  await page.route(`http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}/api/v1/**`, route => {
    const path = new URL(route.request().url()).pathname;
    const body = path.endsWith("/categorias/administracion") ? { items: [{ categoriaId: "cat-api", nombre: "Categoría", estado: "ACTIVA" }], meta: { pagina: 1, tamanio: 200, total: 1, totalPaginas: 1 } }
      : path.endsWith("/marcas/administracion") ? { items: [{ marcaId: "brand-api", nombre: "Marca", estado: "ACTIVA" }], meta: { pagina: 1, tamanio: 200, total: 1, totalPaginas: 1 } }
      : path.endsWith("/tipos-producto") ? { items: [{ tipoProductoId: "type-api", nombre: "Tipo", estado: "ACTIVO" }], meta: { pagina: 1, tamanio: 100, total: 1, totalPaginas: 1 } }
      : { tipoProducto: { tipoProductoId: "type-api" }, schemaVersion: 1, caracteristicas: [] };
    return route.fulfill({ json: body });
  });
  await page.goto("/productos/nuevo");
  await login(page);
  const input = page.getByLabel("Nombre del producto");
  await input.fill("Borrador sin guardar");
  await expect(page.getByRole("button", { name: "Guardar borrador", exact: true })).toBeEnabled();
  const node = await input.elementHandle();
  const header = await page.locator(".mantine-AppShell-header").elementHandle();
  holdRefresh = true;
  await page.clock.fastForward(120001);
  await expect.poll(() => Boolean(releaseRefresh)).toBe(true);
  return { input, node: node!, header: header!, writes };
}

test("regresión R2: refresh demorado conserva el borrador y los mismos nodos DOM", async ({ page }) => {
  const { input, node, header, writes } = await draftBeforeRefresh(page);
  const renewed = page.waitForResponse(response => response.url().endsWith("/auth/refresh") && response.status() === 200);
  void renewed.catch(() => undefined);
  try {
    expect(await node.evaluate(element => element.isConnected)).toBe(true);
    expect(await header.evaluate(element => element.isConnected)).toBe(true);
    await expect(input).toHaveValue("Borrador sin guardar");
  } finally { holdRefresh = false; expiry = 900; releaseRefresh?.(); }
  await (await renewed).finished();
  await page.clock.fastForward(1000);
  await expect.poll(() => calls.filter(call => call.path.endsWith("/refresh")).length).toBeGreaterThanOrEqual(1);
  await expect(input).toHaveValue("Borrador sin guardar");
  expect(await node.evaluate(element => element.isConnected)).toBe(true);
  expect(await header.evaluate(element => element.isConnected)).toBe(true);
  expect(writes).toEqual([]);
});

test("regresión R2: refresh rechazado retira el borrador sin reintentar escrituras", async ({ page }) => {
  const { writes } = await draftBeforeRefresh(page);
  failure = "REFRESCO_INVALIDO";
  holdRefresh = false;
  releaseRefresh?.();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByLabel("Nombre del producto")).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("regresión R2: error OTP mantiene foco en el mensaje al terminar busy", async ({ page }) => {
  mfa = true;
  await page.goto("/login");
  await login(page);
  await expect(page.getByLabel("Código de verificación")).toBeFocused();
  for (const code of ["CODIGO_INVALIDO", "OTP_EXPIRADO", "CODIGO_INVALIDO"]) {
    failure = code;
    await page.getByLabel("Código de verificación").fill("000000");
    await page.getByRole("button", { name: "Verificar código", exact: true }).click();
    await expect(page.getByRole("alert").locator("..")).toBeFocused();
    await expect(page.getByLabel("Código de verificación")).not.toBeFocused();
    await expect(page.getByRole("navigation")).toHaveCount(0);
  }
});

test("regresión R2: cancelar MFA no anuncia cierre de una sesión autenticada", async ({ page }) => {
  mfa = true;
  await page.goto("/login");
  await login(page);
  await page.getByRole("button", { name: "Volver al inicio de sesión" }).click();
  await expect(page.getByRole("status")).toContainText("Cancelaste la verificación");
  await expect(page.getByText("Cerraste sesión.", { exact: true })).toHaveCount(0);
  expect(calls.filter(call => call.path.endsWith("/logout"))).toHaveLength(0);
  await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
});

test("regresión R2: brandBar permanece dentro de la cabecera en ancho y altura pequeños", async ({ page }) => {
  for (const width of [320, 375, 768, 1024]) {
    await page.setViewportSize({ width, height: 568 });
    await page.goto("/login");
    const region = page.getByRole("region", { name: "Inka Athletics, Productos y Ofertas" });
    const panel = await region.boundingBox();
    const bar = await region.locator("header").boundingBox();
    expect(bar!.y).toBeGreaterThanOrEqual(panel!.y);
    expect(bar!.y + bar!.height).toBeLessThanOrEqual(panel!.y + panel!.height);
  }
});

for (const width of [320, 375, 768, 1024]) {
  test(`regresión R2: encabezado, identidad y menú utilizables a ${width}px`, async ({ page }) => {
    fullName = "Gabriela María de los Ángeles Fernández de la Fuente Gestora Comercial con nombre extenso";
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/combos");
    await login(page);
    const header = page.locator(".mantine-AppShell-header");
    const logout = header.getByRole("button", { name: "Cerrar sesión", exact: true });
    await expect(logout).toBeVisible();
    const headerBox = await header.boundingBox(), button = await logout.boundingBox();
    expect(button!.x).toBeGreaterThanOrEqual(0);
    expect(button!.x + button!.width).toBeLessThanOrEqual(width);
    expect(button!.y + button!.height).toBeLessThanOrEqual(headerBox!.y + headerBox!.height);
    const themeGroup = header.getByRole("group", { name: "Tema de la interfaz" });
    await expect(themeGroup).toBeVisible();
    const themeGroupBox = await themeGroup.boundingBox();
    expect(themeGroupBox).not.toBeNull();
    expect(themeGroupBox!.x).toBeGreaterThanOrEqual(0);
    expect(themeGroupBox!.x + themeGroupBox!.width).toBeLessThanOrEqual(button!.x + 1);
    expect(themeGroupBox!.y).toBeGreaterThanOrEqual(headerBox!.y);
    expect(themeGroupBox!.y + themeGroupBox!.height).toBeLessThanOrEqual(headerBox!.y + headerBox!.height);
    for (const label of ["Claro", "Oscuro"] as const) {
      const btnBox = await themeGroup.getByRole("button", { name: label, exact: true }).boundingBox();
      expect(btnBox).not.toBeNull();
      expect(btnBox!.width).toBeGreaterThanOrEqual(28);
      expect(btnBox!.height).toBeGreaterThanOrEqual(28);
      expect(btnBox!.x).toBeGreaterThanOrEqual(themeGroupBox!.x);
      expect(btnBox!.x + btnBox!.width).toBeLessThanOrEqual(width);
      expect(btnBox!.y).toBeGreaterThanOrEqual(headerBox!.y);
      expect(btnBox!.y + btnBox!.height).toBeLessThanOrEqual(headerBox!.y + headerBox!.height);
    }
    expect(await header.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    const nav = page.getByRole("navigation", { name: "Navegación de la aplicación", exact: true });
    if (width < 1024) {
      await expect(nav).toBeHidden();
      await page.getByRole("button", { name: "Abrir menú de navegación" }).focus();
      await page.keyboard.press("Space");
      await expect(page.getByRole("button", { name: "Cerrar menú de navegación" })).toHaveAttribute("aria-expanded", "true");
    }
    await expect(nav).toBeVisible();
    const link = nav.getByRole("link", { name: "Control de stock", exact: true });
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(page).toHaveURL(/\/inventario$/);
    if (width < 1024) await expect(nav).toBeHidden();
    await expect(logout).toBeVisible();
    await page.screenshot({ path: test.info().outputPath(`encabezado-${width}.png`) });
    await logout.click();
    await expect(page).toHaveURL(/\/login$/);
  });
}

test("el panel deniega roles ajenos y reevalúa el rol al renovar", async ({ page }) => {
  roles = ["ADMIN_SISTEMA"];
  await page.goto("/productos");
  await login(page);
  await expect(page.getByRole("heading", { name: "Acceso denegado" })).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  roles = ["GESTOR_COMERCIAL"];
  expiry = 2;
  await login(page);
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toBeVisible();
  roles = ["CLIENTE"];
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
});

test("login y MFA permiten usar todos los controles en anchos pequeños y zoom equivalente a 200%", async ({ page }) => {
  test.setTimeout(120000);
  mfa = true;
  // 720 × 450 equivale al área CSS de una ventana 1440 × 900 con zoom 200%.
  for (const [width, height] of [[320, 568], [375, 667], [768, 600], [1024, 600], [1366, 600], [1440, 600], [720, 450], [320, 320]]) {
    await page.setViewportSize({ width: width!, height: height! });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await login(page);
    await expect(page.getByRole("heading", { name: "Verificar identidad" })).toBeVisible();
    for (const control of await page.locator("input, button").all()) {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width!);
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(height!);
    }
    await page.getByRole("button", { name: "Enviar código al correo" }).click();
    await expect(page.getByRole("status")).toContainText("Enviamos el código");
    await page.mouse.move(0, 0);
    await expect(page.getByRole("button", { name: "Enviar código al correo" })).toHaveCSS("color", "rgb(194, 65, 12)");
    await page.getByRole("button", { name: "Enviar código al correo" }).hover();
    await expect(page.getByRole("button", { name: "Enviar código al correo" })).toHaveCSS("color", "rgb(27, 24, 18)");
    await page.mouse.move(0, 0);
    await page.screenshot({ path: test.info().outputPath(`mfa-responsive-${width}x${height}.png`), fullPage: true });
  }
});
async function expectLoginInsideViewport(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => ({
    width: document.documentElement.scrollWidth - innerWidth,
    height: document.documentElement.scrollHeight - innerHeight,
  }))).toEqual({ width: 0, height: 0 });
  const viewport = page.viewportSize()!;
  for (const control of [page.getByRole("heading", { level: 1 }), page.locator("footer"), page.getByRole("button", { name: /Ingresar al panel|Verificar código/, exact: true })]) {
    const box = await control.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
  }
}
test("una sesión administrativa autentica lecturas de los seis módulos", async ({ page }) => {
  adminApi = true;
  const gateway = `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}`;
  const reads: { path: string; method: string; authorization: string | undefined }[] = [];
  const stockPages: number[] = [];
  // These repositories also read Vite's mode directly. Match the API mode set in main.tsx by the fixture.
  await page.route(/\/src\/features\/(taxonomy\/services\/taxonomyServices|inventory\/services\/inventoryProvider)\.ts(?:\?|$)/, async route => {
    const response = await route.fetch();
    const source = await response.text();
    // Vite omits an unset variable locally; CI defines it as mock. Set the
    // fixture mode in both cases instead of silently leaving one provider mock.
    const body = source.replace(/import\.meta\.env\s*=\s*(\{[^\r\n]*?\});/, 'import.meta.env = Object.assign($1, { VITE_DATA_MODE: "api" });');
    expect(body).not.toBe(source);
    await route.fulfill({ response, body });
  });
  await page.route(`${gateway}/api/v1/**`, route => {
    const request = route.request();
    const { pathname, searchParams } = new URL(request.url());
    const authorization = request.headers().authorization;
    reads.push({ path: pathname, method: request.method(), authorization });

    const pageInfo = {
      pagina: Number(searchParams.get("pagina")),
      tamanio: Number(searchParams.get("tamanio")),
      total: 0,
    };
    if (pathname === "/api/v1/productos") {
      return route.fulfill({ json: { items: [], ...pageInfo } });
    }
    if (pathname === "/api/v1/productos/administracion") {
      return route.fulfill({ json: { items: [], meta: { ...pageInfo, totalPaginas: 0 } } });
    }
    if (pathname === "/api/v1/categorias/arbol") {
      return route.fulfill({ json: [] });
    }
    if (pathname === "/api/v1/inventario/administracion/saldos") {
      const balances = Array.from({ length: 21 }, (_, index) => ({
        sku: index >= 19 ? "SKU-FISICO" : `SKU-${index}`,
        ubicacion: { locationId: index === 20 ? "22222222-2222-4222-8222-222222222222" : "11111111-1111-4111-8111-111111111111",
          nombre: index === 20 ? "Tienda Norte" : "Almacén Central", codigo: "LOC", tipo: "ALMACEN", activa: true },
        skuActivo: null, onHand: 0, reserved: 0, blocked: 0, available: 0, umbralEfectivo: 5,
        estado: "AGOTADO", stockVersion: 3, actualizadoEn: "2026-11-07T13:00:00Z",
      }));
      if (pageInfo.tamanio === 20) stockPages.push(pageInfo.pagina);
      const from = (pageInfo.pagina - 1) * pageInfo.tamanio;
      return route.fulfill({ json: { items: balances.slice(from, from + pageInfo.tamanio),
        meta: { ...pageInfo, total: balances.length, totalPaginas: Math.ceil(balances.length / pageInfo.tamanio) } } });
    }
    if (["/api/v1/cupones", "/api/v1/combos"].includes(pathname)) {
      return route.fulfill({ json: { items: [], meta: { ...pageInfo, totalPaginas: 0 } } });
    }
    // This session fixture also verifies a provider can deny a read without dropping the G7 session.
    return route.fulfill({ status: 403, json: { code: "FORBIDDEN" } });
  });
  await page.goto("/cupones");
  await expect(page).toHaveURL(/\/login$/);
  expect(reads).toHaveLength(0);
  await login(page);
  await expect(page.getByText("Todavía no hay cupones", { exact: true })).toBeVisible();
  expect(reads.map(read => read.path)).toEqual(["/api/v1/cupones"]);

  const navigation = page.getByRole("navigation", { name: "Navegación de la aplicación", exact: true });
  for (const [label, path, operation] of [
    ["Consultar precios", "/precios", "/api/v1/productos"],
    ["Gestión de productos", "/productos", "/api/v1/productos/administracion"],
    ["Categorías", "/categorias", "/api/v1/categorias/arbol"],
    ["Dashboard analítico", "/inventario/dashboard", "/api/v1/inventario/dashboard"],
    ["Gestión de combos", "/combos", "/api/v1/combos"],
  ]) {
    const readStart = reads.length;
    await navigation.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect.poll(() => reads.slice(readStart).map(read => read.path)).toContain(operation);
  }
  await navigation.getByRole("link", { name: "Control de stock", exact: true }).click();
  await expect(page.getByText("21 saldos físicos", { exact: true })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "SKU-FISICO" })).toContainText("Almacén Central");
  await page.getByRole("button", { name: "2", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "SKU-FISICO" })).toContainText("Tienda Norte");
  await page.getByTitle("Ver detalle de SKU-FISICO en Tienda Norte").click();
  await expect(page.getByText("Desconocido", { exact: true })).toBeVisible();
  await expect(page.getByText("v3", { exact: true })).toBeVisible();
  expect(stockPages).toEqual([1, 2]);
  await page.getByRole("button", { name: "Cerrar detalle", exact: true }).click();
  await navigation.getByRole("link", { name: "Traslados de stock", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Tu rol no permite esta operación de inventario.");
  expect(reads.some(read => read.path.startsWith("/api/v1/inventario/traslados"))).toBe(true);
  await expect(page.getByText("Sesión de Gestora de prueba", { exact: true })).toBeVisible();
  for (const read of reads) {
    expect(read, read.path).toMatchObject({ method: read.path === "/api/v1/productos/administracion/skus/resolver" ? "POST" : "GET", authorization: `Bearer ${dto.accessToken}` });
  }
  expect(calls.filter(call => call.path.endsWith("/login"))).toHaveLength(1);
});

test("la entrada de productos conserva el login y consulta el canal elegido con JWT", async ({ page }) => {
  const adminReads: string[] = [];
  const publicReads: string[] = [];
  await page.route(`http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}/api/v1/**`, async route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.pathname.endsWith("/categorias")) {
      expect(route.request().headers().authorization).toMatch(/^Bearer /);
      adminReads.push(route.request().url());
      await route.fulfill({ json: { categories: [] } });
      return;
    }
    if (requestUrl.pathname.endsWith("/marcas")) {
      expect(route.request().headers().authorization).toMatch(/^Bearer /);
      adminReads.push(route.request().url());
      await route.fulfill({ json: { brands: [] } });
      return;
    }
    if (requestUrl.pathname.endsWith("/tipos-producto")) {
      expect(route.request().headers().authorization).toMatch(/^Bearer /);
      adminReads.push(route.request().url());
      await route.fulfill({ json: { items: [], meta: { pagina: 1, tamanio: 100, total: 0, totalPaginas: 0 } } });
      return;
    }
    if (requestUrl.pathname === "/api/v1/productos") {
      expect(route.request().method()).toBe("GET");
      if (requestUrl.searchParams.has("canal")) {
        expect(route.request().headers().authorization).toMatch(/^Bearer /);
        publicReads.push(route.request().url());
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            items: [{ product_id: "isolated-product", name: "Producto contractual de lectura" }],
            pagina: 1,
            tamanio: 20,
            total: 1,
          }),
        });
      } else {
        expect(route.request().headers().authorization).toMatch(/^Bearer /);
        adminReads.push(route.request().url());
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ items: [], pagina: 1, tamanio: 10, total: 0, totalPaginas: 0 }),
        });
      }
      return;
    }
    await route.fulfill({ status: 404, json: {} });
  });
  await page.goto("/productos");
  await expect(page).toHaveURL(/\/login$/);
  await login(page);
  await expect(page.getByRole("heading", { name: "Gestión de productos", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Crear producto", exact: true }).first()).toBeVisible();
  await expect(page.getByText("Limitación del contrato administrativo:", { exact: true })).toBeVisible();
  await expect.poll(() => adminReads.length).toBeGreaterThanOrEqual(1);
  await page.getByRole("link", { name: "Abrir en Consultas de los módulos", exact: true }).click();
  await expect(page).toHaveURL(/\/consultas\?operacion=listarProductos$/);
  await expect(page.getByRole("heading", { name: "Consultas de los módulos", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: /^Canal/ }).click();
  await page.getByRole("option", { name: "MARKETPLACE", exact: true }).click();
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await expect(page.getByText("Producto contractual de lectura", { exact: true })).toBeVisible();
  await expect(page.getByText(/Filtros confirmados \(Listar y buscar productos comercialmente activos\): Canal: MARKETPLACE/)).toBeVisible();
  await page.getByLabel("Buscar").fill("zapatilla");
  await expect(page.getByText("Filtros modificados sin consultar", { exact: true })).toBeVisible();
  expect(publicReads).toHaveLength(1);
  const read = publicReads[0];
  if (!read) throw new Error("No se registró la consulta pública de productos.");
  expect(new URL(read).searchParams.get("canal")).toBe("MARKETPLACE");
  expect(calls.filter(call => call.path.endsWith("/login"))).toHaveLength(1);
});

test("el shell autenticado permanece montado al cambiar repetidamente de sección", async ({ page }) => {
  await page.goto("/combos");
  await login(page);
  const navigation = page.getByRole("navigation", { name: "Navegación de la aplicación", exact: true });
  await expect(navigation).toBeVisible();
  await page.locator(".mantine-AppShell-header").evaluate(element => element.setAttribute("data-auth-shell-probe", "header"));
  await navigation.evaluate(element => element.setAttribute("data-auth-shell-probe", "navigation"));
  for (const [label, path] of [
    ["Control de stock", "/inventario"], ["Consultar precios", "/precios"],
    ["Gestión de combos", "/combos"], ["Control de stock", "/inventario"],
    ["Consultar precios", "/precios"], ["Gestión de combos", "/combos"],
  ]) {
    await navigation.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator('[data-auth-shell-probe="header"]')).toBeVisible();
    await expect(page.locator('[data-auth-shell-probe="navigation"]')).toBeVisible();
  }
  expect(calls.filter(call => call.path.endsWith("/login"))).toHaveLength(1);
});
test("login y error de credenciales caben en ventanas desktop de menor altura", async ({ page }) => {
  test.setTimeout(60000);
  for (const [width, height] of [[1440, 900], [1366, 768], [1440, 720], [1366, 640], [1440, 600]]) {
    await page.setViewportSize({ width: width!, height: height! });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
    await expectLoginInsideViewport(page);
    await page.screenshot({ path: test.info().outputPath(`login-inicial-${width}x${height}.png`) });
    failure = "CREDENCIALES_INVALIDAS";
    await login(page);
    await expect(page.getByRole("alert")).toContainText("El correo o la contraseña no son correctos");
    await expectLoginInsideViewport(page);
    await page.screenshot({ path: test.info().outputPath(`login-${width}x${height}.png`) });
  }
});
test("MFA y código vencido caben completos en ventanas desktop de menor altura", async ({ page }) => {
  test.setTimeout(60000);
  mfa = true;
  for (const height of [900, 720, 640, 600]) {
    failure = "";
    await page.setViewportSize({ width: 1440, height });
    await page.goto("/login");
    await login(page);
    await expect(page.getByLabel("Código de verificación")).toBeEnabled();
    await expectLoginInsideViewport(page);
    failure = "OTP_EXPIRADO";
    await page.getByLabel("Código de verificación").fill("123456");
    await page.getByRole("button", { name: "Verificar código", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("El código venció");
    await expectLoginInsideViewport(page);
    await page.screenshot({ path: test.info().outputPath(`mfa-1440x${height}.png`) });
  }
});
test("la demo pública aprobada mantiene lectura aislada y no abre administración", async ({ page }) => {
  demo = true;
  await page.route("**/src/app/routes/AppRoutes.tsx*", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replaceAll("import.meta.env.VITE_G6_READ_DEMO", '"true"');
    await route.fulfill({ response, body });
  });
  await page.route("**/api/v1/**", route => route.abort());
  await page.goto("/demo/g6/productos");
  await expect(page.getByRole("heading", { name: "G6 · Productos y Ofertas", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toHaveCount(0);
  expect(calls).toEqual([]);
  await page.goto("/productos");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
});
for (const path of ["/", "/productos", "/productos/nuevo", "/precios", "/inventario", "/combos", "/carga-masiva", "/categorias", "/promociones", "/cupones", "/recomendaciones", "/precios/auditoria"]) {
  test(`sin sesión bloquea ${path} antes de montar el shell`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Iniciar sesión", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
    expect(calls).toEqual([]);
  });
}
for (const mode of ["lost", "500"] as const) test(`R4-05 logout ${mode}: limpieza local incondicional, atrás y recarga`, async ({ page }) => {
  let logoutRequests = 0;
  await page.route(base + "/auth/logout", async route => {
    logoutRequests++;
    if (mode === "500") await route.fulfill({ status: 500, json: {} });
    else await route.abort("failed");
  });
  await page.goto("/precios");
  await login(page);
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Consultar precios", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect.poll(() => logoutRequests).toBe(1);
  await page.waitForFunction(() => performance.getEntriesByType("navigation")[0] && (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).type === "reload");
  await page.goBack();
  if (page.url() !== "about:blank") {
    await expect(page.getByRole("button", { name: "Ingresar al panel", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
  }
  await page.goto("/precios");
  await expect(page).toHaveURL(/\/login$/);
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ingresar al panel", exact: true })).toBeVisible();
});

test("login conserva destino interno; logout sin red, atrás y recarga no recuperan sesión", async ({ page }) => {
  await page.goto("/combos?vista=lista");
  await login(page);
  await expect(page).toHaveURL(/\/combos\?vista=lista$/);
  await expect(page.getByText("Sesión de Gestora de prueba", { exact: true })).toBeVisible();
  await page.evaluate(() => { history.pushState({}, "", "/login"); dispatchEvent(new PopStateEvent("popstate")); });
  await expect(page).toHaveURL(/\/productos$/);
  await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await login(page);
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toBeVisible();
  failure = "REFRESCO_INVALIDO";
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage }, cookie: document.cookie }))).not.toMatch(/isolated|eyJ|refreshToken|challengeToken/);
});
test("validaciones requeridas, ojo, teclado y captura 1440", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Ingresar al panel", exact: true }).click();
  expect(calls).toEqual([]);
  await page.getByRole("textbox", { name: "Contraseña", exact: true }).fill("secret");
  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(page.getByRole("textbox", { name: "Contraseña", exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ocultar contraseña" }).click();
  await expect(page.getByRole("textbox", { name: "Contraseña", exact: true })).toHaveAttribute("type", "password");
  await page.getByRole("textbox", { name: "Contraseña", exact: true }).fill("");
  await page.getByRole("textbox", { name: "Correo electrónico", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: "Contraseña", exact: true })).toBeFocused();
  expect(await page.getByRole("textbox", { name: "Contraseña", exact: true }).evaluate(el => getComputedStyle(el).outlineColor)).toBe("rgb(67, 97, 238)");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Mostrar contraseña" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("textbox", { name: "Contraseña", exact: true })).toHaveAttribute("type", "text");
  await page.keyboard.press("Space");
  await expect(page.getByRole("textbox", { name: "Contraseña", exact: true })).toHaveAttribute("type", "password");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1440);
  await page.getByRole("heading", { level: 1 }).click();
  await page.screenshot({ path: test.info().outputPath("login-general-1440.png"), fullPage: true });
  const mockup = resolve("MK-LOGIN/index.html");
  if (existsSync(mockup)) {
    await page.goto(pathToFileURL(mockup).href);
    await page.screenshot({ path: test.info().outputPath("login-referencia-1440.png"), fullPage: true });
  }
});
test("renovación y expiración sin actividad retiran el contenido administrativo", async ({ page }) => {
  expiry = 1;
  await page.goto("/combos");
  await login(page);
  await expect(page.getByText("Sesión de Gestora de prueba", { exact: true })).toBeVisible();
  await expect.poll(() => calls.filter(call => call.path.endsWith("/refresh")).length).toBeGreaterThan(0);
  failure = "REFRESCO_INVALIDO";
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText("Tu sesión terminó");
});
test("credenciales incorrectas y servicio indisponible conservan acceso bloqueado", async ({ page }) => {
  await page.goto("/login");
  failure = "CREDENCIALES_INVALIDAS";
  await login(page);
  await expect(page.getByRole("alert")).toContainText("El correo o la contraseña no son correctos");
  await expect(page.getByRole("alert").locator("..")).toBeFocused();
  await expect(page.getByText("SENSITIVE_DETAIL")).toHaveCount(0);
  failure = "UNAVAILABLE";
  await login(page);
  await expect(page.getByRole("alert")).toContainText("No pudimos conectar con Seguridad");
  await expect(page.getByRole("navigation")).toHaveCount(0);
});
test("MFA pendiente, código inválido/vencido y confirmación con la misma sesión", async ({ page }) => {
  mfa = true;
  await page.goto("/combos");
  await login(page);
  await expect(page.getByLabel("Código de verificación")).toBeFocused();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await page.getByRole("button", { name: "Enviar código al correo" }).click();
  await expect(page.getByRole("status")).toContainText("Enviamos el código");
  for (const [code, message] of [["CODIGO_INVALIDO", "El código no es correcto"], ["OTP_EXPIRADO", "El código venció"]]) {
    failure = code!;
    await page.getByLabel("Código de verificación").fill("000000");
    await page.getByRole("button", { name: "Verificar código" }).click();
    await expect(page.getByRole("alert")).toContainText(message!);
    await expect(page.getByRole("navigation")).toHaveCount(0);
  }
  failure = "TOKEN_INVALIDO";
  await page.getByLabel("Código de verificación").fill("000000");
  await page.getByRole("button", { name: "Verificar código" }).click();
  await expect(page.getByRole("alert")).toContainText("El desafío terminó");
  failure = "";
  await login(page);
  await page.getByLabel("Código de verificación").fill("123456");
  await page.getByRole("button", { name: "Verificar código" }).click();
  await expect(page).toHaveURL(/\/combos$/);
  expect(calls.filter(call => call.path.endsWith("/verificar"))).toHaveLength(4);
});

test("G7 recibe formato JWS en login, MFA y renovacion sin cambiar la identidad", async ({ page }) => {
  mfa = true;
  expiry = 120;
  await page.clock.install({ time: new Date("2026-11-12T12:00:00Z") });
  await page.goto("/combos");
  await login(page);
  await expect(page.getByRole("heading", { name: "Verificar identidad" })).toBeVisible();
  await page.getByLabel("Código de verificación").fill("123456");
  await page.getByRole("button", { name: "Verificar código", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toBeVisible();
  expect(calls.find(call => call.path.endsWith("/login"))?.body.formatoAcceso).toBe("JWS");
  expect(calls.find(call => call.path.endsWith("/otp/verificar"))?.body).toEqual({ challengeToken: "isolated-challenge", codigo: "123456", formatoAcceso: "JWS" });
  expiry = 900;
  await page.clock.fastForward(120001);
  await expect.poll(() => calls.filter(call => call.path.endsWith("/refresh")).length).toBe(1);
  expect(calls.find(call => call.path.endsWith("/refresh"))?.body.formatoAcceso).toBe("JWS");
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toBeVisible();
});

test("una respuesta JWE inesperada no abre una sesion de G6", async ({ page }) => {
  mfa = true;
  await page.goto("/login");
  await login(page);
  await expect(page.getByRole("heading", { name: "Verificar identidad" })).toBeVisible();
  forceJwe = true;
  await page.getByLabel("Código de verificación").fill("123456");
  await page.getByRole("button", { name: "Verificar código", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("navigation")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))).not.toMatch(/eyJ|refreshToken|challengeToken/);
});

for (const total of [40, 101]) {
  test("Pricing /precios acota consultas de catálogo y precio con " + total + " productos", async ({ page }) => {
    test.setTimeout(65_000);
    adminApi = true;
    const requests: string[] = [];
    const id = (n: number) => "b1000000-0000-4000-8000-" + String(n).padStart(12, "0");
    const products = Array.from({ length: total }, (_, i) => ({
      product_id: id(i + 1), name: "Producto precios " + (i + 1), sku_base: "BASE-" + (i + 1),
      tiene_variantes: true, categoria_id: id(800), marca_id: id(801), tipo_producto_id: id(802),
    }));
    let priceStatus = 200;
    await page.route(`http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}/api/v1/**`, async route => {
      const { pathname, searchParams } = new URL(route.request().url());
      const pagina = Number(searchParams.get("pagina") ?? 1);
      const tamanio = Number(searchParams.get("tamanio") ?? 100);
      if (pathname === "/api/v1/productos") {
        requests.push("productos:" + pagina);
        return route.fulfill({ json: {
          pagina, tamanio, total, items: products.slice((pagina - 1) * tamanio, pagina * tamanio),
        } });
      }
      if (pathname.endsWith("/variantes")) {
        const productId = pathname.split("/").at(-2);
        const items = Array.from({ length: 6 }, (_, i) => ({
          variant_id: id(1000 + Number(productId?.slice(-3)) * 6 + i),
          sku: "SKU-" + productId?.slice(-3) + "-" + (i + 1), status: "ACTIVA",
        }));
        requests.push("variantes:" + productId + ":" + pagina);
        return route.fulfill({ json: { items, meta: { pagina, tamanio, total: items.length } } });
      }
      if (pathname.startsWith("/api/v1/precios/")) {
        requests.push("precio:" + pathname + (searchParams.size ? "?" + searchParams : ""));
        if (priceStatus !== 200) return route.fulfill({
          status: priceStatus, headers: { "Retry-After": "1" },
          json: { code: priceStatus === 401 ? "TOKEN_INVALIDO" : "SERVICIO_NO_DISPONIBLE" },
        });
        const sku = pathname.includes("/skus/") ? pathname.split("/").at(-1) : undefined;
        return route.fulfill({ json: {
          ...(sku ? { sku, origen: "SKU_OVERRIDE", vigencia_id: id(900) } : { product_id: pathname.split("/").at(-1) }),
          precio_regular: 35, precio_oferta: null, currency: "PEN", channel_id: searchParams.get("canal"),
          valid_from: "2026-10-01T00:00:00Z", valid_until: null, price_version: 1,
        } });
      }
      return route.fulfill({ status: 403, json: { code: "SCOPE_INSUFICIENTE" } });
    });
    await page.goto("/cupones");
    await login(page);
    await page.getByRole("link", { name: "Consultar precios", exact: true }).click();
    await expect(page.getByText("Última consulta disponible", { exact: true })).toHaveCount(0);
    await expect.poll(() => requests.filter(item => item.startsWith("precio:")).length).toBe(1);
    await expect(page.getByRole("link", { name: "Editar precio", exact: true })).toHaveAttribute("href", new RegExp("target=" + id(1)));
    await expect(page.getByText("Sin precio aplicable", { exact: true })).toHaveCount(0);
    await test.info().attach("peticiones-apertura", { body: JSON.stringify(requests), contentType: "application/json" });
    expect(requests.filter(item => item.startsWith("productos:"))).toEqual(["productos:1"]);
    expect(requests.filter(item => item.startsWith("variantes:"))).toEqual([]);

    await page.getByRole("combobox", { name: "Variante (SKU)" }).click();
    await expect(page.getByRole("option", { name: "SKU-001-3", exact: true })).toBeVisible();
    await page.getByRole("option", { name: "SKU-001-3", exact: true }).click();
    await page.getByRole("button", { name: "Consultar", exact: true }).click();
    await expect.poll(() => requests.filter(item => item.startsWith("precio:")).length).toBe(2);
    await expect.poll(() => requests.filter(item => item.startsWith("variantes:"))).toEqual(["variantes:" + id(1) + ":1"]);

    if (total > 40) {
      await page.getByRole("button", { name: "Siguientes productos" }).click();
      await expect.poll(() => requests.filter(item => item.startsWith("productos:"))).toEqual(["productos:1", "productos:2"]);
    }
    for (const status of [429, 503, 401]) {
      priceStatus = status;
      const before = requests.filter(item => item.startsWith("precio:")).length;
      const button = status === 429 ? "Consultar" : "Volver a consultar";
      await page.getByRole("button", { name: button, exact: true }).click();
      await expect(page.getByText("Precio no disponible", { exact: true })).toBeVisible();
      // The common transport may refresh once after a confirmed TOKEN_INVALIDO.
      await expect.poll(() => requests.filter(item => item.startsWith("precio:")).length).toBe(before + (status === 401 ? 2 : 1));
    }
    const settled = requests.slice();
    await new Promise(resolve => setTimeout(resolve, 25_000));
    expect(requests).toEqual(settled);
    await expect(page.getByRole("link", { name: "Consultar precios", exact: true })).toBeVisible();
  });
}


test("Pricing en rutas secundarias usa la selección puntual y deja en reposo las dependencias", async ({ page }) => {
  test.setTimeout(75_000);
  adminApi = true;
  const product = "b1000000-0000-4000-8000-000000000201";
  const batch = "b1000000-0000-4000-8000-000000000202";
  const requests: string[] = [];
  const dto = {
    product_id: product, name: "Identidad sin variantes", sku_base: "BASE-PUNTUAL",
    tiene_variantes: false, categoria_id: product, marca_id: product, tipo_producto_id: product,
  };
  await page.route("**/api/v1/**", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(page.url()).origin) return route.fallback();
    if (url.pathname.startsWith("/api/v1/productos")) {
      requests.push(url.pathname);
      if (url.pathname === "/api/v1/productos") {
        return route.fulfill({ json: { items: [dto], pagina: 1, tamanio: 100, total: 1 } });
      }
      if (url.pathname === "/api/v1/productos/" + product) return route.fulfill({ json: dto });
    }
    if (url.pathname.startsWith("/api/v1/precios/")) {
      requests.push(url.pathname);
      const status = url.pathname.includes("programacion") ? 429 :
        url.pathname.includes("importacion") ? 401 : 503;
      return route.fulfill({ status, headers: { "Retry-After": "1" }, json: {
        code: status === 401 ? "TOKEN_INVALIDO" : "SERVICIO_NO_DISPONIBLE",
      } });
    }
    return route.fulfill({ status: 403, json: { code: "SCOPE_INSUFICIENTE" } });
  });
  await page.goto("/cupones");
  await login(page);
  await expect(page.getByRole("navigation", { name: "Navegación de la aplicación" })).toBeVisible();
  // Exercise the router while keeping a single authenticated identity and
  // recording both Catalog and Pricing for each route.
  const go = (path: string) => page.evaluate((href) => {
    history.pushState(null, "", href);
    dispatchEvent(new PopStateEvent("popstate"));
  }, path);
  for (const [path, title, needsCatalog] of [
    ["/precios/editar?target=" + product, "Editar precio", true],
    ["/precios/programaciones?target=" + product, "Programaciones de precio", true],
    ["/precios/historico?target=" + product + "&at=2026-11-27T10%3A00", "Precio en una fecha", true],
    ["/precios/importar?target=" + product, "Importar precios", false],
    ["/precios/importaciones/" + batch + "?target=" + product, "Resultado de importación", false],
  ] as const) {
    const start = requests.length;
    await go(path);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    if (title === "Importar precios") {
      await expect(page.getByRole("button", { name: "Descargar plantilla CSV vacía" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Confirmar importación" })).toHaveCount(0);
      expect(requests.slice(start)).toEqual([]);
    }
    if (needsCatalog) {
      await expect.poll(() => requests.slice(start).filter(route => route === "/api/v1/productos/" + product).length).toBeGreaterThan(0);
      await expect.poll(() => requests.slice(start).filter(route => route.startsWith("/api/v1/precios/")).length).toBeGreaterThan(0);
    }
    const catalog = requests.slice(start).filter(route => route.startsWith("/api/v1/productos"));
    expect(catalog.length).toBeLessThanOrEqual(needsCatalog ? 3 : 0);
    expect(catalog.every(route => route === "/api/v1/productos/" + product)).toBe(true);
  }
  await expect.poll(() => requests.filter(route => route.includes(batch)).length).toBeGreaterThan(0);
  await expect(page.getByText("No se pudo actualizar el lote", { exact: true })).toBeVisible();
  const settled = requests.slice();
  await new Promise(resolve => setTimeout(resolve, 25_000));
  expect(requests).toEqual(settled);
  await test.info().attach("peticiones-rutas-secundarias", { body: JSON.stringify(requests), contentType: "application/json" });
});

test("UX-P2-05: preferencias del Dashboard se limpian al cerrar sesión y se aíslan entre usuario A y usuario B", async ({ page }) => {
  await page.route(`http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 5173}/api/v1/inventario/**`, async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/v1/inventario/dashboard") {
      return route.fulfill({
        json: {
          generatedAt: "2026-12-08T10:00:00Z",
          totalSkus: 4,
          totalOnHand: 20,
          totalReserved: 2,
          totalAvailable: 18,
          skusDisponibles: 3,
          skusStockBajo: 1,
          skusAgotados: 0,
          porUbicacion: [],
        },
      });
    }
    if (pathname === "/api/v1/inventario/alertas" || pathname === "/api/v1/inventario/administracion/saldos") {
      return route.fulfill({ json: { items: [], meta: { pagina: 1, tamanio: 20, total: 0, totalPaginas: 0 } } });
    }
    return route.fulfill({ json: { items: [] } });
  });

  // Usuario A inicia sesión y personaliza el Dashboard
  await page.goto("/inventario/dashboard");
  await login(page);
  const personalize = page.getByRole("button", { name: "Personalizar panel" });
  await expect(personalize).toBeVisible();
  await personalize.click();
  const dialog = page.getByRole("dialog", { name: "Personalizar panel" });
  for (let step = 0; step < 3; step += 1) {
    await dialog.getByRole("button", { name: "Subir Traslados", exact: true }).click();
  }
  await dialog.getByLabel("Saldos", { exact: true }).uncheck();
  await dialog.getByRole("group", { name: "Favoritos de acceso rápido" }).getByLabel("Umbrales", { exact: true }).check();
  await dialog.getByRole("button", { name: "Listo" }).click();

  const grid = page.getByLabel("Indicadores de inventario");
  await expect(grid.locator(":scope > *").first()).toContainText("Traslados en tránsito");
  await expect(page.getByRole("main").getByRole("link", { name: "Umbrales" })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("g6:inventario:vista:v1"))).toContain("traslados");

  // Usuario A cierra sesión: sessionStorage debe limpiarse según política
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => sessionStorage.getItem("g6:inventario:vista:v1"))).toBeNull();

  // Usuario B inicia sesión: debe recibir las preferencias limpias por defecto
  dto.usuario.id = "22222222-2222-4222-8222-222222222222";
  fullName = "Gestor Secundario B";
  await login(page);
  await expect(page.getByText("Sesión de Gestor Secundario B", { exact: true })).toBeVisible();
  await expect(grid.locator(":scope > *").first()).toContainText("Unidades disponibles");
  await expect(page.getByRole("main").getByRole("link", { name: "Umbrales" })).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("g6:inventario:vista:v1"))).toBeNull();
});
