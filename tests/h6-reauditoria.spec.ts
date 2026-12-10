import { test, expect } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`P1-03: evidencia de Catálogo, Bulk, Inventario y Taxonomía a ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const capture = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole('dialog').evaluateAll(async dialogs => {
        const finiteAnimations = dialogs.flatMap(dialog => dialog.getAnimations({ subtree: true }))
          .filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity);
        await Promise.all(finiteAnimations.map(animation => animation.finished.catch(() => undefined)));
      });
      for (const dialog of await page.getByRole('dialog').all()) {
        await expect(dialog).toHaveCSS('opacity', '1');
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(`${name}-${width}.png`), fullPage: true, animations: 'disabled' });
    };
    await page.goto('/productos/nuevo');
    const price = page.getByLabel(/Precio base inicial/i);
    await price.fill('-15'); await price.press('Enter');
    const name = page.getByRole('textbox', { name: /^Nombre/ }).first();
    await name.fill('Producto QA de foco');
    await page.getByRole('button', { name: /Guardar borrador/i }).click();
    await name.fill('Producto QA: edición libre después del error');
    await expect(name).toBeFocused(); await capture('qa01-foco-validacion');
    await page.goto('/productos/PROD-RUN-001/variantes/VAR-RUN-NEG-S');
    await page.getByRole('button', { name: 'Reactivar', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).not.toContainText('COMPLETED');
    await expect(page.getByText('COMPLETED', { exact: true })).toHaveCount(0);
    await expect(dialog).toContainText('Medidas'); await capture('qa02-03-reactivacion');
    await page.goto('/carga-masiva/descargas');
    await expect(page.getByText('Plantillas de importación', { exact: true })).toBeVisible();
    await expect(page.getByText('Plantillas de importación (v2)', { exact: true })).toHaveCount(0);
    await capture('qa05-plantillas');
    await page.goto('/inventario/dashboard');
    await expect(page.getByText('Inventario analítico por SKU')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Ir a Control de stock', exact: true }).first()).toBeVisible();
    await expect(page.getByLabel('Indicadores de inventario')).toBeVisible();
    await expect(page.getByText('Consultando alertas…', { exact: true })).toHaveCount(0);
    const distribution = page.getByRole('region', { name: 'Desplazar distribución por ubicación' });
    await expect(distribution.getByRole('row')).toHaveCount(5);
    const locationSize = await distribution.getByRole('cell', { name: /Almacén Central Lima/ }).boundingBox();
    expect(locationSize!.width).toBeGreaterThanOrEqual(230);
    const dimensions = await distribution.evaluate(element => ({ viewport: element.clientWidth, content: element.scrollWidth }));
    expect(dimensions.content > dimensions.viewport).toBe(width === 390);
    await capture('qa07-dashboard');
    const distributionSection = page.getByRole('region', { name: 'Distribución de stock por ubicación física', exact: true });
    await distributionSection.screenshot({ path: info.outputPath(`p101-distribucion-${width}.png`), animations: 'disabled' });
    if (width === 390) {
      await distribution.evaluate(element => { element.scrollLeft = element.scrollWidth; });
      await distribution.getByRole('columnheader', { name: 'SKUs por estado' }).scrollIntoViewIfNeeded();
      await expect(distribution.getByRole('columnheader', { name: 'SKUs por estado' })).toBeInViewport();
      expect(await distribution.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
      await distributionSection.screenshot({ path: info.outputPath(`p101-distribucion-desplazada-${width}.png`), animations: 'disabled' });
    }
    await page.goto('/caracteristicas/nueva');
    const infoAlert = page.getByRole('status').filter({ hasText: 'Datos simulados' });
    await expect(infoAlert).toBeVisible();
    await infoAlert.getByRole('button', { name: 'Cerrar mensaje' }).click();
    await expect(infoAlert).toHaveCount(0);
    await capture('p102-informativo-cerrado');
    await page.goto('/inventario');
    await expect(page.getByRole('columnheader', { name: 'SKU', exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver detalle', exact: true }).first()).toBeVisible();
    await capture('qa12-control-stock');
    await page.goto('/productos?tamanio=1');
    const pagination = page.getByRole('button', { name: '1', exact: true });
    await expect(pagination).toBeVisible();
    const size = await pagination.boundingBox();
    expect(size!.width).toBeLessThan(45); expect(size!.height).toBeGreaterThanOrEqual(32);
    await capture('qa12-paginacion');
    await page.goto('/tipos-producto');
    await expect(page.getByRole('button', { name: 'Consultar cantidad' })).toHaveCount(0);
    await expect(page.getByText(/\d+ asociada/).first()).toBeVisible();
    await capture('qa11-conteos');
    await page.getByRole('button', { name: /Ver detalle de/ }).first().click();
    await page.getByRole('button', { name: 'Desactivar tipo', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Confirmar desactivación', exact: true })).toBeVisible();
    await capture('qa10-confirmacion-baja');
  });

  test(`P1-02/X-01: marca antigua, mensaje cerrable y recuperación por referencia ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    let posts = 0;
    const id = '11111111-1111-4111-8111-111111111111';
    await page.route('**/api/v1/auditoria-precios/**', async route => {
      if (route.request().method() === 'POST') {
        posts++;
        await route.fulfill({ status: 500, contentType: 'application/problem+json', body: JSON.stringify({ code: 'ERROR_INTERNO', status: 500 }) });
      } else if (route.request().url().includes('/exportaciones/')) {
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ export_id: id, formato: 'PDF', status: 'COMPLETED', created_at: '2026-12-09T12:00:00Z', completed_at: '2026-12-09T12:01:00Z', download_url: null }) });
      } else {
        const url = new URL(route.request().url());
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: [], meta: { pagina: 1, tamanio: Number(url.searchParams.get('tamanio') ?? 10), total: 1, totalPaginas: 1 } }) });
      }
    });
    const address = (suffix = '') => '/tests/harness/audit-adapter.html?http=1&path=' + encodeURIComponent('/precios/auditoria/exportar/pdf' + suffix);
    await page.goto(address());
    await page.getByRole('button', { name: 'Solicitar PDF', exact: true }).click();
    const warning = page.getByRole('status').filter({ hasText: 'Solicitud pendiente de reconciliación' });
    await expect(warning).toBeVisible();
    const marker = await page.evaluate(() => Object.keys(sessionStorage).find(key => key.startsWith('g6:audit-export:uncertain:'))!);
    expect(await page.evaluate(key => sessionStorage.getItem(key), marker)).toBe('1');
    await page.evaluate(() => sessionStorage.setItem('g6:audit-export:uncertain:otro-usuario:CSV:otros-filtros', '1'));
    await page.goto(address());
    await expect(page.getByRole('button', { name: 'Solicitar PDF', exact: true })).toBeDisabled();
    expect(posts).toBe(1);
    await page.screenshot({ path: info.outputPath(`qa06-x01-incertidumbre-${width}.png`), fullPage: true, animations: 'disabled' });
    await warning.getByRole('button', { name: 'Cerrar mensaje' }).click();
    await expect(page.getByRole('button', { name: 'Solicitar PDF', exact: true })).toBeDisabled();
    await page.screenshot({ path: info.outputPath(`x01-cerrado-con-bloqueo-${width}.png`), fullPage: true, animations: 'disabled' });
    await warning.getByRole('button', { name: 'Mostrar mensaje' }).click();
    await expect(warning).toContainText('No la repitas');
    await expect(page.getByRole('button', { name: 'Solicitar PDF', exact: true })).toBeDisabled();
    expect(posts).toBe(1);
    await page.goto(address(`?exportId=${id}`));
    await expect(page.getByText(`Referencia: ${id}`, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Solicitar PDF', exact: true })).toHaveCount(0);
    expect(posts).toBe(1);
    expect(await page.evaluate(key => sessionStorage.getItem(key), marker)).toBe('1');
    expect(await page.evaluate(() => sessionStorage.getItem('g6:audit-export:uncertain:otro-usuario:CSV:otros-filtros'))).toBe('1');
    await page.screenshot({ path: info.outputPath(`qa06-recuperacion-get-${width}.png`), fullPage: true, animations: 'disabled' });
  });
}
