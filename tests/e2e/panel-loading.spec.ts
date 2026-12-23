import { expect, test, type Page } from '@playwright/test';
import { isActionPath, waitForIslands } from './fixtures/islands';
import { authFile } from './fixtures/panel-users';

// Regla del repo (CLAUDE.md): mientras se esperan datos se ve un esqueleto, nunca «Cargando...».
// Se demora la acción del servidor para que el estado de espera dure lo bastante para verlo.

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

async function expectSkeletonWithoutText(page: Page) {
  await expect(page.locator('[data-skeleton]').first()).toBeVisible();
  await expect(page.getByText(/cargando/i)).toHaveCount(0);
  await expect(page.getByText('...')).toHaveCount(0);
  await expect(page.getByText('…')).toHaveCount(0);
  // Al llegar la respuesta, el esqueleto se va.
  await expect(page.locator('[data-skeleton]')).toHaveCount(0, { timeout: DELAY_MS + 5000 });
}

test.describe('pedidos', () => {
  test.use({ storageState: authFile('sales') });

  test('al cambiar el filtro se ve un esqueleto', async ({ page }) => {
    await page.goto('/panel/pedidos');
    await waitForIslands(page);
    const calls = await delayAction(page, 'orders.list');
    await page.getByRole('group', { name: 'Entrega para' }).getByRole('button', { name: 'Todas' }).click();
    await expectSkeletonWithoutText(page);
    expect(calls.count).toBe(1);
  });
});

test.describe('reportes', () => {
  test.use({ storageState: authFile('admin') });

  test('al cambiar el rango se ve un esqueleto', async ({ page }) => {
    await page.goto('/panel/reportes');
    await waitForIslands(page);
    const calls = await delayAction(page, 'reports.get');
    await page.getByRole('group', { name: 'Rango' }).getByRole('button', { name: 'Esta semana' }).click();
    await expectSkeletonWithoutText(page);
    expect(calls.count).toBe(1);
  });
});
