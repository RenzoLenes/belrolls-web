import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { withStoreData } from './store-data';

// Accesibilidad con axe: cero faltas graves o críticas en la página, el armador y el pedido.
// Corre a 390 (celular) y 1440 (escritorio).

const LIMA_SUNDAY = new Date('2026-12-20T13:00:00-05:00');

test.beforeEach(async ({ page, context }) => {
  await context.route(/https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => route.abort());
  await page.clock.setFixedTime(LIMA_SUNDAY);
  await withStoreData(page);
});

async function seriousViolations(page: Page, include?: string) {
  let axe = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']);
  if (include) axe = axe.include(include);
  const { violations } = await axe.analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.target.join(' ')) }));
}

async function readyBuilder(page: Page) {
  const builder = page.locator('#arma-tu-rol');
  await builder.scrollIntoViewIfNeeded();
  await expect(builder).toHaveAttribute('data-ready', 'true');
  return builder;
}

test('la página completa', async ({ page }) => {
  await page.goto('/');
  await readyBuilder(page);
  await expect(page.locator('#sabores [aria-roledescription="carrusel"]')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => scrollTo(0, 0));
  expect(await seriousViolations(page)).toEqual([]);
});

test('el armador con cobertura elegida, en el paso del topping', async ({ page }) => {
  await page.goto('/');
  const builder = await readyBuilder(page);
  await builder.locator('[data-cta]').click();
  await expect(builder.locator('[data-options]')).toHaveAttribute('aria-label', 'Coberturas');
  await builder.getByRole('button', { name: /^Nutella/ }).click();
  await builder.locator('[data-cta]').click();
  await builder.getByRole('button', { name: /^Fresas/ }).click();
  await expect(builder).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
  expect(await seriousViolations(page, '#arma-tu-rol')).toEqual([]);
});

test('el pedido abierto', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() =>
    localStorage.setItem(
      'belrolls-cart',
      JSON.stringify([
        { key: 'custom:canela:nutella:fresas', qty: 2, spec: { kind: 'custom', fillingId: 'canela', coverId: 'nutella', toppingIds: ['fresas'] } },
        { key: 'flavor:chocolucuma', qty: 1, spec: { kind: 'flavor', flavorId: 'chocolucuma' } },
      ]),
    ),
  );
  await page.reload();
  await page.locator('[data-open-order]').click();
  const dialog = page.getByRole('dialog', { name: 'Tu pedido' });
  await expect(dialog).toBeVisible();
  // Se espera a que termine la entrada del panel para medir el contraste real.
  await page.waitForTimeout(500);
  expect(await seriousViolations(page, 'dialog[data-order]')).toEqual([]);
});
