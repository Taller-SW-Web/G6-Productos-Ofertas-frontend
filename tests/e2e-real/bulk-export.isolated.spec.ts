import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { assertRealStackPreflight, issueTokenFromTrustedG7, loginViaReactUi } from "./realStackPreflight.ts";

const exportPath = "/api/v1/carga-masiva/productos/exportaciones";
const privatePath = "/internal/v1/bulk-export";
const sku = "BULK-EXPORT-ACTIVE";
const warehouse = "00000000-0000-4000-8000-000000000101";
const branch = "00000000-0000-4000-8000-000000000106";
const product = "e1000000-0000-4000-8000-000000000001";
function exportSheet(bytes: Buffer): string {
  for (let offset = 0; bytes.readUInt32LE(offset) === 0x04034b50;) {
    const size = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const start = offset + 30 + nameLength + bytes.readUInt16LE(offset + 28);
    if (bytes.toString("utf8", offset + 30, offset + 30 + nameLength) === "xl/worksheets/sheet1.xml") {
      expect(bytes.readUInt16LE(offset + 8)).toBe(0);
      return bytes.toString("utf8", start, start + size);
    }
    offset = start + size;
  }
  throw new Error("Falta la hoja del XLSX");
}

async function readRows(page: Page, bytes: Buffer, format: "CSV" | "XLSX") {
  if (format === "CSV") {
    return bytes.toString("utf8").trimEnd().split("\r\n").map(line =>
      Array.from(line.matchAll(/"((?:[^"]|"")*)"(?=,|$)/g), match => match[1]!.replaceAll('""', '"')));
  }
  return page.evaluate((sheet) => {
    const doc = new DOMParser().parseFromString(sheet, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("La hoja del XLSX no es XML válido");
    return Array.from(doc.getElementsByTagName("row"), row =>
      Array.from(row.getElementsByTagName("c"), cell => cell.textContent ?? ""));
  }, exportSheet(bytes));
}

test.describe.serial("Bulk exportación interna", () => {
  test("rutas privadas exigen credencial G6 y quedan fuera del Gateway público", async ({ request }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const headers = { Authorization: "Bearer " + token };
    for (const [service, path, method] of [
      ["catalog-svc", "/productos", "GET"],
      ["catalog-svc", "/variantes", "POST"],
      ["inventory-svc", "/saldos", "GET"],
      ["inventory-svc", "/saldos", "POST"],
      ["pricing-svc", "/precios", "POST"],
    ] as const) {
      const options = { method };
      expect((await request.fetch(env.serviceUrls[service] + privatePath + path, options)).status()).toBe(401);
      expect((await request.fetch(env.serviceUrls[service] + privatePath + path, { ...options, headers })).status()).toBe(401);
      expect((await request.fetch(env.gatewayUrl + privatePath + path, { ...options, headers })).status()).toBe(404);
      expect((await request.fetch(env.gatewayUrl + "/api/v1" + privatePath + path, { ...options, headers })).status()).toBe(404);
    }
  });

  test("INT-01 concilia la respuesta perdida, incluso tras recargar, sin repetir POST", async ({ page, request }) => {
    const env = assertRealStackPreflight();
    const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
    const another = await issueTokenFromTrustedG7(env.g7ApiBase, "otro-gestor@example.test");
    const url = env.gatewayUrl + exportPath;
    const correlationId = randomUUID();
    const query = url + "/por-correlacion/" + correlationId;
    const headers = { Authorization: "Bearer " + token, "X-Correlation-Id": correlationId };
    expect((await request.get(query, { headers })).status()).toBe(404);
    const admission = await request.post(url, { headers, data: { formato: "CSV" } });
    expect(admission.status()).toBe(202);
    const admitted = await admission.json() as { export_id: string };
    expect((await request.get(query, { headers })).status()).toBe(200);
    const replay = await request.post(url, { headers, data: { formato: "CSV" } });
    expect(replay.status()).toBe(202);
    expect(await replay.json()).toMatchObject({ export_id: admitted.export_id });
    expect((await request.post(url, { headers, data: { formato: "XLSX" } })).status()).toBe(409);
    expect((await request.get(query, { headers: { Authorization: "Bearer " + another } })).status()).toBe(404);

    await page.goto("/carga-masiva/descargas");
    await loginViaReactUi(page, "gestor@example.test", "isolated-g7-password");
    let posts = 0;
    let acceptedId: string | undefined;
    await page.route(url, async route => {
      if (route.request().method() !== "POST") return route.continue();
      posts++;
      const response = await route.fetch({ maxRetries: 0 });
      expect(response.status()).toBe(202);
      acceptedId = (await response.json()).export_id;
      await route.abort();
    });
    await page.getByRole("button", { name: "Solicitar exportación" }).click();
    await expect(page.getByText(/No se confirmó el resultado/)).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Recuperar solicitud pendiente" }).click();
    expect(acceptedId).toBeTruthy();
    await expect(page).toHaveURL(new RegExp("export_id=" + acceptedId + "$"));
    expect(posts).toBe(1);
  });

  for (const count of [0, 1, 101, 500]) {
    test(`PostgreSQL y navegador · CSV y XLSX íntegros para ${count} productos`, async ({ page, context, request }) => {
      test.setTimeout(120_000);
      const env = assertRealStackPreflight();
      if (count > 0) {
        const seeded = await request.post(env.g5SeedOrigin + "/__test/seed-bulk-export", { data: { count } });
        expect(seeded.ok(), await seeded.text()).toBe(true);
      }

      const token = await issueTokenFromTrustedG7(env.g7ApiBase, "gestor@example.test");
      const headers = { Authorization: "Bearer " + token };
      const secondPage = await context.newPage();
      await Promise.all([page, secondPage].map(async browserPage => {
        await browserPage.goto("/carga-masiva/descargas");
        await loginViaReactUi(browserPage, "gestor@example.test", "isolated-g7-password");
      }));

      const formats = ["CSV", "XLSX"] as const;
      const files = await Promise.all([page, secondPage].map(async (browserPage, index) => {
        const format = formats[index]!;
        await browserPage.getByRole("radio", { name: format === "CSV" ? "CSV (Valores separados por comas)" : "XLSX (Libro de Excel)", exact: true }).check();
        const [accepted] = await Promise.all([
          browserPage.waitForResponse(response => new URL(response.url()).pathname === exportPath && response.request().method() === "POST"),
          browserPage.getByRole("button", { name: "Solicitar exportación" }).click(),
        ]);
        expect(accepted.status(), await accepted.text()).toBe(202);
        const { export_id: exportId } = await accepted.json() as { export_id: string };
        const url = env.gatewayUrl + exportPath + "/" + exportId;
        await expect.poll(async () => {
          const status = await request.get(url, { headers });
          expect(status.ok()).toBe(true);
          return (await status.json()).status;
        }, { timeout: 35_000 }).toBe("COMPLETED");
        const downloadButton = browserPage.getByRole("button", { name: "Descargar archivo " + format + " consolidado" });
        await expect(downloadButton).toBeEnabled({ timeout: 15_000 });
        const [download, response] = await Promise.all([
          browserPage.waitForEvent("download"),
          browserPage.waitForResponse(result => new URL(result.url()).pathname === exportPath + "/" + exportId + "/archivo"),
          downloadButton.click(),
        ]);
        expect(response.status()).toBe(200);
        expect(response.headers()["content-type"]).toContain(format === "CSV" ? "text/csv" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        expect(download.suggestedFilename()).toMatch(new RegExp("\\." + format.toLowerCase() + "$"));
        return { format, rows: await readRows(browserPage, readFileSync((await download.path())!), format), exportId };
      }));
      expect(files[0]!.exportId).not.toBe(files[1]!.exportId);
      const another = await issueTokenFromTrustedG7(env.g7ApiBase, "otro-gestor@example.test");
      for (const { exportId } of files) {
        const url = env.gatewayUrl + exportPath + "/" + exportId;
        const foreign = { headers: { Authorization: "Bearer " + another } };
        expect((await request.get(url, foreign)).status()).toBe(404);
        expect((await request.get(url + "/archivo", foreign)).status()).toBe(404);
      }
      for (const { rows, format } of files) {
        expect(rows[0]).toContain("product_id");
        expect(rows[0]).toContain("inventory_observed_at");
        const data = rows.slice(1);
        expect(data.every(row => row[1]?.startsWith("BULK-EXPORT-"))).toBe(true);
        expect(data, format).toHaveLength(count === 0 ? 0 : count + 2);
        expect(data.some(row => row[2] === "BULK-EXPORT-INACTIVE")).toBe(count > 0);
        if (count > 0) {
          expect(data.filter(row => row[2] === sku).map(row => [row[0], ...row.slice(8,10), ...row.slice(12,17)]).sort()).toEqual([
            [product, "25", "19", warehouse, "10", "2", "1", "7"],
            [product, "25", "19", branch, "5", "1", "0", "4"],
          ].sort());
          for (const row of data) {
            expect(row.slice(17,21).every(value => Number.isFinite(Date.parse(value)))).toBe(true);
            expect(row.slice(21,24)).toEqual(["", "", ""]);
          }
          for (const row of data.filter(item => !item[2])) expect(row.slice(8,17)).toEqual(Array(9).fill(""));
        }
      }
      await secondPage.close();
    });
  }
});
