import { expect, test, type Page } from "@playwright/test";
import type { CategoryRepository } from "../src/features/taxonomy/services/categoryRepository";
import { evidencePath } from "./support/evidence";

async function capture(page: Page, name: string) {
  if (process.env.G6_CAPTURE_TAXONOMY === "1") {
    await page.screenshot({ path: evidencePath(`${name}.png`), animations: "disabled" });
  }
}

async function dismiss(page: Page, title: string) {
  const button = page.getByRole("button", { name: `Cerrar mensaje: ${title}` });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: title })).toHaveCount(0);
}

test("MK-008 alta conserva el comprobante y solo abre otra alta a petición", async ({ page }) => {
  await page.goto("/categorias/nueva");
  const name = page.getByRole("textbox", { name: "Nombre", exact: true });
  const description = page.getByLabel("Descripción (opcional)");
  const save = page.getByRole("button", { name: "Crear categoría", exact: true });
  await name.fill("Accesorios de senderismo");
  await description.fill("Categoría comprobada en la prueba de interfaz");
  await save.click();
  const dialog = page.getByRole("dialog", { name: "Confirmar slug SEO" });
  await expect(dialog.getByLabel("Slug (URL)")).toHaveValue("accesorios-de-senderismo");
  await dialog.getByRole("button", { name: "Crear categoría" }).click();

  await expect(page.getByRole("status").filter({ hasText: "Categoría creada" })).toBeVisible();
  await capture(page, "01-alta-aviso");
  await dismiss(page, "Categoría creada");
  await expect(page.getByRole("heading", { name: "Crear categoría" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Comprobante de creación" })).toBeVisible();
  await expect(page.getByText(/Se creó «Accesorios de senderismo»/)).toBeVisible();
  await expect(save).toHaveCount(0);
  await capture(page, "02-alta-comprobante");

  await page.getByRole("button", { name: "Crear otra categoría" }).click();
  await expect(name).toHaveValue("");
  await expect(description).toHaveValue("");
  await expect(save).toBeEnabled();
  await expect(page.getByRole("heading", { name: "Comprobante de creación" })).toHaveCount(0);
});

test("MK-008 reactivación relee el estado y lo conserva al cerrar", async ({ page }) => {
  await page.goto("/categorias/casual/desactivar");
  await page.getByRole("button", { name: "Solicitar desactivación" }).click();
  await page.getByRole("button", { name: "Solicitar baja" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Baja confirmada" })).toBeVisible();
  await page.goto("/categorias/casual");
  await expect(page.getByText("Inactivo", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Reactivar", exact: true }).click();

  await expect(page.getByRole("status").filter({ hasText: "Categoría reactivada" })).toBeVisible();
  await expect(page.getByText("Activo", { exact: true })).toBeVisible();
  await capture(page, "03-reactivacion-aviso");
  await dismiss(page, "Categoría reactivada");
  await expect(page.getByRole("heading", { name: "Información general" })).toBeFocused();
  await expect(page.getByText("Activo", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reactivar", exact: true })).toHaveCount(0);
  await capture(page, "04-reactivacion-vigente");
});

test("MK-009 alta y edición conservan los nombres confirmados al descartar el aviso", async ({ page }) => {
  await page.goto("/caracteristicas/nueva");
  await page.getByRole("textbox", { name: "Nombre", exact: true }).fill("Textura de superficie");
  await page.getByRole("button", { name: "Crear característica", exact: true }).click();
  await dismiss(page, "Característica creada");
  await expect(page.getByRole("heading", { name: "Crear característica" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Comprobante de creación" })).toBeVisible();
  await expect(page.getByText(/Se creó «Textura de superficie»/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Crear característica", exact: true })).toHaveCount(0);
  await capture(page, "05-caracteristica-alta");

  await page.goto("/caracteristicas/talla/editar");
  await page.getByRole("textbox", { name: "Nombre", exact: true }).fill("Talla comercial");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await dismiss(page, "Característica actualizada");
  await expect(page.getByRole("heading", { name: "Editar característica" })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Comprobante de edición" })).toBeVisible();
  await expect(page.getByText(/Se actualizó «Talla comercial»/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
  await capture(page, "06-caracteristica-edicion");
});

test("MK-008 edición mantiene el bloqueo con lectura fallida u obsoleta y solo vuelve a leer", async ({ page }) => {
  await page.goto("/categorias/calzado/editar");
  const name = page.getByRole("textbox", { name: "Nombre", exact: true });
  await expect(name).toHaveValue("Calzado");
  await page.evaluate(async () => {
    const path = "/src/features/taxonomy/services/categoryService.ts";
    const { categoryService }: { categoryService: CategoryRepository } = await import(path);
    const update = categoryService.actualizar.bind(categoryService);
    const read = categoryService.obtener.bind(categoryService);
    const previous = await read("calzado");
    let writes = 0;
    let reads = 0;
    categoryService.actualizar = async (input, signal) => {
      writes++;
      sessionStorage.setItem("taxonomy-test-writes", String(writes));
      const result = await update(input, signal);
      return writes === 1 ? { ...result, actualizadaSinLectura: true } : result;
    };
    categoryService.obtener = async (...args) => {
      if (writes === 0 || args[0] !== "calzado") return read(...args);
      reads++;
      if (reads === 1) throw new Error("Lectura de prueba no disponible");
      if (reads === 2) return previous;
      return read(...args);
    };
  });

  await name.fill("Calzado especializado");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  const warning = page.getByRole("status").filter({ hasText: "Cambios confirmados, lectura pendiente" });
  const reconcile = page.getByRole("button", { name: "Reconciliar lectura" });
  const close = warning.getByRole("button", { name: /Cerrar mensaje/ });
  await expect(warning).toBeVisible();
  await expect(close).toHaveCount(1);
  await close.click();
  await expect(warning).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("taxonomy-test-writes"))).toBe("1");
  await warning.getByRole("button", { name: "Mostrar mensaje" }).click();
  await expect(reconcile).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar de nuevo" })).toHaveCount(0);
  await capture(page, "07-edicion-conciliacion");

  await reconcile.click();
  await expect(warning).toContainText("Lectura de prueba no disponible");
  await reconcile.click();
  await expect(warning).toContainText("La lectura actual no confirma todos los campos");
  await expect(close).toHaveCount(1);
  await close.click();
  await expect(warning).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("taxonomy-test-writes"))).toBe("1");
  await warning.getByRole("button", { name: "Mostrar mensaje" }).click();
  await expect(reconcile).toBeVisible();
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);

  await reconcile.click();
  await expect(warning).toHaveCount(0);
  await dismiss(page, "Categoría actualizada");
  await expect(page.getByRole("heading", { name: "Comprobante de edición" })).toBeVisible();
  await expect(page.getByText(/Se actualizaron los datos de «Calzado especializado»/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Editar categoría" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("taxonomy-test-writes"))).toBe("1");
  await capture(page, "08-edicion-comprobante");

  await page.getByRole("button", { name: "Editar de nuevo" }).click();
  await expect(name).toHaveValue("Calzado especializado");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("button", { name: "Cerrar mensaje: Categoría actualizada" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Categoría actualizada" }))
    .toContainText("Calzado especializado");
  expect(await page.evaluate(() => sessionStorage.getItem("taxonomy-test-writes"))).toBe("2");
});
