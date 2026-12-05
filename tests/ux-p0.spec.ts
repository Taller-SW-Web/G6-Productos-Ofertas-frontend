import { expect, test } from "@playwright/test";

test.describe("H6-06 UX-P0: errores, skeleton contextual, validación/foco, salida segura y debounce", () => {
  test("UX-P0-04 y UX-P0-05: valida con summary, enfoca el primer campo inválido y protege cambios sin guardar", async ({
    page,
  }) => {
    await page.goto("/productos/nuevo");

    const nameInput = page.getByLabel(/Nombre del producto/);
    const descInput = page.getByLabel(/Descripción comercial/);

    // Ingresa descripción válida pero deja nombre vacío para verificar preservación y foco
    await descInput.fill("Polera técnica con costura plana");
    await page.getByRole("button", { name: "Guardar borrador" }).click();

    await expect(
      page.getByText(/Revisa los campos marcados antes de continuar/),
    ).toBeVisible();
    await expect(nameInput).toBeFocused();
    await expect(descInput).toHaveValue("Polera técnica con costura plana");

    // UX-P0-05: al intentar salir por navegación lateral con cambios sin guardar, solicita confirmación
    await page.getByRole("link", { name: "Control de stock" }).click();
    await expect(
      page.getByRole("dialog", { name: "Cambios sin guardar" }),
    ).toBeVisible();

    // Al elegir "Seguir editando", conserva ruta y datos ingresados
    await page.getByRole("button", { name: "Seguir editando" }).click();
    await expect(page).toHaveURL(/\/productos\/nuevo/);
    await expect(descInput).toHaveValue("Polera técnica con costura plana");

    // Al confirmar descarte, permite salir a Control de stock
    await page.getByRole("link", { name: "Control de stock" }).click();
    await page.getByRole("button", { name: "Descartar y salir" }).click();
    await expect(page).toHaveURL(/\/inventario$/);
  });

  test("UX-P0-02 y UX-P0-04 en Umbrales: valida umbral vacío con foco y protege salida con cambios", async ({
    page,
  }) => {
    await page.goto("/inventario/umbrales");

    const globalInput = page.getByRole("textbox", {
      name: "Umbral global de stock bajo",
    });
    await expect(globalInput).toBeVisible();

    await globalInput.fill("");
    await page.getByRole("button", { name: "Guardar umbral global" }).click();

    await expect(page.getByRole("alert")).toContainText(
      /Umbral global de stock bajo/,
    );
    await expect(
      page.getByText("Ingresa un entero mayor o igual a 0 para el umbral global.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(globalInput).toBeFocused();

    // Editar umbral válido dispara protección de salida si se navega sin guardar
    await globalInput.fill("7");
    await page.getByRole("link", { name: "Gestión de productos" }).click();
    await expect(
      page.getByRole("dialog", { name: "Cambios sin guardar" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Seguir editando" }).click();
    await expect(globalInput).toHaveValue("7");
  });

  test("UX-P0-05 permite salir después de restaurar los valores del producto", async ({ page }) => {
    await page.goto("/productos/PROD-MOCH-001/editar");
    const name = page.getByLabel("Nombre del producto");
    const initial = "Mochila Deportiva Endurance";
    await expect(name).toHaveValue(initial);
    await name.fill("Mochila con edición pendiente");
    const stockLink = page.getByRole("link", { name: "Control de stock" });
    const unsaved = page.getByRole("dialog", { name: "Cambios sin guardar" });
    await stockLink.click();
    await expect(unsaved).toBeVisible();
    await unsaved.getByRole("button", { name: "Seguir editando" }).click();
    await name.fill(initial);
    await stockLink.click();
    await expect(page).toHaveURL(/\/inventario$/);
    await expect(unsaved).toHaveCount(0);
  });

  test("UX-P0-07 en Inventario: búsqueda con debounce actualiza el listado sin perder contexto", async ({
    page,
  }) => {
    await page.goto("/inventario");
    const searchInput = page.getByRole("textbox", {
      name: "Buscar SKU o producto",
    });
    await searchInput.fill("Medias");
    await expect(page.getByText("MED-CP-U-BLK")).toBeVisible();
    await expect(page.getByText("ZAP-TRL-40-BLK")).not.toBeVisible();
  });

  test("UX-P0-02: el skeleton real muestra shimmer horizontal y respeta reduced-motion", async ({
    page,
  }) => {
    const skeletonUrl =
      "/productos/PROD-RUN-001?modoRevision=1&escenario=loading";

    // Extiende la espera del fixture local para observar dos ciclos completos.
    await page.addInitScript(() => {
      const schedule = window.setTimeout.bind(window);
      Object.defineProperty(window, "setTimeout", {
        value: (handler: TimerHandler, delay?: number, ...args: unknown[]) =>
          schedule(handler, delay === 800 ? 5200 : delay, ...args),
      });
      let sweeps = 0;
      document.addEventListener("animationiteration", (event) => {
        const block = document.querySelector(
          '[data-testid="page-skeleton"][aria-label="Cargando detalle del producto..."] .mantine-Skeleton-root',
        );
        if (event.target === block && event.pseudoElement === "::after") {
          document.documentElement.dataset.shimmerSweeps = String(++sweeps);
        }
      });
    });
    await page.goto(skeletonUrl, { waitUntil: "commit" });
    const block = page
      .getByRole("status", { name: "Cargando detalle del producto..." })
      .locator(".mantine-Skeleton-root")
      .first();
    await expect(block).toBeVisible();

    const animation = await block.evaluate((element) => {
      const style = getComputedStyle(element, "::after");
      return {
        duration: style.animationDuration,
        name: style.animationName,
        background: style.backgroundImage,
      };
    });
    expect(animation).not.toBeNull();
    expect(animation?.duration).toBe("1.8s");
    expect(animation?.name).not.toBe("none");
    expect(animation?.background).toContain("linear-gradient");

    await expect(page.locator("html")).toHaveAttribute(
      "data-shimmer-sweeps",
      /^[2-9][0-9]*$/,
    );

    await expect(page.getByTestId("page-skeleton")).toBeHidden();
    await expect(
      page.getByRole("heading", { name: "Camiseta Running Endurance" }),
    ).toBeVisible();

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(skeletonUrl, { waitUntil: "commit" });
    await expect(block).toBeVisible();
    const reducedAnimation = await block.evaluate((element) => {
      const style = getComputedStyle(element, "::after");
      return {
        duration: style.animationDuration,
        name: style.animationName,
        transform: style.transform,
      };
    });
    expect(reducedAnimation).not.toBeNull();
    expect(reducedAnimation?.name).toBe("none");
    expect(reducedAnimation?.duration).toBe("0s");
    expect(reducedAnimation?.transform).toBe("none");
  });
});
