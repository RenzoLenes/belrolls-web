import { expect, test, type Page } from '@playwright/test';

// «Sabores de la casa»: destacado (carrusel) y menú. Corre en celular y escritorio.
// Los casos que se deciden al compilar (sabor no disponible, un solo destacado) se prueban
// con la Container API de Astro en tests/unit/flavors-render.test.ts.

type StoreJson = { catalog: { flavors: { id: string; price: number }[] }; settings: unknown };

// Precios distintos por sabor para ver que el precio cambia con el sabor.
const PRICES: Record<string, number> = {
  clasico: 1500,
  'tres-leches': 1600,
  'fresas-con-manjar': 1700,
  chocolucuma: 1800,
  pistacho: 1900,
};

// Reemplaza los datos incrustados en #store-data antes de que la página los lea.
async function withDistinctPrices(page: Page) {
  await page.route((url) => url.pathname === '/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const body = html.replace(
      /(<script[^>]*id="store-data"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_m, open: string, json: string, close: string) => {
        const data = JSON.parse(json) as StoreJson;
        for (const f of data.catalog.flavors) f.price = PRICES[f.id] ?? f.price;
        return open + JSON.stringify(data).replace(/</g, '\\u003c') + close;
      },
    );
    await route.fulfill({ response, body });
  });
}

async function openShowcase(page: Page) {
  await page.goto('/');
  const section = page.locator('#sabores');
  await section.scrollIntoViewIfNeeded();
  const carousel = section.getByRole('region', { name: 'Sabores destacados' });
  await expect(carousel).toHaveAttribute('data-ready', 'true');
  return carousel;
}

const current = (carousel: ReturnType<Page['locator']>) => ({
  name: carousel.locator('[data-current-name]'),
  price: carousel.locator('[data-current-price]'),
  image: carousel.locator('[data-slide][data-active] img'),
});

async function expectFlavor(carousel: ReturnType<Page['locator']>, name: string, price: string) {
  const c = current(carousel);
  await expect(c.name).toHaveText(name);
  await expect(c.price).toHaveText(price);
  await expect(c.image).toHaveCount(1);
  await expect(c.image).toHaveAttribute('alt', new RegExp(name, 'i'));
  await expect(c.image).toBeVisible();
}

test('el carrusel es una región con flechas nombradas', async ({ page }) => {
  const carousel = await openShowcase(page);
  await expect(carousel).toHaveAttribute('aria-roledescription', 'carrusel');
  await expect(carousel.getByRole('button', { name: 'Sabor anterior' })).toBeVisible();
  await expect(carousel.getByRole('button', { name: 'Sabor siguiente' })).toBeVisible();
  await expect(carousel.locator('[data-slide]')).toHaveCount(5);
});

test('las flechas cambian nombre, precio e imagen y dan la vuelta', async ({ page }) => {
  await withDistinctPrices(page);
  const carousel = await openShowcase(page);
  const next = carousel.getByRole('button', { name: 'Sabor siguiente' });
  const prev = carousel.getByRole('button', { name: 'Sabor anterior' });

  await expectFlavor(carousel, 'Fresas con manjar', 'S/ 17.00');
  await next.click();
  await expectFlavor(carousel, 'Tres leches', 'S/ 16.00');
  await next.click();
  await expectFlavor(carousel, 'Clásico', 'S/ 15.00');
  await next.click();
  await next.click();
  await expectFlavor(carousel, 'Pistacho', 'S/ 19.00');
  // Al final da la vuelta al primero, y desde el primero hacia atrás va al último.
  await next.click();
  await expectFlavor(carousel, 'Fresas con manjar', 'S/ 17.00');
  await prev.click();
  await expectFlavor(carousel, 'Pistacho', 'S/ 19.00');
});

test('las flechas del teclado cambian el sabor cuando el foco está dentro', async ({ page }) => {
  await withDistinctPrices(page);
  const carousel = await openShowcase(page);
  await carousel.getByRole('button', { name: 'Sabor siguiente' }).focus();

  await page.keyboard.press('ArrowRight');
  await expectFlavor(carousel, 'Tres leches', 'S/ 16.00');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expectFlavor(carousel, 'Pistacho', 'S/ 19.00');
  await page.keyboard.press('ArrowRight');
  await expectFlavor(carousel, 'Fresas con manjar', 'S/ 17.00');
});

test('el nombre y el precio se anuncian al cambiar', async ({ page }) => {
  const carousel = await openShowcase(page);
  const live = carousel.locator('[aria-live="polite"]:has([data-current-name]):has([data-current-price])');
  await expect(live).toHaveCount(1);
});

test('«Agregar» suma el sabor que se ve y ofrece ver el pedido', async ({ page }) => {
  const carousel = await openShowcase(page);
  await carousel.getByRole('button', { name: 'Sabor siguiente' }).click();
  await expect(current(carousel).name).toHaveText('Tres leches');

  // El nombre accesible dice qué sabor se agrega; tras tocarlo cambia a «Agregado ✓» un momento.
  await expect(carousel.getByRole('button', { name: 'Agregar Tres leches al pedido' })).toBeVisible();
  const add = carousel.locator('[data-add]');
  await add.click();
  await expect(add).toContainText('Agregado');

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('belrolls-cart') ?? 'null'));
  expect(saved).toEqual([{ key: 'flavor:tres-leches', qty: 1, spec: { kind: 'flavor', flavorId: 'tres-leches' } }]);
  await expect(page.locator('[data-open-order]')).toContainText('1');

  await carousel.getByRole('button', { name: 'Ver mi pedido' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tu pedido' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Tres leches');
});

test('el menú muestra todos los sabores disponibles y suma con «+»', async ({ page }) => {
  await page.goto('/');
  const menu = page.locator('#menu');
  await menu.scrollIntoViewIfNeeded();
  const items = menu.locator('[data-menu-item]');
  await expect(items).toHaveCount(15);
  await expect(items.nth(0)).toContainText('Chocolate con salsa de caramelo');
  await expect(items.nth(0)).toContainText('S/ 16.00');

  await menu.getByRole('button', { name: 'Agregar Arándano al pedido' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('belrolls-cart') ?? 'null'));
  expect(saved).toEqual([{ key: 'flavor:arandano', qty: 1, spec: { kind: 'flavor', flavorId: 'arandano' } }]);
  await expect(menu.getByRole('status')).toContainText('Arándano');
  await expect(menu.getByRole('button', { name: 'Ver mi pedido' })).toBeVisible();
});

test('las fotos de sabores son diferidas y vienen en AVIF o WebP', async ({ page }) => {
  await page.goto('/');
  const images = page.locator('#sabores img, #menu img');
  await expect(images).not.toHaveCount(0);
  for (const img of await images.all()) {
    await expect(img).toHaveAttribute('loading', 'lazy');
    await expect(img).toHaveAttribute('width', /\d+/);
    await expect(img).toHaveAttribute('height', /\d+/);
  }
  const sources = await page.locator('#sabores source, #menu source').evaluateAll((nodes) =>
    nodes.map((n) => n.getAttribute('type')),
  );
  expect(new Set(sources)).toEqual(new Set(['image/avif']));
  const fallbacks = await images.evaluateAll((nodes) => nodes.map((n) => (n as HTMLImageElement).currentSrc || n.getAttribute('src')));
  for (const src of fallbacks) expect(src).toMatch(/\.(avif|webp)(\?|$)/);
});
