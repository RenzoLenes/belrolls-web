import { expect, test, type Page } from '@playwright/test';

// Armador «Arma tu rol». Corre en celular (390 × 844) y escritorio (1440 × 900).

async function openBuilder(page: Page) {
  await page.goto('/');
  const section = page.locator('#arma-tu-rol');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toHaveAttribute('data-ready', 'true');
  return section;
}

// El nombre accesible es «Nombre Incluido» o «Nombre + S/ 2.50»: así «Manjar» no toma «Manjar de lúcuma».
const option = (page: Page, name: string) =>
  page.locator('#arma-tu-rol').getByRole('button', { name: new RegExp(`^${name} (Incluido|\\+)`) });

// «Sigue: cobertura» y espera a que las opciones del paso nuevo ya estén en pantalla.
async function toCover(page: Page) {
  const section = page.locator('#arma-tu-rol');
  await section.locator('[data-cta]').click();
  await expect(section.locator('[data-options]')).toHaveAttribute('aria-label', 'Coberturas');
}

test('el relleno incluido viene elegido y el botón dice «Sigue: cobertura»', async ({ page }) => {
  const section = await openBuilder(page);
  const cta = section.locator('[data-cta]');
  await expect(option(page, 'Solo canela')).toHaveAttribute('aria-pressed', 'true');
  await expect(option(page, 'Solo canela')).toContainText('Incluido');
  await expect(option(page, 'Nutella')).toContainText('+ S/ 2.50');
  await expect(option(page, 'Manjar de pistacho')).toContainText('+ S/ 2.50');
  await expect(option(page, 'Mermelada de arándano')).toContainText('Incluido');
  await expect(cta).toBeEnabled();
  await expect(cta).toHaveText('Sigue: cobertura');
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 16.00');
  await expect(section.getByRole('button', { name: 'Cobertura', exact: true })).toBeEnabled();
  await expect(section.getByRole('button', { name: 'Topping', exact: true })).toBeDisabled();
});

test('sin cobertura el botón del paso Cobertura está desactivado', async ({ page }) => {
  const section = await openBuilder(page);
  const cta = section.locator('[data-cta]');
  await toCover(page);
  await expect(cta).toBeDisabled();
  await expect(cta).toHaveText('Elige una cobertura');
  await expect(section.getByRole('button', { name: 'Topping', exact: true })).toBeDisabled();
  await expect(section.getByRole('button', { name: 'Listo', exact: true })).toBeDisabled();
});

test('elegir Nutella de relleno suma S/ 2.50 y cambia la espiral', async ({ page }) => {
  const section = await openBuilder(page);
  const price = section.locator('[data-price-text]');
  await option(page, 'Nutella').click();
  await expect(option(page, 'Nutella')).toHaveAttribute('aria-pressed', 'true');
  await expect(option(page, 'Solo canela')).toHaveAttribute('aria-pressed', 'false');
  await expect(price).toHaveText('S/ 18.50');
  await expect(section).toHaveAttribute('data-busy', 'false');
  await expect(section.locator('[data-stage] image[href$="/builder/inyectado-nutella.webp"]')).toHaveCount(1);
  // Manjar reemplaza a Nutella: el precio es el del relleno elegido (incluido), no la suma de ambos.
  await option(page, 'Manjar').click();
  await expect(price).toHaveText('S/ 16.00');
  await expect(section).toHaveAttribute('data-busy', 'false');
  await expect(section.locator('[data-stage] image[href$="/builder/inyectado-manjar.webp"]')).toHaveCount(1);
  await expect(section.locator('[data-stage] image[href$="/builder/inyectado-nutella.webp"]')).toHaveCount(0);
});

test('la manga inyecta el Manjar y se va: queda el rol con el copito', async ({ page }) => {
  const section = await openBuilder(page);
  const bag = section.locator('[data-stage] [data-bag] image[href$="/builder/manga-manjar.webp"]');
  await option(page, 'Manjar').click();
  // Mientras corre, la manga está en escena.
  await expect(bag).toHaveCount(1);
  await expect(section).toHaveAttribute('data-busy', 'false');
  await expect(bag).toHaveCount(0);
  await expect(section.locator('[data-stage] [data-bag] *')).toHaveCount(0);
  const fill = section.locator('[data-stage] [data-fill] image');
  await expect(fill).toHaveCount(1);
  await expect(fill).toHaveAttribute('href', '/builder/inyectado-manjar.webp');
  await expect(fill).not.toHaveAttribute('mask');
  // Ni la espiral sin copito ni el rol solo quedan debajo.
  await expect(section.locator('[data-stage] image[href$="/builder/fill-manjar.webp"]')).toHaveCount(0);

  // Al volver al incluido queda solo el rol de la página.
  await option(page, 'Solo canela').click();
  await expect(section).toHaveAttribute('data-busy', 'false');
  await expect(section.locator('[data-stage] [data-fill] *')).toHaveCount(0);
});

test('volver al paso Relleno quita la cobertura y el topping', async ({ page }) => {
  const section = await openBuilder(page);
  const price = section.locator('[data-price-text]');
  await option(page, 'Nutella').click();
  await toCover(page);
  await option(page, 'Frosting de queso crema').click();
  await section.getByRole('button', { name: 'Topping', exact: true }).click();
  await expect(section.locator('[data-options]')).toHaveAttribute('aria-label', 'Topping');
  await option(page, 'Fresas').click();
  await expect(section).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
  await expect(price).toHaveText('S/ 18.50');

  await section.getByRole('button', { name: 'Relleno', exact: true }).click();
  await expect(section.locator('[data-options]')).toHaveAttribute('aria-label', 'Rellenos');
  await expect(section).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
  await expect(section.locator('[data-stage] [data-cover]')).toHaveCount(0);
  await expect(section.locator('[data-stage] [data-top]')).toHaveCount(0);
  await expect(price).toHaveText('S/ 18.50');
  await expect(section.locator('[data-list] li')).toHaveText(['Relleno de Nutella']);
  await expect(option(page, 'Nutella')).toHaveAttribute('aria-pressed', 'true');
  await expect(section.locator('[data-cta]')).toHaveText('Sigue: cobertura');
  await expect(section.getByRole('button', { name: 'Topping', exact: true })).toBeDisabled();
  await expect(section.getByRole('button', { name: 'Listo', exact: true })).toBeDisabled();
});

test('Nutella con pecanas cuesta S/ 18.50: el topping va incluido', async ({ page }) => {
  const section = await openBuilder(page);
  const price = section.locator('[data-price-text]');
  await expect(price).toHaveText('S/ 16.00');
  await toCover(page);
  await option(page, 'Nutella').click();
  await expect(option(page, 'Nutella')).toHaveAttribute('aria-pressed', 'true');
  await expect(price).toHaveText('S/ 18.50');
  await section.locator('[data-cta]').click();
  await expect(option(page, 'Fresas')).toContainText('Incluido');
  await option(page, 'Pecanas').click();
  await expect(option(page, 'Pecanas')).toHaveAttribute('aria-pressed', 'true');
  await expect(price).toHaveText('S/ 18.50');
  await expect(section.locator('[data-price]')).toHaveAttribute('data-value', '18.50');
  await expect(section.locator('[data-stage] [data-cover="nutella"]')).toHaveCount(1);
  await expect(section.locator('[data-stage] [data-top="pecanas"]').first()).toBeAttached();
});

test('se elige un solo topping: tocar otro lo cambia', async ({ page }) => {
  const section = await openBuilder(page);
  await toCover(page);
  await option(page, 'Frosting de queso crema').click();
  await section.getByRole('button', { name: 'Topping', exact: true }).click();
  await expect(section.locator('[data-options]')).toHaveAttribute('aria-label', 'Topping');
  await option(page, 'Fresas').click();
  await expect(option(page, 'Fresas')).toHaveAttribute('aria-pressed', 'true');
  // Con uno elegido nada se desactiva ni aparece el aviso de máximo.
  await expect(option(page, 'Pecanas')).toBeEnabled();
  await expect(section.locator('[data-limit]')).toBeHidden();
  await option(page, 'Pecanas').click();
  await expect(option(page, 'Pecanas')).toHaveAttribute('aria-pressed', 'true');
  await expect(option(page, 'Fresas')).toHaveAttribute('aria-pressed', 'false');
  await expect(section.locator('[data-list] li')).toHaveText(['Solo canela', 'Frosting de queso crema', /^Pecanas/]);
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 16.00');
  // En la escena queda solo el nuevo.
  await expect(section).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
  await expect(section.locator('[data-stage] [data-top="fresas"]')).toHaveCount(0);
  await expect(section.locator('[data-stage] [data-top="pecanas"]').first()).toBeAttached();
  await expect(section.locator('[data-limit]')).toBeHidden();
  // Tocar el elegido lo quita.
  await option(page, 'Pecanas').click();
  await expect(option(page, 'Pecanas')).toHaveAttribute('aria-pressed', 'false');
  await expect(section.locator('[data-list] li')).toHaveText(['Solo canela', 'Frosting de queso crema']);
});

test('«Agregar al pedido» guarda la línea y deja el rol en blanco', async ({ page }) => {
  const section = await openBuilder(page);
  const cta = section.locator('[data-cta]');
  await option(page, 'Manjar').click();
  await toCover(page);
  await option(page, 'Nutella').click();
  await expect(cta).toHaveText('Sigue: topping');
  await cta.click();
  await option(page, 'Fresas').click();
  await expect(cta).toHaveText('Sigue: ver mi rol');
  await cta.click();
  await expect(cta).toHaveText('Agregar al pedido');
  await cta.click();
  await expect(cta).toHaveText('Agregado ✓');

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('belrolls-cart') ?? 'null'));
  expect(saved).toEqual([
    {
      key: 'custom:manjar:nutella:fresas',
      qty: 1,
      spec: { kind: 'custom', fillingId: 'manjar', coverId: 'nutella', toppingIds: ['fresas'] },
    },
  ]);

  // Vuelve al paso Relleno, con el relleno incluido y sin cobertura ni topping.
  await expect(cta).toHaveText('Sigue: cobertura');
  await expect(cta).toBeEnabled();
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 16.00');
  await expect(section.locator('[data-stage] [data-cover]')).toHaveCount(0);
  await expect(section.locator('[data-stage] [data-top]')).toHaveCount(0);
  await expect(option(page, 'Solo canela')).toHaveAttribute('aria-pressed', 'true');
  await expect(option(page, 'Manjar')).toHaveAttribute('aria-pressed', 'false');
  await expect(section.locator('[data-stage] image[href$="/builder/inyectado-manjar.webp"]')).toHaveCount(0);
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('el relleno aparece sin manga', async ({ page }) => {
    const section = await openBuilder(page);
    await page.waitForLoadState('networkidle');
    // Se anota cualquier manga que llegue a la escena, aunque sea por un instante.
    await page.evaluate(() => {
      const stage = document.querySelector('#arma-tu-rol [data-stage]')!;
      const w = window as unknown as { bagSeen: boolean };
      w.bagSeen = false;
      new MutationObserver(() => {
        if (stage.querySelector('[data-bag] *')) w.bagSeen = true;
      }).observe(stage, { childList: true, subtree: true });
    });
    await option(page, 'Manjar').click();
    await expect(section).toHaveAttribute('data-busy', 'false');
    await expect(section.locator('[data-stage] [data-fill] image')).toHaveAttribute('href', '/builder/inyectado-manjar.webp');
    await option(page, 'Nutella').click();
    await expect(section).toHaveAttribute('data-busy', 'false');
    await expect(section.locator('[data-stage] [data-fill] image')).toHaveAttribute('href', '/builder/inyectado-nutella.webp');
    expect(await page.evaluate(() => (window as unknown as { bagSeen: boolean }).bagSeen)).toBe(false);
  });

  test('la cobertura aparece en menos de 200 ms', async ({ page }) => {
    await openBuilder(page);
    await page.waitForLoadState('networkidle');
    await toCover(page);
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
  await toCover(page);
  await option(page, 'Nutella').click();
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 18.50');
  await section.locator('[data-cta]').click();
  await option(page, 'Fresas').click();
  await expect(option(page, 'Fresas')).toHaveAttribute('aria-pressed', 'true');
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 18.50');
  await expect(section.locator('[data-cta]')).toHaveText('Sigue: ver mi rol');
});

test('las imágenes del armador se piden por etapas, nunca en la primera carga', async ({ page }) => {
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

  // A una pantalla: solo el rol base. Nada de rellenos, coberturas ni piezas.
  await page.evaluate((y) => scrollTo(0, y), top - 1.6 * vh);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/base.webp'))).toBe(true);
  await page.waitForLoadState('networkidle');
  expect(requested.map((u) => new URL(u).pathname)).toEqual(['/builder/base.webp']);

  // Ya en pantalla: espiral, rol con el copito y manga de cada relleno; todavía ninguna cobertura.
  await page.locator('#arma-tu-rol').scrollIntoViewIfNeeded();
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/fill-limon.webp'))).toBe(true);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/manga-manjar.webp'))).toBe(true);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/inyectado-pistacho.webp'))).toBe(true);
  await page.waitForLoadState('networkidle');
  const isCoverArt = (u: string) => /\/builder\/[a-z-]+\.webp$/.test(u) && !/\/builder\/(base|fill-|inyectado-|manga-)/.test(u);
  expect(requested.filter(isCoverArt)).toEqual([]);

  // Al pasar a Cobertura, las coberturas y sus chorros; al elegir la primera, las piezas (llegan mientras cae el chorro).
  const isPiece = (u: string) => /\/builder\/(fresa|arandano|pecana|durazno|chispas-chocolate|chispas-colores)-\d+\.webp$/.test(u);
  await toCover(page);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/caramelo.webp'))).toBe(true);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/pistacho-stream.webp'))).toBe(true);
  expect(requested.filter(isPiece)).toEqual([]);
  await option(page, 'Nutella').click();
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/fresa-1.webp'))).toBe(true);
  await expect.poll(() => requested.some((u) => u.endsWith('/builder/chispas-colores-12.webp'))).toBe(true);
});

test('tocar una opción que se va durante el cambio de paso no traba el armador', async ({ page }) => {
  const section = await openBuilder(page);
  const price = section.locator('[data-price-text]');
  await toCover(page);
  await option(page, 'Nutella').click();
  await expect(section).toHaveAttribute('data-busy', 'false');

  // Paso a Topping y, en el mismo instante, un toque a una cobertura que se está yendo.
  await page.evaluate(() => {
    const s = document.getElementById('arma-tu-rol')!;
    const old = [...s.querySelectorAll<HTMLButtonElement>('.opt')].find((b) => b.textContent?.startsWith('Frosting'))!;
    s.querySelector<HTMLButtonElement>('[data-cta]')!.click();
    old.click();
  });
  // La cobertura tocada al irse sí cuenta: Frosting (incluida) reemplaza a Nutella.
  await expect(price).toHaveText('S/ 16.00');
  await option(page, 'Fresas').click();
  await expect(option(page, 'Fresas')).toHaveAttribute('aria-pressed', 'true');

  // Y al revés: vuelta a Cobertura con un toque a un topping que se está yendo.
  await expect(section).toHaveAttribute('data-busy', 'false');
  await page.evaluate(() => {
    const s = document.getElementById('arma-tu-rol')!;
    const old = [...s.querySelectorAll<HTMLButtonElement>('.opt')].find((b) => b.textContent?.startsWith('Durazno'))!;
    [...s.querySelectorAll<HTMLButtonElement>('[data-steps] button')].find((b) => b.textContent === 'Cobertura')!.click();
    old.click();
  });
  // El topping tocado al irse también cuenta: reemplaza a Fresas en la lista del rol.
  await expect(section.locator('[data-list] li')).toHaveText(['Solo canela', 'Frosting de queso crema', /^Durazno/]);
  await expect(price).toHaveText('S/ 16.00');
  await option(page, 'Pistacho').click();
  await expect(price).toHaveText('S/ 18.50');
  await expect(option(page, 'Pistacho')).toHaveAttribute('aria-pressed', 'true');
  // Levantar, verter y volver a soltar el durazno toma unos segundos.
  await expect(section).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
});

test('la lista del rol nombra el relleno como «Relleno de …»', async ({ page }) => {
  const section = await openBuilder(page);
  await option(page, 'Nutella').click();
  const items = section.locator('[data-list] li');
  await expect(items).toHaveText(['Relleno de Nutella']);
  await toCover(page);
  await option(page, 'Nutella').click();
  await expect(items).toHaveText(['Relleno de Nutella', 'Nutella']);
});

// Cualquiera de las tres imágenes del relleno basta para que no se pueda mostrar.
for (const file of ['fill-nutella', 'inyectado-nutella', 'manga-nutella']) {
  test(`si ${file}.webp no carga, la elección vuelve al relleno anterior`, async ({ page }) => {
    await page.route(`**/builder/${file}.webp`, (route) => route.abort());
    const section = await openBuilder(page);
    await option(page, 'Nutella').click();
    await expect(section).toHaveAttribute('data-busy', 'false');
    await expect(option(page, 'Solo canela')).toHaveAttribute('aria-pressed', 'true');
    await expect(option(page, 'Nutella')).toHaveAttribute('aria-pressed', 'false');
    await expect(section.locator('[data-price-text]')).toHaveText('S/ 16.00');
    // «Solo canela» se nombra tal cual, sin «Relleno de».
    await expect(section.locator('[data-list] li')).toHaveText(['Solo canela']);
    // La escena no cambió: ni manga ni relleno.
    await expect(section.locator('[data-stage] [data-fill] *')).toHaveCount(0);
    await expect(section.locator('[data-stage] [data-bag] *')).toHaveCount(0);
  });
}

test('sin rellenos disponibles el armador sigue con el incluido', async ({ page }) => {
  await page.route((url) => url.pathname === '/', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /(<script[^>]*id="store-data"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_m, open: string, json: string, close: string) => {
        const data = JSON.parse(json);
        for (const f of data.catalog.fillings) f.available = false;
        return open + JSON.stringify(data).replace(/</g, '\\u003c') + close;
      },
    );
    await route.fulfill({ response, body });
  });
  const section = await openBuilder(page);
  await expect(option(page, 'Solo canela')).toHaveAttribute('aria-pressed', 'true');
  await expect(section.locator('[data-cta]')).toHaveText('Sigue: cobertura');
  await toCover(page);
  await option(page, 'Frosting de queso crema').click();
  await expect(section.locator('[data-price-text]')).toHaveText('S/ 16.00');
  await expect(section).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });
});
