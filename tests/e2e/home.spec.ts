import { expect, test } from '@playwright/test';

// Portada, «Cómo pedir» y pie. Ninguna prueba abre WhatsApp ni Instagram: solo se leen los enlaces.

test('la página tiene un solo h1: el titular de la portada', async ({ page }) => {
  await page.goto('/');
  const h1 = page.locator('h1');
  await expect(h1).toHaveCount(1);
  await expect(h1).toHaveText(/Los roles más ricos,\s*suaves y esponjosos/);
  await expect(h1.locator('em')).toHaveText('ricos');
});

test('la portada lleva a «Arma tu rol» y a los sabores', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('[data-hero]');
  await expect(hero.getByRole('link', { name: 'Arma tu rol' })).toHaveAttribute('href', '#arma-tu-rol');
  await expect(hero.getByRole('link', { name: 'Ver sabores' })).toHaveAttribute('href', '#sabores');
  // Los destinos existen: un enlace a una sección inexistente no haría nada.
  await expect(page.locator('#arma-tu-rol')).toHaveCount(1);
  await expect(page.locator('#sabores')).toHaveCount(1);
  await expect(hero).toContainText('Entregas lunes, miércoles y viernes');
  await expect(hero).toContainText('Envío gratis desde S/ 35');
});

test('el rol de la portada se pide primero y con medidas', async ({ page }) => {
  await page.goto('/');
  const img = page.locator('[data-hero] img').first();
  await expect(img).toHaveAttribute('loading', 'eager');
  await expect(img).toHaveAttribute('fetchpriority', 'high');
  await expect(img).toHaveAttribute('width', /\d+/);
  await expect(img).toHaveAttribute('height', /\d+/);
  await expect(img).not.toHaveAttribute('alt', '');
});

test('«Cómo pedir» tiene tres pasos', async ({ page }) => {
  await page.goto('/');
  const section = page.locator('#como-pedir');
  await expect(section.getByRole('heading', { level: 2 })).toBeVisible();
  const steps = section.locator('ol > li');
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toContainText('Arma o elige');
  await expect(steps.nth(1)).toContainText('Revisa tu pedido');
  await expect(steps.nth(2)).toContainText('Confirma por WhatsApp');
});

test('el pie lleva Instagram, WhatsApp y los días de entrega', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('footer');
  await expect(footer.getByRole('link', { name: /Instagram/ })).toHaveAttribute('href', 'https://www.instagram.com/belrolls/');
  await expect(footer.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/51933632662');
  await expect(footer).toContainText('lunes, miércoles y viernes');
});

test('título, descripción e imagen para compartir', async ({ page, request }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Belrolls/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{40,}/);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Belrolls/);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /.{40,}/);
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'es_PE');
  const og = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(og).toMatch(/\/og\.jpg$/);
  const res = await request.get('/og.jpg');
  expect(res.ok()).toBe(true);
  expect(res.headers()['content-type']).toContain('image/jpeg');
});

test('sin desborde horizontal a 320, 390 y 1440 px', async ({ page }) => {
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `desborde a ${width} px`).toBeLessThanOrEqual(0);
  }
});

test('la primera carga de la portada pesa menos de 1,5 MB', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'se mide a 390 × 844');
  const requests: import('@playwright/test').Request[] = [];
  page.on('requestfinished', (r) => requests.push(r));
  await page.goto('/', { waitUntil: 'networkidle' });
  let total = 0;
  for (const r of requests) {
    const s = await r.sizes();
    total += s.responseBodySize + s.responseHeadersSize;
  }
  testInfo.annotations.push({ type: 'first-load-bytes', description: String(total) });
  console.log(`primera carga: ${total} bytes en ${requests.length} pedidos`);
  expect(total).toBeLessThan(1.5 * 1024 * 1024);
});

test('con datos reales no hay aviso «Precios de muestra»', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.getByText('Precios de muestra')).toHaveCount(0);
});

test('la portada declara su dirección oficial', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://belrolls.com/');
});

test('robots.txt cierra el panel y el sitemap lista solo la web pública', async ({ request }) => {
  const robots = await request.get('/robots.txt');
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain('Disallow: /panel');

  expect((await request.get('/sitemap-index.xml')).ok()).toBe(true);
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('<loc>https://belrolls.com/</loc>');
  expect(sitemap).not.toContain('/panel');
});

test('la portada trae la ficha de panadería y el título para buscadores', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Belrolls · Roles de canela a pedido en Lima');
  const json = await page.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(json ?? '')['@type']).toBe('Bakery');
});

test('los chequeos de salud responden sin sesión', async ({ request }) => {
  for (const path of ['/api/health', '/api/health/db']) {
    const res = await request.get(path);
    expect(res.status()).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(res.headers()['cache-control']).toBe('no-store');
  }
});
