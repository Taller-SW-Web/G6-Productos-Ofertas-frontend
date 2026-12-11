import { test, expect, type Locator } from '@playwright/test';

async function assertNoOverlap(labels: Locator[], controls: Locator[]) {
  const labelBoxes = await Promise.all(labels.map(async label => {
    const box = await label.boundingBox();
    expect(box, 'cada etiqueta debe tener una caja visible').not.toBeNull();
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.height).toBeGreaterThan(0);
    return box!;
  }));
  const controlBoxes = await Promise.all(controls.map(async control => {
    const box = await control.boundingBox();
    expect(box, 'cada control debe tener una caja visible').not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(140);
    return box!;
  }));
  for (const label of labelBoxes) {
    for (const control of controlBoxes) {
      const overlaps = label.x < control.x + control.width && label.x + label.width > control.x &&
        label.y < control.y + control.height && label.y + label.height > control.y;
      expect(overlaps, 'etiquetas y controles no deben superponerse').toBe(false);
    }
  }
  for (let i = 0; i < controlBoxes.length; i++) {
    for (let j = i + 1; j < controlBoxes.length; j++) {
      const a = controlBoxes[i]!, b = controlBoxes[j]!;
      const overlaps = a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
      expect(overlaps, 'los controles no deben superponerse').toBe(false);
    }
  }
}

for (const width of [360, 390, 768, 1440]) {
  test(`H6 responsive: filtros de productos sin colisiones a ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/productos');
    const search = page.getByRole('textbox', { name: 'Búsqueda' });
    const category = page.getByRole('combobox', { name: 'Categoría' });
    const type = page.getByRole('combobox', { name: 'Tipo' });
    const model = page.getByRole('combobox', { name: 'Modelo' });
    const status = page.getByRole('combobox', { name: 'Estado' });
    await expect(search).toBeVisible();
    await expect(category).toBeVisible(); await expect(type).toBeVisible();
    await expect(status).toBeVisible();
    await expect(category).toBeEnabled(); await expect(type).toBeEnabled();
    const controls = [search, category, type, status];
    const labels = [page.getByText('Búsqueda', { exact: true }), page.getByText('Categoría', { exact: true }), page.getByText('Tipo', { exact: true }), page.getByText('Estado', { exact: true })];
    if (await model.count()) { await expect(model).toBeVisible(); controls.push(model); labels.push(page.getByText('Modelo', { exact: true })); }
    await assertNoOverlap(labels, controls);
    const searchBox = await search.boundingBox();
    const categoryBox = await category.boundingBox();
    expect(searchBox!.width).toBeGreaterThanOrEqual(width < 576 ? width * 0.72 : 260);
    if (width < 576) expect(categoryBox!.y).toBeGreaterThan(searchBox!.y);
    if (width >= 992) {
      const categoryWidth = await category.boundingBox();
      expect(searchBox!.width).toBeGreaterThan(categoryWidth!.width * 1.5);
      expect(searchBox!.width).toBeLessThan(categoryWidth!.width * 3);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath(`h6-filtros-${width}.png`), fullPage: true, animations: 'disabled' });

    await search.focus(); await expect(search).toBeFocused();
    await page.keyboard.press('Tab'); await expect(category).toBeFocused();
    await page.keyboard.press('Shift+Tab'); await expect(search).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(search).toBeFocused();
    await category.focus(); await page.keyboard.press('Enter');
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    await expect(category).not.toHaveValue('all');
  });
}

for (const width of [390, 1440]) {
  test(`H6 responsive: asociaciones legibles y baja operativa a ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/tipos-producto/calzado');
    const region = page.getByRole('region', { name: 'Tabla: Características asociadas al tipo de producto' });
    await expect(region).toBeVisible();
    const table = region.getByRole('table');
    await expect(table).toBeVisible();
    const characteristics = table.locator('tbody tr');
    expect(await characteristics.count()).toBeGreaterThan(0);
    const longNames = table.locator('tbody tr td:first-child div');
    expect(await longNames.count()).toBeGreaterThan(0);
    const textStyles = await longNames.first().evaluate(element => ({
      wrap: getComputedStyle(element).overflowWrap,
      break: getComputedStyle(element).wordBreak,
      width: element.getBoundingClientRect().width,
    }));
    expect(textStyles.wrap).toBe('normal'); expect(textStyles.break).toBe('normal');
    expect(textStyles.width).toBeGreaterThanOrEqual(150);
    const regionSize = await region.evaluate(element => ({ client: element.clientWidth, scroll: element.scrollWidth }));
    expect(regionSize.scroll).toBeGreaterThanOrEqual(regionSize.client);
    if (width === 390) expect(regionSize.scroll).toBeGreaterThan(regionSize.client);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath(`h6-caracteristicas-${width}.png`), fullPage: true, animations: 'disabled' });

    await page.getByRole('button', { name: 'Desactivar tipo', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Desactivar tipo de producto' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Confirmar desactivación' })).toBeVisible();
    await page.screenshot({ path: info.outputPath(`h6-caracteristicas-dialogo-${width}.png`), fullPage: true, animations: 'disabled' });
    await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
  });
}
