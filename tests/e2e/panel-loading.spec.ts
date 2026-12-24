import { expect, test, type Page } from '@playwright/test';
import { isActionPath, waitForIslands } from './fixtures/islands';
import { authFile } from './fixtures/panel-users';

// Regla del repo (CLAUDE.md): nunca «Cargando...». Al actualizar una vista que ya tiene datos,
// lo de antes se queda atenuado con un círculo girando y no se borra; el esqueleto es solo para
// la primera carga. Se demora la acción del servidor para que la espera dure lo bastante para verla.

const DELAY_MS = 1500;

// Demora la acción y devuelve cuántas veces se pidió, para asegurar que la demora aplicó.
async function delayAction(page: Page, name: string) {
  const calls = { count: 0 };
  await page.route(
    (url) => isActionPath(url.href, name),
    async (route) => {
      calls.count++;
      await new Promise((r) => setTimeout(r, DELAY_MS));
      await route.continue();
    },
  );
  return calls;
}

async function expectDimmedWithoutText(page: Page, keep: ReturnType<Page['locator']>) {
  await expect(page.locator('[data-refreshing]')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Actualizando' })).toBeVisible();
  // Lo que ya se veía sigue ahí: no se borra para dibujar un esqueleto.
  await expect(keep).toBeVisible();
  await expect(page.locator('[data-skeleton]')).toHaveCount(0);
  await expect(page.getByText(/cargando/i)).toHaveCount(0);
  await expect(page.getByText('...')).toHaveCount(0);
  await expect(page.getByText('…')).toHaveCount(0);
  // Al llegar la respuesta, se quita la atenuación.
  await expect(page.locator('[data-refreshing]')).toHaveCount(0, { timeout: DELAY_MS + 5000 });
}

test.describe('pedidos', () => {
  test.use({ storageState: authFile('sales') });

  test('al cambiar el filtro, la lista de antes queda atenuada', async ({ page }) => {
    await page.goto('/panel/pedidos');
    await waitForIslands(page);
    const calls = await delayAction(page, 'orders.list');
    await page.getByRole('group', { name: 'Entrega para' }).getByRole('button', { name: 'Todas' }).click();
    await expectDimmedWithoutText(page, page.locator('.p-refresh__body'));
    expect(calls.count).toBe(1);
  });
});

test.describe('reportes', () => {
  test.use({ storageState: authFile('admin') });

  test('al cambiar el rango, los totales de antes quedan atenuados', async ({ page }) => {
    await page.goto('/panel/reportes');
    await waitForIslands(page);
    const calls = await delayAction(page, 'reports.get');
    await page.getByRole('group', { name: 'Rango' }).getByRole('button', { name: 'Esta semana' }).click();
    await expectDimmedWithoutText(page, page.locator('.p-rstats'));
    expect(calls.count).toBe(1);
  });
});
