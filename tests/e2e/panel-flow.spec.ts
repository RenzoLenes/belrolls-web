import ExcelJS from 'exceljs';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { actionResponse, waitForIslands } from './fixtures/islands';
import { authFile } from './fixtures/panel-users';

// Recorrido completo del panel: ventas registra un pedido en el POS, lo cobra y lo entrega
// desde la lista, y el admin lo ve cerrado en reportes y en el Excel.
// Solo en desktop: la base se prepara una vez por corrida y el pedido se cuenta en reportes.

test.describe.configure({ mode: 'serial' });

let orderNumber: number;

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'el recorrido corre una sola vez, en desktop');
});

test.describe('ventas', () => {
  test.use({ storageState: authFile('sales') });

  test('registra un pedido en el POS y lo lleva a pagado y entregado', async ({ page }) => {
    await page.goto('/panel/pos');
    await waitForIslands(page);
    const products = page.getByRole('region', { name: 'Productos' });
    const cart = page.getByRole('region', { name: 'Pedido' });

    // 1. Productos: un Clásico, un rol armado y una caja de 24 repartida.
    await products.getByRole('button', { name: /^Clásico/ }).click();

    await page.getByRole('tab', { name: 'Rol armado' }).click();
    await products.getByRole('button', { name: /^Rol armado/ }).click();
    const roll = page.getByRole('dialog', { name: 'Rol armado' });
    await roll.getByRole('group', { name: 'Relleno' }).getByRole('button', { name: 'Manjar', exact: true }).click();
    await roll.getByRole('group', { name: 'Cobertura' }).getByRole('button', { name: /^Nutella(\+|$)/ }).click();
    await roll.getByRole('group', { name: 'Topping' }).getByRole('button', { name: /^Fresas(\+|$)/ }).click();
    await roll.getByRole('button', { name: 'Agregar al pedido' }).click();
    await expect(roll).toBeHidden();

    await page.getByRole('tab', { name: 'Cajas' }).click();
    await products.getByRole('button', { name: /^Caja de 24/ }).click();
    const box = page.getByRole('dialog', { name: /Caja de 24/ });
    await box.getByLabel('Cantidad de Clásico').fill('12');
    await box.getByLabel('Cantidad de Nutella').fill('12');
    await expect(box.getByText('24 de 24')).toBeVisible();
    await box.getByRole('button', { name: 'Agregar', exact: true }).click();
    await expect(box).toBeHidden();

    await expect(cart.getByRole('heading', { name: /Pedido/ })).toContainText('3 productos');
    await cart.getByRole('button', { name: /^Continuar/ }).click();

    // 2. Cliente.
    await page.getByLabel('Teléfono').fill('933 632 662');
    await page.getByLabel('Teléfono').blur();
    await page.getByLabel('Nombre').fill('Cliente E2E');
    await page.getByLabel('Dirección de entrega').fill('Av. Prueba 123, Miraflores');
    await cart.getByRole('button', { name: /^Continuar/ }).click();

    // 3. Pago: Yape, todavía no pagó.
    await page.getByRole('button', { name: 'Yape' }).click();
    await page.getByRole('button', { name: 'Todavía no' }).click();
    await page.getByRole('button', { name: 'Registrar pedido' }).click();

    const toast = page.getByRole('status').filter({ hasText: /Pedido #\d+ registrado/ });
    await expect(toast).toBeVisible();
    const match = /Pedido #(\d+) registrado/.exec((await toast.textContent()) ?? '');
    expect(match).not.toBeNull();
    orderNumber = Number(match![1]);

    // En la lista: cobrar y entregar con las acciones rápidas.
    await page.goto('/panel/pedidos');
    await waitForIslands(page);
    const row = page.locator('tbody tr', {
      has: page.getByRole('link', { name: `#${orderNumber}`, exact: true }),
    });
    await expect(row).toHaveCount(1);
    await expect(row.getByText('Pago pendiente', { exact: true })).toBeVisible();

    const paid = await actionResponse(page, 'orders.setPayment', () =>
      row.getByRole('button', { name: 'Marcar pagado' }).click(),
    );
    expect(paid.status()).toBe(200);
    await expect(row.getByText('Pagado', { exact: true })).toBeVisible();
    const onTheWay = await actionResponse(page, 'orders.setDelivery', () =>
      row.getByRole('button', { name: 'Salió a entregar' }).click(),
    );
    expect(onTheWay.status()).toBe(200);
    await expect(row.getByText('En camino', { exact: true })).toBeVisible();
    const delivered = await actionResponse(page, 'orders.setDelivery', () =>
      row.getByRole('button', { name: 'Entregado', exact: true }).click(),
    );
    expect(delivered.status()).toBe(200);
    await expect(row.locator('.p-badge').getByText('Entregado', { exact: true })).toBeVisible();
    await expect(row.getByRole('button', { name: 'Entregado', exact: true })).toHaveCount(0);

    // El servidor lo guardó: al recargar sigue pagado y entregado.
    await page.reload();
    await expect(row.getByText('Pagado', { exact: true })).toBeVisible();
    await expect(row.locator('.p-badge').getByText('Entregado', { exact: true })).toBeVisible();
  });
});

test.describe('admin', () => {
  test.use({ storageState: authFile('admin') });

  test('ve el pedido cerrado en reportes y en el Excel', async ({ page }) => {
    expect(orderNumber, 'el pedido lo registra la prueba anterior').toBeGreaterThan(0);
    await page.goto('/panel/reportes');
    await waitForIslands(page);
    const month = page.getByRole('group', { name: 'Rango' }).getByRole('button', { name: 'Este mes' });
    await month.click();
    await expect(month).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-skeleton]')).toHaveCount(0);

    const closed = page.locator('.p-stat', { hasText: 'Cerrados' }).locator('strong');
    await expect(closed).toHaveText(/^\d+$/);
    expect(Number(await closed.textContent())).toBeGreaterThanOrEqual(1);

    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar Excel' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);

    const wb = new ExcelJS.Workbook();
    // Los tipos de ExcelJS declaran su propio Buffer, distinto del de Node.
    await wb.xlsx.load((await readFile(await download.path())) as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Pedidos', 'Detalle']);

    const sheet = wb.getWorksheet('Pedidos')!;
    const header = sheet.getRow(1).values as unknown[];
    const col = header.indexOf('N° pedido');
    expect(col).toBeGreaterThan(0);
    const numbers: unknown[] = [];
    sheet.eachRow((r, i) => {
      if (i > 1) numbers.push(r.getCell(col).value);
    });
    expect(numbers).toContain(orderNumber);
  });
});
