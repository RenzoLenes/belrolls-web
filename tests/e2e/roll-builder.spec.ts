import { expect, test, type Page } from '@playwright/test';

// Armador «Arma tu rol». Corre en celular (390 × 844) y escritorio (1440 × 900).

async function openBuilder(page: Page) {
  await page.goto('/');
  const section = page.locator('#arma-tu-rol');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toHaveAttribute('data-ready', 'true');
  return section;
}

const option = (page: Page, name: string) =>
  page.locator('#arma-tu-rol').getByRole('button', { name: new RegExp(`^${name}`) });

test('sin cobertura el botón principal está desactivado', async ({ page }) => {
  const section = await openBuilder(page);
  const cta = section.locator('[data-cta]');
  await expect(cta).toBeDisabled();
  await expect(cta).toHaveText('Elige una cobertura');
  await expect(section.getByRole('button', { name: 'Toppings', exact: true })).toBeDisabled();
});

test('Nutella con fresas y pecanas cuesta S/ 21.00', async ({ page }) => {
  const section = await openBuilder(page);
  const price = section.locator('[data-price-text]');
  await expect(price).toHaveText('S/ 12.00');
  await option(page, 'Nutella').click();
  await expect(option(page, 'Nutella')).toHaveAttribute('aria-pressed', 'true');
  await expect(price).toHaveText('S/ 15.00');
  await section.locator('[data-cta]').click();
  await option(page, 'Fresas').click();
  await option(page, 'Pecanas').click();
  await expect(price).toHaveText('S/ 21.00');
  await expect(section.locator('[data-price]')).toHaveAttribute('data-value', '21.00');
  await expect(section.locator('[data-stage] [data-cover="nutella"]')).toHaveCount(1);
  await expect(section.locator('[data-stage] [data-top="pecanas"]').first()).toBeAttached();
});

test('con 3 toppings el cuarto queda desactivado y se explica', async ({ page }) => {
  const section = await openBuilder(page);
  await option(page, 'Frosting').click();
  await section.getByRole('button', { name: 'Toppings', exact: true }).click();
  for (const name of ['Fresas', 'Arándanos', 'Pecanas']) await option(page, name).click();
  await expect(option(page, 'Oreo')).toBeDisabled();
  await expect(section.getByText('Máximo 3 toppings')).toBeVisible();
  await expect(option(page, 'Fresas')).toBeEnabled();
  await option(page, 'Fresas').click();
  await expect(option(page, 'Oreo')).toBeEnabled();
  await expect(section.getByText('Máximo 3 toppings')).toBeHidden();
});

test('«Agregar al pedido» guarda la línea y deja el rol en blanco', async ({ page }) => {
  const section = await openBuilder(page);
  const cta = section.locator('[data-cta]');
  await option(page, 'Nutella').click();
  await expect(cta).toHaveText('Sigue: toppings');
  await cta.click();
  await option(page, 'Fresas').click();
  await expect(cta).toHaveText('Sigue: ver mi rol');
  await cta.click();
  await expect(cta).toHaveText('Agregar al pedido');
  await cta.click();
  await expect(cta).toHaveText('Agregado ✓');

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('belrolls-cart') ?? 'null'));
  expect(saved).toEqual([
    { key: 'custom:nutella:fresas', qty: 1, spec: { kind: 'custom', coverId: 'nutella', toppingIds: ['fresas'] } },
  ]);

  await expect(cta).toHaveText('Elige una cobertura');
  await expect(cta).toBeDisabled();
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 12.00');
  await expect(section.locator('[data-stage] [data-cover]')).toHaveCount(0);
  await expect(section.locator('[data-stage] [data-top]')).toHaveCount(0);
  await expect(option(page, 'Nutella')).toHaveAttribute('aria-pressed', 'false');
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('la cobertura aparece en menos de 200 ms', async ({ page }) => {
    await openBuilder(page);
    await page.waitForLoadState('networkidle');
    const ms = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const section = document.getElementById('arma-tu-rol')!;
          const button = [...section.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
            b.textContent?.startsWith('Nutella'),
          )!;
          const t0 = performance.now();
          button.click();
          const check = () => {
            // Visible del todo: la capa existe y ya no lleva la máscara del chorro.
            const layer = section.querySelector('[data-stage] [data-cover="nutella"] image');
            if (layer && !layer.hasAttribute('mask')) resolve(performance.now() - t0);
            else requestAnimationFrame(check);
          };
          check();
        }),
    );
    expect(ms).toBeLessThan(200);
  });
});

test('si la imagen de una cobertura no carga, el precio y el paso siguiente funcionan', async ({ page }) => {
  await page.route('**/builder/nutella.webp', (route) => route.abort());
  const section = await openBuilder(page);
  await option(page, 'Nutella').click();
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 15.00');
  await section.locator('[data-cta]').click();
  await option(page, 'Fresas').click();
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 18.00');
  await expect(section.locator('[data-cta]')).toHaveText('Sigue: ver mi rol');
});

test('las imágenes del armador se piden recién a una pantalla de distancia', async ({ page }) => {
  // Se aleja la sección con un espaciador para ver el momento exacto de la carga.
  await page.route('**/', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      '<section id="arma-tu-rol"',
      '<div data-spacer style="height:500vh"></div><section id="arma-tu-rol"',
    );
    await route.fulfill({ response, body });
  });
  const requested: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/builder/')) requested.push(r.url());
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const top = await page.locator('#arma-tu-rol').evaluate((n) => n.getBoundingClientRect().top + scrollY);
  const vh = await page.evaluate(() => innerHeight);

  await page.evaluate((y) => scrollTo(0, y), top - 2.6 * vh);
  await page.waitForTimeout(400);
  expect(requested).toEqual([]);

  // A una pantalla: rol base, coberturas y chorros; todavía ninguna pieza de topping.
  await page.evaluate((y) => scrollTo(0, y), top - 1.6 * vh);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/base.webp'))).toBe(true);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/frosting.webp'))).toBe(true);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/maracumango-stream.webp'))).toBe(true);
  await page.waitForLoadState('networkidle');
  const isPiece = (u: string) => /\/builder\/(fresa|arandano|pecana|oreo)-\d+\.webp$/.test(u);
  expect(requested.filter(isPiece)).toEqual([]);

  // Al elegir la primera cobertura se piden las piezas (llegan mientras cae el chorro).
  await page.locator('#arma-tu-rol').scrollIntoViewIfNeeded();
  await option(page, 'Nutella').click();
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/fresa-1.webp'))).toBe(true);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/oreo-12.webp'))).toBe(true);
});

test('tocar una opción que se va durante el cambio de paso no traba el armador', async ({ page }) => {
  const section = await openBuilder(page);
  const price = section.locator('[data-price-text]');
  await option(page, 'Nutella').click();
  await expect(section).toHaveAttribute('data-busy', 'false');

  // Paso a Toppings y, en el mismo instante, un toque a una cobertura que se está yendo.
  await page.evaluate(() => {
    const s = document.getElementById('arma-tu-rol')!;
    const old = [...s.querySelectorAll<HTMLButtonElement>('.opt')].find((b) => b.textContent?.startsWith('Frosting'))!;
    s.querySelector<HTMLButtonElement>('[data-cta]')!.click();
    old.click();
  });
  await expect(price).toHaveText('S/ 14.00');
  await option(page, 'Fresas').click();
  await expect(price).toHaveText('S/ 17.00');

  // Y al revés: vuelta a Cobertura con un toque a un topping que se está yendo.
  await expect(section).toHaveAttribute('data-busy', 'false');
  await page.evaluate(() => {
    const s = document.getElementById('arma-tu-rol')!;
    const old = [...s.querySelectorAll<HTMLButtonElement>('.opt')].find((b) => b.textContent?.startsWith('Oreo'))!;
    [...s.querySelectorAll<HTMLButtonElement>('[data-steps] button')].find((b) => b.textContent === 'Cobertura')!.click();
    old.click();
  });
  await expect(price).toHaveText('S/ 20.00');
  await option(page, 'Maracumango').click();
  await expect(price).toHaveText('S/ 21.00');
  await expect(option(page, 'Maracumango')).toHaveAttribute('aria-pressed', 'true');
  // Levantar, verter y volver a soltar fresas y oreo toma unos 6,5 s.
  await expect(section).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
});
