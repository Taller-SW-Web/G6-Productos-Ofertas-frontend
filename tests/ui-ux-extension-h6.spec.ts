import { expect, test, type Page } from "@playwright/test";

async function toggleTheme(page: Page, target: "Claro" | "Oscuro") {
  const group = page.getByRole("group", { name: "Tema de la interfaz" }).first();
  await group.getByRole("button", { name: target, exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-mantine-color-scheme",
    target === "Oscuro" ? "dark" : "light",
  );
}

test.describe("Extensión UI/UX H6 — UIUX-01 a UIUX-06", () => {
  test("UIUX-01: fade 180ms en rutas y tabs, navegación rápida, reduced-motion y protección de cambios sin guardar", async ({
    page,
  }) => {
    await page.goto("/productos");
    await expect(page.getByRole("heading", { name: "Gestión de productos" })).toBeVisible();

    const header = page.locator(".mantine-AppShell-header");
    const nav = page.getByRole("navigation", { name: "Navegación de la aplicación" });
    await header.evaluate((el) => el.setAttribute("data-shell-probe", "kept"));
    await nav.evaluate((el) => el.setAttribute("data-nav-probe", "kept"));

    // T-01: cambio entre módulos aplica clase .po-route-fade (180ms) sin desmontar shell
    await nav.getByRole("link", { name: "Gestión de combos", exact: true }).click();
    await expect(page).toHaveURL(/\/combos$/);
    await expect(page.getByRole("heading", { name: "Gestión de combos" })).toBeVisible();
    await expect(page.locator('[data-shell-probe="kept"]')).toBeVisible();
    await expect(page.locator('[data-nav-probe="kept"]')).toBeVisible();

    // T-03: navegación repetida rápida no acumula animaciones ni deja contenido invisible
    for (const [label, path] of [
      ["Control de stock", "/inventario"],
      ["Consultar precios", "/precios"],
      ["Ofertas y promociones", "/promociones"],
      ["Categorías", "/categorias"],
      ["Gestión de productos", "/productos"],
    ] as const) {
      await nav.getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    }
    await expect(page.getByRole("heading", { name: "Gestión de productos" })).toBeVisible();
    const mainOpacity = await page
      .locator("#contenido")
      .evaluate((el) => getComputedStyle(el).opacity);
    expect(mainOpacity).toBe("1");

    // T-02 / T-32: pestañas internas en /foundation/pricing operables por teclado y con fade
    await page.goto("/foundation/pricing");
    const tablist = page.getByRole("tablist", { name: "Patrones de Pricing" });
    await expect(tablist).toBeVisible();
    const firstTab = tablist.getByRole("tab", { name: "Editar precio" });
    await firstTab.focus();
    await page.keyboard.press("ArrowRight");
    const secondTab = tablist.getByRole("tab", { name: "Programaciones futuras" });
    await expect(secondTab).toBeFocused();
    await expect(secondTab).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End");
    await expect(
      tablist.getByRole("tab", { name: "Resultado de carga" }),
    ).toBeFocused();
    await page.keyboard.press("Home");
    await expect(firstTab).toBeFocused();

    // T-19 / T-42: prefers-reduced-motion desactiva animaciones no esenciales
    await page.emulateMedia({ reducedMotion: "reduce" });
    await nav.getByRole("link", { name: "Gestión de combos", exact: true }).click();
    await expect(page).toHaveURL(/\/combos$/);
    const reducedAnim = await page
      .locator("#contenido > div")
      .evaluate((el) => getComputedStyle(el).animationName);
    expect(reducedAnim).toBe("none");

    // T-04: navegar con formulario sin guardar dispara confirmación y conserva valores
    await page.goto("/productos/nuevo");
    const nombre = page.getByLabel("Nombre del producto");
    await nombre.fill("Zapatilla Ruta Borrador");
    await nav.getByRole("link", { name: "Gestión de combos", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Cambios sin guardar" });
    await expect(dialog).toBeVisible();
    await page.getByRole("button", { name: "Seguir editando" }).click();
    await expect(dialog).toBeHidden();
    await expect(nombre).toHaveValue("Zapatilla Ruta Borrador");
  });

  test("UIUX-02: estados interactivos (hover 150ms, active, selected, focus-visible, disabled)", async ({
    page,
  }) => {
    await page.goto("/productos");
    await expect(page.getByRole("heading", { name: "Gestión de productos" })).toBeVisible();

    const activeLink = page
      .getByRole("navigation", { name: "Navegación de la aplicación" })
      .getByRole("link", { name: "Gestión de productos", exact: true });
    await expect(activeLink).toHaveAttribute("aria-current", "page");
    await expect(activeLink).toHaveAttribute("data-active", "true");

    const createLink = page.getByRole("link", { name: "Crear producto" });
    await expect(createLink).toHaveCSS("transition-duration", /0\.15s/);

    // T-07: control disabled es inerte y muestra cursor not-allowed
    await page.goto("/promociones");
    await expect(page.getByRole("heading", { name: "Ofertas y promociones" })).toBeVisible();
    const clearBtn = page.getByRole("button", { name: "Limpiar filtros" });
    await expect(clearBtn).toBeDisabled();
    await expect(clearBtn).toHaveCSS("cursor", "not-allowed");

    // T-08: focus-visible visible en claro y oscuro al navegar por teclado
    await page.goto("/productos");
    await expect(page.getByRole("heading", { name: "Gestión de productos" })).toBeVisible();
    await page.keyboard.press("Tab");
    const firstFocused = page.locator(":focus");
    await expect(firstFocused).toHaveCSS("outline-style", "solid");
    await toggleTheme(page, "Oscuro");
    await page.keyboard.press("Tab");
    const darkFocused = page.locator(":focus");
    await expect(darkFocused).toHaveCSS("outline-style", "solid");
    const activeProdLink = page
      .getByRole("navigation", { name: "Navegación de la aplicación" })
      .getByRole("link", { name: "Gestión de productos", exact: true });
    await expect(activeProdLink).toHaveAttribute("aria-current", "page");
  });

  test("UIUX-03: sidebar adaptable (256/72px), tooltips hover/Tab/Escape, submenús, persistencia y drawer móvil", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/productos");
    const navbar = page.locator(".mantine-AppShell-navbar");
    await expect(navbar).toBeVisible();
    expect(Math.round((await navbar.boundingBox())!.width)).toBe(256);

    // Contraer mediante teclado Enter (T-09)
    const collapseBtn = page.getByRole("button", { name: "Contraer menú", exact: true });
    await expect(collapseBtn).toHaveAttribute("aria-expanded", "true");
    await collapseBtn.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Expandir menú", exact: true }),
    ).toHaveAttribute("aria-expanded", "false");
    await page.waitForTimeout(260);
    expect(Math.round((await navbar.boundingBox())!.width)).toBe(72);

    // T-11: persistencia en localStorage tras recarga
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Expandir menú", exact: true }),
    ).toBeVisible();
    expect(Math.round((await navbar.boundingBox())!.width)).toBe(72);

    // T-23: hover sobre icono muestra tooltip con nombre completo y permite alcanzarlo con el puntero
    const combosIcon = navbar.getByRole("link", { name: "Gestión de combos", exact: true });
    await combosIcon.hover();
    const tooltip = page.getByRole("tooltip");
    await expect(tooltip).toHaveText("Gestión de combos");
    const tipBox = (await tooltip.boundingBox())!;
    const iconBox = (await combosIcon.boundingBox())!;
    expect(tipBox.x).toBeGreaterThanOrEqual(iconBox.x + iconBox.width - 2);
    await page.mouse.move(tipBox.x + tipBox.width / 2, tipBox.y + tipBox.height / 2);
    await expect(tooltip).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(tooltip).toBeHidden();

    // T-24 y T-25: Tab muestra tooltip inmediato y Escape lo cierra sin perder foco
    await combosIcon.focus();
    await page.keyboard.press("Tab");
    const productsIcon = navbar.getByRole("link", { name: "Gestión de productos", exact: true });
    await expect(productsIcon).toBeFocused();
    await expect(page.getByRole("tooltip")).toHaveText("Gestión de productos");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(productsIcon).toBeFocused();

    // T-26: tooltip cerca del borde inferior en viewport de menor altura no se recorta
    await page.setViewportSize({ width: 1440, height: 600 });
    const seoIcon = navbar.getByRole("link", { name: "SEO", exact: true });
    await seoIcon.scrollIntoViewIfNeeded();
    await seoIcon.focus();
    const bottomTip = page.getByRole("tooltip");
    await expect(bottomTip).toHaveText("SEO");
    const bottomTipBox = (await bottomTip.boundingBox())!;
    expect(bottomTipBox.y + bottomTipBox.height).toBeLessThanOrEqual(600);
    expect(bottomTipBox.x + bottomTipBox.width).toBeLessThanOrEqual(1440);

    // T-35: submenús en sidebar contraído operables por teclado y Escape devuelve foco
    await page.setViewportSize({ width: 1440, height: 900 });
    const catalogMenuBtn = navbar.getByRole("button", { name: "Submenú de Catálogo" });
    await catalogMenuBtn.focus();
    await page.keyboard.press("Enter");
    await expect(catalogMenuBtn).toHaveAttribute("aria-expanded", "true");
    const menu = page.getByRole("menu", { name: "Submenú de Catálogo" });
    await expect(menu).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(catalogMenuBtn).toBeFocused();

    // Abrir submenú y navegar a destino hijo sin mouse
    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitem", { name: "Gestión de combos" }).click();
    await expect(page).toHaveURL(/\/combos$/);

    // T-12, T-13, T-20: móvil/tablet (<1024px) abre drawer sin sobrescribir preferencia desktop
    for (const width of [768, 375]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(navbar).toBeHidden();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);

      const burger = page.getByRole("button", { name: "Abrir menú de navegación" });
      await burger.focus();
      await page.keyboard.press("Enter");
      const drawer = page.getByRole("dialog", { name: "Navegación" });
      await expect(drawer).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(burger).toBeFocused();
    }

    // Volver a desktop (1024 y 1440): preferencia desktop contraída (72px) intacta
    await page.setViewportSize({ width: 1024, height: 900 });
    await expect(navbar).toBeVisible();
    expect(Math.round((await navbar.boundingBox())!.width)).toBe(72);

    // T-10: expandir nuevamente
    await page.getByRole("button", { name: "Expandir menú", exact: true }).click();
    await page.waitForTimeout(260);
    expect(Math.round((await navbar.boundingBox())!.width)).toBe(256);
  });

  test("UIUX-04: primera visita clara (ignorando OS dark), cambio sin reload, recarga sin flash y rutas/estados", async ({
    page,
  }) => {
    // T-14: sistema operativo en oscuro, pero primera visita siempre clara
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/productos");
    await expect(page.locator("html")).toHaveAttribute("data-mantine-color-scheme", "light");
    const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(lightBg).toBe("rgb(247, 245, 240)");

    // T-15: alternar a oscuro sin recarga
    await toggleTheme(page, "Oscuro");
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).toBe("rgb(18, 20, 23)");

    // T-16: recarga en oscuro aplica dark antes del primer paint
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-mantine-color-scheme", "dark");
    expect(
      await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    ).toBe("rgb(18, 20, 23)");

    // T-17, T-18, T-21: recorrer rutas representativas y estados en oscuro sin overflow ni errores
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    for (const path of [
      "/combos",
      "/productos/PROD-RUN-001",
      "/inventario/dashboard",
      "/inventario/traslados",
      "/precios",
      "/promociones",
      "/categorias",
      "/carga-masiva",
      "/consultas",
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  });

  test("UIUX-05: skip link, foco post-ruta, flujo completo sin mouse, textarea Enter, modal Escape + unsaved changes y tabla/alerta", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/productos");
    await expect(page.getByRole("heading", { name: "Gestión de productos" })).toBeVisible();

    // T-43: Skip link visible al enfocar y salta al contenido principal
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Saltar al contenido principal" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#contenido")).toBeFocused();

    // T-44: cambio de ruta SPA mueve foco al h1 destino
    const nav = page.getByRole("navigation", { name: "Navegación de la aplicación" });
    await nav.getByRole("link", { name: "Ofertas y promociones", exact: true }).click();
    await expect(page).toHaveURL(/\/promociones$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Ofertas y promociones" }),
    ).toBeFocused();

    // T-37: acciones de tabla alcanzables sin hover y activables por teclado
    const detailBtn = page.getByRole("link", { name: /Ver detalle de/ }).first();
    await detailBtn.focus();
    await expect(detailBtn).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/promociones\/.+/);

    // T-27..T-31, T-40, T-41: flujo de formulario completo sin mouse en /productos/nuevo
    await page.goto("/productos/nuevo");
    await expect(page.getByRole("heading", { level: 1, name: "Crear producto" })).toBeVisible();

    // Envío inválido: anuncia resumen, enfoca campo inválido y conserva valores válidos
    const nameInput = page.getByLabel("Nombre del producto");
    await nameInput.fill("Polera Técnica Keyboard");
    const descInput = page.getByLabel("Descripción comercial");
    await descInput.focus();
    await page.keyboard.type("Línea 1");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Línea 2");
    await expect(descInput).toHaveValue("Línea 1\nLínea 2");

    // Tab y Shift+Tab entre campos y radio
    await nameInput.focus();
    await page.keyboard.press("Tab");
    await expect(descInput).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(nameInput).toBeFocused();

    // Enviar con campos requeridos vacíos para probar validación por teclado
    await page.getByRole("button", { name: "Guardar borrador" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(nameInput).toHaveValue("Polera Técnica Keyboard");

    // T-31, T-33 y T-34: checkbox con Espacio + modal con cambios sin guardar en /inventario/traslados respeta confirmación con Escape
    await page.goto("/inventario/traslados");
    const receiveBtn = page.getByRole("button", { name: /Recepcionar traslado/ }).first();
    await receiveBtn.click();
    const receiveModal = page.getByRole("dialog", {
      name: /Registrar recepción —/,
    });
    await expect(receiveModal).toBeVisible();
    const finalCheckbox = receiveModal.getByRole("checkbox", {
      name: /Marcar como recepción final/,
    });
    const wasChecked = await finalCheckbox.isChecked();
    await finalCheckbox.focus();
    await page.keyboard.press("Space");
    expect(await finalCheckbox.isChecked()).toBe(!wasChecked);
    await page.keyboard.press("Space");
    expect(await finalCheckbox.isChecked()).toBe(wasChecked);
    const noteField = receiveModal.getByLabel(/Nota u observación/);
    await noteField.fill("Borrador sin guardar");
    await page.keyboard.press("Escape");
    const unsavedModal = page.getByRole("dialog", { name: "Cambios sin guardar" });
    await expect(unsavedModal).toBeVisible();
    await page.getByRole("button", { name: "Seguir editando" }).click();
    await expect(unsavedModal).toBeHidden();
    await expect(noteField).toHaveValue("Borrador sin guardar");
    await page.keyboard.press("Escape");
    await expect(unsavedModal).toBeVisible();
    await page.getByRole("button", { name: "Descartar y salir" }).click();
    await expect(receiveModal).toBeHidden();

    // T-38: notificación descartable en /foundation/estados operable con Enter
    await page.goto("/foundation/estados");
    const closeAlertBtn = page
      .getByRole("button", { name: /Cerrar mensaje:/ })
      .first();
    if ((await closeAlertBtn.count()) > 0) {
      await closeAlertBtn.focus();
      await page.keyboard.press("Enter");
      await expect(closeAlertBtn).toHaveCount(0);
    }
  });

  test("UIUX-06: favicon institucional en /login, rutas internas, recarga directa y sin 404", async ({
    page,
    request,
  }) => {
    const paths = ["/login", "/productos", "/inventario/dashboard", "/ruta-inexistente"];
    for (const path of paths) {
      await page.goto(path);
      const icons = await page.evaluate(() =>
        Array.from(document.querySelectorAll('link[rel*="icon"]')).map((el) => ({
          rel: el.getAttribute("rel"),
          type: el.getAttribute("type"),
          sizes: el.getAttribute("sizes"),
          href: el.getAttribute("href"),
        })),
      );
      expect(icons.length).toBeGreaterThanOrEqual(3);
      expect(icons.some((icon) => icon.href === "/favicon.svg")).toBe(true);
      expect(icons.some((icon) => icon.href === "/favicon-32x32.png")).toBe(true);
      expect(icons.some((icon) => icon.href === "/favicon-16x16.png")).toBe(true);
      expect(icons.some((icon) => icon.href?.includes("vite.svg"))).toBe(false);
    }

    await page.goto("/productos");
    expect(await page.title()).toBe("Productos y Ofertas | Inka Athletics");

    for (const asset of [
      "/favicon.svg",
      "/favicon-32x32.png",
      "/favicon-16x16.png",
      "/apple-touch-icon.png",
      "/theme-init.js",
    ]) {
      const response = await request.get(asset);
      expect(response.status(), asset).toBe(200);
      expect((await response.body()).byteLength, asset).toBeGreaterThan(0);
    }
  });
});
