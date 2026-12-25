import { expect, test } from '@playwright/test';
import { waitForIslands } from './fixtures/islands';
import { authFile } from './fixtures/panel-users';

// El POS en el celular: el carrito es una barra fija abajo y el menú se abre desde las iniciales.

test.use({ storageState: authFile('sales') });

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'pensado para 390 × 844 con pantalla táctil');
});

test('dos toques a Clásico se ven en la barra de abajo', async ({ page }) => {
  await page.goto('/panel/pos');
  await waitForIslands(page);

  const classic = page.getByRole('region', { name: 'Productos' }).getByRole('button', { name: /^Clásico/ });
  await classic.tap();
  await classic.tap();

  const go = page.getByRole('region', { name: 'Pedido' }).getByRole('button', { name: /^Continuar/ });
  await expect(go).toHaveText('Continuar · S/ 32.00');
  await expect(go).toBeInViewport();
  // La barra va pegada abajo: su borde inferior coincide con el de la pantalla.
  const box = await go.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.y + box!.height).toBeGreaterThan(viewport.height * 0.8);
});

test('el menú se abre desde las iniciales', async ({ page }) => {
  await page.goto('/panel/pos');
  await waitForIslands(page);
  const toggle = page.getByRole('button', { name: 'Abrir el menú' });
  await expect(toggle).toHaveText('VV');
  // Cerrado, el menú no se ve (display: none en el celular).
  const pedidos = page.locator('#p-side').getByRole('link', { name: 'Pedidos' });
  await expect(pedidos).toBeHidden();

  await toggle.tap();
  await expect(page.getByRole('button', { name: 'Cerrar el menú' })).toHaveAttribute('aria-expanded', 'true');
  await expect(pedidos).toBeInViewport();

  await pedidos.tap();
  await expect(page).toHaveURL(/\/panel\/pedidos$/);
});
