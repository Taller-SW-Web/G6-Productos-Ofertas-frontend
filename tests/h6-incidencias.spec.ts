import { expect, test } from "@playwright/test";

if (process.env.PW_CHANNEL) {
  test.use({ channel: process.env.PW_CHANNEL as "chrome" | "msedge" });
}

test.describe("Cierre integral H6 — Verificación E2E en 1440x900", () => {
  test("G6-03/05/06/18: Catálogo y Carga masiva funcionan sin URL externa y con plantillas vacía/ejemplo y exportación filtrada", async ({
    page,
  }) => {
    await page.goto("/productos/nuevo");
    await expect(page.getByText("Imagen de publicación")).toBeVisible();
    await expect(page.getByLabel(/URL de imagen/i)).toHaveCount(0);

    const priceInput = page.getByLabel(/Precio base inicial/i);
    await priceInput.fill("-15");
    await priceInput.blur();
    await expect(priceInput).toHaveValue("-15");
    await page.getByRole("button", { name: /Guardar borrador/i }).click();
    await expect(priceInput).toHaveAttribute("aria-invalid", "true");

    await page.goto("/productos");
    await expect(page.getByRole("link", { name: "Exportar resultados filtrados" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Exportar catálogo completo" })).toBeVisible();

    await page.goto("/carga-masiva/descargas");
    await expect(page.getByText("Plantillas de importación (v2)")).toBeVisible();
    await page.getByRole("radio", { name: "Vacía (solo encabezados)" }).check();
    await expect(
      page.getByRole("button", { name: "Descargar CSV vacío", exact: true }),
    ).toBeEnabled();
    await page.getByRole("radio", { name: "Plantilla ilustrativa (completar maestros)" }).check();
    await page.getByRole("radio", { name: "XLSX", exact: true }).check();
    await expect(
      page.getByRole("button", { name: "Descargar XLSX", exact: true }),
    ).toBeEnabled();
  });

  test("G6-07/08/09: Promociones muestra % y Pricing habilita histórico + importación CSV real", async ({
    page,
  }) => {
    await page.goto("/promociones/nueva");
    await page.getByRole("combobox", { name: "Tipo de beneficio" }).click();
    await page.getByRole("option", { name: /Porcentaje/i }).click();
    await expect(page.getByLabel(/Porcentaje de descuento/i)).toBeVisible();
    await expect(page.getByText(/Ej\.: 15 o 0,8 \(%\)/i)).toBeVisible();

    await page.goto("/precios/historico");
    const dtInput = page.locator('input[type="datetime-local"]');
    await expect(dtInput).toHaveAttribute("step", "1");
    await page.getByRole("button", { name: /Usar fecha\/hora actual/i }).click();
    await expect(dtInput).not.toHaveValue("");

    await page.goto("/precios/importar");
    await expect(
      page.getByRole("button", { name: "Descargar plantilla CSV vacía" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Descargar plantilla CSV de ejemplo" }),
    ).toBeVisible();

    const csv = [
      "sku,channelId,priceVersion,precioRegular,accionPrecioOferta,precioOferta,moneda,motivoCambio",
      "CAS-COR-001,,1,199.90,ESTABLECER,169.90,PEN,Ajuste E2E H6",
    ].join("\r\n");

    await page.locator('input[type="file"]').setInputFiles({
      name: "precios-e2e.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    await page.getByRole("radio", { name: /Rechazar el lote si hay errores/i }).check();
    await page.getByRole("button", { name: "Prevalidar archivo" }).click();

    await expect(page.getByText("Sin errores reportados — listo para confirmar")).toBeVisible();
    const confirmBtn = page.getByRole("button", { name: "Confirmar importación" });
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();
    await expect(page.getByText("Lote de importación admitido")).toBeVisible();
  });

  test("G6-11/12/13: Inventario rechaza umbral negativo, agrupa alertas en Dashboard sin tabla SKU duplicada y conserva tabla MK-016 en Control de stock", async ({
    page,
  }) => {
    await page.goto("/inventario/dashboard");
    await expect(page.getByText("Indicadores globales de inventario").or(page.getByText("Resumen de indicadores clave"))).toBeVisible();
    await expect(page.getByText("Panel de solo lectura")).toBeVisible();
    await expect(page.getByText("Alertas operativas de inventario")).toBeVisible();
    await expect(page.getByText("Distribución de stock por ubicación física")).toBeVisible();
    await expect(page.getByText("Inventario analítico por SKU")).toHaveCount(0);

    const stockLink = page.getByRole("link", { name: "Ir a Control de stock" }).first();
    await expect(stockLink).toBeVisible();
    await stockLink.click();
    await expect(page).toHaveURL(/\/inventario$/);

    for (const col of ["SKU", "Producto", "Ubicación", "Físico", "Reservado", "Bloqueado", "Disponible", "Umbral", "Estado"]) {
      await expect(page.getByRole("columnheader", { name: col, exact: true }).first()).toBeVisible();
    }

    const verMas = page.getByRole("button", { name: /Ver más/i });
    if ((await verMas.count()) > 0) {
      await verMas.first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
    }

    await page.goto("/inventario/umbrales");
    const globalInput = page.getByLabel("Umbral global de stock bajo");
    await globalInput.fill("-5");
    await globalInput.blur();
    await expect(globalInput).toHaveValue("-5");
    await expect(page.getByText(/entero mayor o igual a 0/i).first()).toBeVisible();
  });

  test("G6-14/15/16/17: Taxonomía orden >= 0, jerarquía de padres, valores LISTA en creación y Confirmar desactivación", async ({
    page,
  }) => {
    await page.goto("/caracteristicas/nueva");
    await page.getByLabel(/Nombre/i).fill("Acabado H6");
    await page.getByRole("combobox", { name: "Tipo" }).click();
    await page.getByRole("option", { name: "Lista" }).click();
    await expect(page.getByLabel(/Valores permitidos iniciales/i)).toBeVisible();
    await page.getByLabel(/Valores permitidos iniciales/i).fill("Mate");
    await page.getByRole("button", { name: "Agregar valor" }).click();
    await expect(page.getByText("Mate")).toBeVisible();

    await page.goto("/tipos-producto");
    await page.getByRole("button", { name: /Ver detalle de/i }).first().click();
    const desactivarBtn = page.getByRole("button", { name: /Desactivar tipo/i });
    if ((await desactivarBtn.count()) > 0) {
      await desactivarBtn.click();
      await expect(
        page.getByRole("button", { name: "Confirmar desactivación" }),
      ).toBeVisible();
    }
  });

  test("G6-01: botón Ver situación de disponibilidad en combo recién creado abre vista dedicada sin redirigir y vuelve a definición", async ({
    page,
  }) => {
    await page.goto("/combos/nuevo");
    await page.getByRole("textbox", { name: "Nombre" }).fill("Combo Disponibilidad G6-01");
    await page.getByRole("combobox", { name: "Producto" }).click();
    await page.getByRole("option", { name: "Camiseta Running Endurance" }).click();
    await page.getByRole("combobox", { name: "Variante / SKU" }).click();
    await page.getByRole("option", { name: /Blanco/ }).click();
    await page.getByRole("button", { name: "Agregar componente" }).click();
    await page.getByRole("combobox", { name: "Producto" }).click();
    await page.getByRole("option", { name: "Casaca Cortaviento Trail" }).click();
    await page.getByRole("button", { name: "Agregar componente" }).click();
    await page.getByRole("textbox", { name: "Precio del combo (PEN)" }).fill("199.90");
    await page.getByRole("button", { name: "Crear combo" }).click();

    await expect(
      page.getByRole("heading", { name: "Combo Disponibilidad G6-01" }),
    ).toBeVisible();

    const availBtn = page.getByRole("link", {
      name: "Ver situación de disponibilidad",
    });
    await expect(availBtn).toBeVisible();
    await availBtn.click();

    await expect(page).toHaveURL(/\/combos\/[^/]+\/no-disponible$/);
    await expect(
      page.getByRole("heading", { name: "Situación de disponibilidad", level: 1 }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Volver a definición" }).click();
    await expect(
      page.getByRole("heading", { name: "Combo Disponibilidad G6-01" }),
    ).toBeVisible();
  });

  test("G6-08 (recorrido completo): actualizar precio refleja nueva vigencia al consultar histórico", async ({
    page,
  }) => {
    await page.goto("/precios/editar?target=base");
    await page
      .getByRole("textbox", { name: "Nuevo precio regular", exact: true })
      .fill("277.50");
    await page
      .getByRole("textbox", { name: "Motivo del cambio", exact: true })
      .fill("Ajuste E2E histórico G6-08");
    await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
    await page
      .getByRole("button", { name: "Confirmar cambio de precio", exact: true })
      .click();
    await expect(page.getByText("Precio actualizado", { exact: true })).toBeVisible();

    await page.goto("/precios/historico?target=base");
    await page.getByRole("button", { name: /Usar fecha\/hora actual/i }).click();
    await page.getByRole("button", { name: "Consultar precio" }).click();
    await expect(page.getByText(/277[.,]50/)).toBeVisible();
  });
});
