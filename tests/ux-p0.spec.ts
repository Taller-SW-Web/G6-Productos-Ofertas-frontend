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
});
