import { test, expect } from '@playwright/test';
import { createHttpAuditRepository } from '../src/features/price-audit/adapters/httpAuditRepository';
import { preparationStatusLabel } from '../src/features/catalog/services/catalogPresentation';

test('QA-02/03: estados de preparación legibles y desconocidos sin códigos técnicos', () => {
  expect(preparationStatusLabel('COMPLETED')).toBe('Completo');
  expect(preparationStatusLabel('PENDING')).toBe('En preparación');
  expect(preparationStatusLabel('REJECTED')).toContain('Consulta el detalle');
  expect(preparationStatusLabel('INTERNAL_FUTURE_STATE')).not.toContain('INTERNAL_FUTURE_STATE');
});

test('QA-01: Enter y cambios posteriores al envío no secuestran el foco', async ({ page }) => {
  await page.goto('/productos/nuevo');
  const price = page.getByLabel(/Precio base inicial/i);
  await price.fill('-15');
  await price.press('Enter');
  const name = page.getByRole('textbox', { name: /^Nombre/ }).first();
  await name.fill('Producto QA');
  await expect(name).toBeFocused();
  await page.getByRole('button', { name: /Guardar borrador/i }).click();
  await name.fill('Producto QA modificado');
  await expect(name).toBeFocused();
  await expect(price).toHaveAttribute('aria-invalid', 'true');
});

test('QA-08/09/12 y X-01: lista legible, alineación, paginación y cierre seguro', async ({ page }) => {
  await page.goto('/caracteristicas/nueva');
  await page.getByRole('combobox', { name: 'Tipo', exact: true }).click();
  await page.getByRole('option', { name: 'Lista', exact: true }).click();
  const input = page.getByLabel('Valores permitidos iniciales');
  const add = page.getByRole('button', { name: 'Agregar valor', exact: true });
  await add.click();
  const before = await input.boundingBox(), button = await add.boundingBox();
  expect(Math.abs(before!.y - button!.y)).toBeLessThan(3);
  await input.fill('Valor legible'); await add.click();
  await expect(page.getByText('1. Valor legible', { exact: true })).toBeVisible();
  const alert = page.getByRole('status').filter({ hasText: 'Regla del tipo seleccionado' });
  await alert.getByRole('button', { name: 'Cerrar mensaje' }).click();
  await expect(alert.getByRole('button', { name: /Mostrar mensaje/ })).toBeVisible();
  await alert.getByRole('button', { name: /Mostrar mensaje/ }).click();
  await expect(alert).toContainText('Regla del tipo seleccionado');
  await page.goto('/productos?tamanio=1');
  const number = page.getByRole('button', { name: '1', exact: true });
  await expect(number).toBeVisible();
  const box = await number.boundingBox(); expect(box!.width).toBeLessThan(45); expect(box!.height).toBeGreaterThanOrEqual(32);
});

for (const status of [500, 503]) {
  test(`QA-06: HTTP ${status} genérico conserva incertidumbre`, async () => {
    const repository = createHttpAuditRepository({ request: async () => Response.json({ code: 'SERVICIO_NO_DISPONIBLE' }, { status, headers: { 'content-type': 'application/problem+json' } }) });
    await expect(repository.requestExport({ format: 'PDF', filters: { sku: '', canal: '', desde: '', hasta: '', usuarioId: '', batchId: '' } }, new AbortController().signal)).rejects.toMatchObject({ kind: 'unknown' });
  });
}
test('QA-06: solo preadmisión tipada permite intento manual posterior', async () => {
  const repository = createHttpAuditRepository({ request: async () => Response.json({ code: 'EXPORTACION_NO_ADMITIDA', status: 503 }, { status: 503, headers: { 'content-type': 'application/problem+json' } }) });
  await expect(repository.requestExport({ format: 'PDF', filters: { sku: '', canal: '', desde: '', hasta: '', usuarioId: '', batchId: '' } }, new AbortController().signal)).rejects.toMatchObject({ kind: 'unavailable' });
});

for (const [status, kind] of [[400, 'configuration'], [401, 'session'], [403, 'forbidden'], [422, 'limit']] as const) {
  test(`QA-06: rechazo contractual HTTP ${status} no conserva incertidumbre`, async () => {
    const repository = createHttpAuditRepository({ request: async () => Response.json({ status }, { status }) });
    await expect(repository.requestExport({ format: 'PDF', filters: { sku: '', canal: '', desde: '', hasta: '', usuarioId: '', batchId: '' } }, new AbortController().signal)).rejects.toMatchObject({ kind });
  });
}

test('QA-06/X-01: preadmisión libera solo su latch; 503 incierto sigue bloqueado al cerrar y recargar', async ({ page }) => {
  let posts = 0;
  await page.route('**/api/v1/auditoria-precios/**', async route => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'POST') {
      posts++;
      await route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ status: 503, code: posts === 1 ? 'EXPORTACION_NO_ADMITIDA' : 'SERVICIO_NO_DISPONIBLE' }) });
    } else await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [], meta: { pagina: 1, tamanio: Number(url.searchParams.get('tamanio') ?? 10), total: 1, totalPaginas: 1 } }) });
  });
  const address = '/tests/harness/audit-adapter.html?http=1&path=' + encodeURIComponent('/precios/auditoria/exportar/pdf');
  await page.goto(address);
  const submit = page.getByRole('button', { name: 'Solicitar PDF', exact: true });
  await expect(submit).toBeEnabled(); await submit.click();
  await expect(page.getByText(/La exportación no fue admitida/)).toBeVisible();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(submit).toBeDisabled();
  const warning = page.getByRole('status').filter({ hasText: 'Solicitud pendiente de reconciliación' });
  await warning.getByRole('button', { name: 'Cerrar mensaje' }).click();
  await expect(submit).toBeDisabled();
  await page.goto(address);
  await expect(submit).toBeDisabled(); expect(posts).toBe(2);
});

for (const width of [360, 390, 768, 1440]) {
  test(`QA-08/09: captura y contraste a ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/caracteristicas/nueva');
    await page.getByRole('combobox', { name: 'Tipo', exact: true }).click();
    await page.getByRole('option', { name: 'Lista', exact: true }).click();
    await page.getByLabel('Valores permitidos iniciales').fill('Valor con acentos áéíóú ñ');
    await page.getByRole('button', { name: 'Agregar valor', exact: true }).click();
    await expect(page.getByText('1. Valor con acentos áéíóú ñ')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const input = await page.getByLabel('Valores permitidos iniciales').boundingBox();
    const add = await page.getByRole('button', { name: 'Agregar valor', exact: true }).boundingBox();
    if (width < 576) expect(add!.y).toBeGreaterThanOrEqual(input!.y + input!.height);
    else expect(Math.abs(input!.y - add!.y)).toBeLessThan(3);
    await page.screenshot({ path: testInfo.outputPath(`caracteristicas-${width}.png`), fullPage: true });
  });
}
