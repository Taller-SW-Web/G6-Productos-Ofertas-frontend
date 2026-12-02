import { expect, test } from "@playwright/test";
import { assertRealStackPreflight, loginViaReactUi } from "./realStackPreflight.ts";

test("8d. Bulk permite volver a solicitar tras el 503 de preadmisión", async ({ page, request }) => {
  const env = assertRealStackPreflight();
  await page.goto("/carga-masiva/descargas");
  await loginViaReactUi(page, "gestor@example.test", "isolated-g7-password");
  const jobs = async () => {
    const result = await request.post(env.g5SeedOrigin + "/__test/pg-query", {
      data: { sql: "SELECT count(*)::int AS total FROM bulk.export_jobs" },
    });
    expect(result.ok(), await result.text()).toBe(true);
    return (await result.json()).rows;
  };
  const before = await jobs();
  for (const format of ["CSV (Valores separados por comas)", "XLSX (Libro de Excel)"]) {
    await page.getByRole("radio", { name: format, exact: true }).check();
    for (let attempt = 0; attempt < 2; attempt++) {
      const [response] = await Promise.all([
        page.waitForResponse(res => res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/v1/carga-masiva/productos/exportaciones"),
        page.getByRole("button", { name: "Solicitar exportación", exact: true }).click(),
      ]);
      expect(response.status()).toBe(503);
      expect(await response.json()).toMatchObject({
        code: "SERVICIO_NO_DISPONIBLE", type: "/errores/bulk-exportacion-no-admitida/v1",
      });
      await expect(page.getByText(/La exportación no fue admitida/)).toBeVisible();
    }
  }
  expect(await jobs()).toEqual(before);
});
