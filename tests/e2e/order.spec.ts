import { expect, test, type Page } from '@playwright/test';

// Panel «Tu pedido». Reloj fijo en Lima; ninguna prueba abre WhatsApp: solo se lee el enlace.

const LIMA_SUNDAY = new Date('2026-12-20T13:00:00-05:00');
const LIMA_WEDNESDAY = new Date('2026-12-23T13:00:00-05:00');

const nutella = { kind: 'custom', fillingId: 'canela', coverId: 'nutella', toppingIds: ['fresas'] };
const choco = { kind: 'flavor', flavorId: 'chocolucuma' };
const line = (spec: typeof nutella | typeof choco, qty: number) => ({
  key: spec.kind === 'flavor' ? `flavor:${(spec as typeof choco).flavorId}` : 'custom:canela:nutella:fresas',
  qty,
  spec,
});

type StoreJson = { catalog: any; settings: any };

// Reemplaza los datos incrustados en #store-data antes de que la página los lea.
async function withStoreData(page: Page, mutate: (data: StoreJson) => void) {
  await page.route((url) => url.pathname === '/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const body = html.replace(
      /(<script[^>]*id="store-data"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_m, open: string, json: string, close: string) => {
        const data = JSON.parse(json) as StoreJson;
        mutate(data);
        return open + JSON.stringify(data).replace(/</g, '\\u003c') + close;
      },
    );
    await route.fulfill({ response, body });
  });
}

// Deja el pedido guardado y recarga, como quien vuelve a la página.
async function seedCart(page: Page, cart: unknown[]) {
  await page.goto('/');
  await page.evaluate((c) => localStorage.setItem('belrolls-cart', JSON.stringify(c)), cart);
  await page.reload();
}

async function openOrder(page: Page) {
  await page.locator('[data-open-order]').click();
  const dialog = page.getByRole('dialog', { name: 'Tu pedido' });
  await expect(dialog).toBeVisible();
  return dialog;
}

const waLink = (page: Page) => page.getByRole('dialog').getByRole('link', { name: 'Pedir por WhatsApp' });
const decodedText = (href: string | null) => new URL(href ?? '').searchParams.get('text');

let waRequests: string[];

test.beforeEach(async ({ page, context }) => {
  // Red de seguridad: cualquier salida a WhatsApp se corta y se registra.
  waRequests = [];
  await context.route(/https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => {
    waRequests.push(route.request().url());
    return route.abort();
  });
  await page.clock.setFixedTime(LIMA_SUNDAY);
});

test('con S/ 18.50 faltan S/ 16.50 para el envío gratis; al pasar de S/ 35 ya lo tiene', async ({ page }) => {
  await seedCart(page, [line(nutella, 1)]);
  await expect(page.locator('[data-open-order]')).toContainText('1');
  const dialog = await openOrder(page);
  await expect(dialog.getByText('Te faltan S/ 16.50 para el envío gratis')).toBeVisible();
  await expect(dialog.getByText('El envío se coordina por WhatsApp')).toBeVisible();
  await dialog.getByRole('button', { name: /^Agregar uno/ }).click();
  await expect(dialog.getByText('Tienes envío gratis')).toBeVisible();
  await expect(dialog.getByText('El envío se coordina por WhatsApp')).toBeHidden();
  await expect(page.locator('[data-open-order]')).toContainText('2');
});

test('ofrece el miércoles 23, el viernes 25 y el lunes 28', async ({ page }) => {
  await seedCart(page, [line(nutella, 1)]);
  const dialog = await openOrder(page);
  const radios = dialog.getByRole('radio');
  await expect(radios).toHaveCount(3);
  await expect(dialog.getByRole('radio', { name: 'miércoles 23 de diciembre' })).toBeChecked();
  await expect(dialog.getByRole('radio', { name: 'viernes 25 de diciembre' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'lunes 28 de diciembre' })).toBeVisible();
});

test('sin nombre, distrito o dirección el botón enfoca el campo vacío y explica qué falta', async ({ page }) => {
  await seedCart(page, [line(nutella, 1)]);
  const dialog = await openOrder(page);
  const name = dialog.getByLabel('Nombre');
  const district = dialog.getByLabel('Distrito');
  const address = dialog.getByLabel('Dirección');

  await waLink(page).click();
  await expect(name).toBeFocused();
  await expect(dialog.getByText('Faltan tu nombre, tu distrito y tu dirección.')).toBeVisible();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('Faltan tu nombre, tu distrito y tu dirección.');

  await name.fill('Ana');
  await waLink(page).click();
  await expect(district).toBeFocused();
  await expect(district).toHaveAccessibleDescription('Faltan tu distrito y tu dirección.');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');

  // Solo espacios tampoco vale.
  await district.fill('   ');
  await waLink(page).click();
  await expect(district).toBeFocused();

  await district.fill('Miraflores');
  await waLink(page).click();
  await expect(address).toBeFocused();
  await expect(address).toHaveAttribute('aria-invalid', 'true');
  await expect(address).toHaveAccessibleDescription('Falta tu dirección.');
  await expect(district).not.toHaveAttribute('aria-invalid', 'true');

  // Al escribirla, el aviso se va.
  await address.fill('Av. Larco 345');
  await expect(dialog.getByText('Falta tu dirección.')).toBeHidden();
  await expect(address).not.toHaveAttribute('aria-invalid', 'true');

  await expect(dialog).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
  expect(waRequests).toEqual([]);
});

test('completo, el botón es un enlace con el mensaje exacto', async ({ page }) => {
  await seedCart(page, [line(nutella, 2), line(choco, 1)]);
  const dialog = await openOrder(page);
  await dialog.getByLabel('Nombre').fill('Ana & José');
  await dialog.getByLabel('Distrito').fill('Miraflores');
  await dialog.getByLabel('Dirección').fill('Av. Larco 345, dpto. 502');
  await dialog.getByLabel(/Dedicatoria/).fill('Feliz cumple #30');

  const link = waLink(page);
  expect(await link.evaluate((el) => el.tagName)).toBe('A');
  await expect(link).toHaveAttribute('href', /^https:\/\/wa\.me\/51933632662\?text=/);
  expect(decodedText(await link.getAttribute('href'))).toBe(
    [
      '¡Hola, Belrolls! Quiero hacer este pedido:',
      '',
      '2 x Rol armado: Nutella con fresas (S/ 18.50 c/u)',
      '1 x Lúcuma con chocolate (S/ 21.00)',
      '',
      'Total: S/ 58.00 + envío gratis',
      'Entrega: miércoles 23 de diciembre',
      'Nombre: Ana & José',
      'Distrito: Miraflores',
      'Dirección: Av. Larco 345, dpto. 502',
      'Dedicatoria: Feliz cumple #30',
    ].join('\n'),
  );

  await dialog.getByRole('radio', { name: 'viernes 25 de diciembre' }).check();
  expect(decodedText(await link.getAttribute('href'))).toContain('Entrega: viernes 25 de diciembre');
  await expect(dialog.getByText('Tu pedido queda confirmado cuando te respondemos por WhatsApp')).toBeVisible();
});

test('con la pestaña abierta desde antes, un día vencido no se envía', async ({ page }) => {
  await seedCart(page, [line(nutella, 1)]);
  const dialog = await openOrder(page);
  await dialog.getByRole('radio', { name: 'miércoles 23 de diciembre' }).check();
  await dialog.getByLabel('Nombre').fill('Ana');
  await dialog.getByLabel('Distrito').fill('Miraflores');
  await dialog.getByLabel('Dirección').fill('Av. Larco 345');

  await page.clock.setFixedTime(LIMA_WEDNESDAY);
  await waLink(page).click();

  await expect(dialog.getByText('Ese día ya no está disponible')).toBeVisible();
  await expect(dialog.getByRole('radio')).toHaveCount(3);
  await expect(dialog.getByRole('radio', { name: 'miércoles 23 de diciembre' })).toHaveCount(0);
  await expect(dialog.getByRole('radio', { name: 'viernes 25 de diciembre' })).toBeFocused();
  await expect(dialog.getByRole('radio', { name: 'miércoles 30 de diciembre' })).toBeVisible();
  for (const radio of await dialog.getByRole('radio').all()) await expect(radio).not.toBeChecked();
  expect(new URL(page.url()).pathname).toBe('/');
  expect(waRequests).toEqual([]);

  await dialog.getByRole('radio', { name: 'viernes 25 de diciembre' }).check();
  await expect(dialog.getByText('Ese día ya no está disponible')).toBeHidden();
  expect(decodedText(await waLink(page).getAttribute('href'))).toContain('Entrega: viernes 25 de diciembre');
});

test('si el día elegido vence con el panel cerrado, se avisa al volver a abrirlo', async ({ page }) => {
  await seedCart(page, [line(nutella, 1)]);
  let dialog = await openOrder(page);
  await dialog.getByRole('radio', { name: 'miércoles 23 de diciembre' }).check();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.clock.setFixedTime(LIMA_WEDNESDAY);
  dialog = await openOrder(page);
  await expect(dialog.getByText('Ese día ya no está disponible')).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'miércoles 23 de diciembre' })).toHaveCount(0);
  await expect(dialog.getByRole('radio', { name: 'viernes 25 de diciembre' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'lunes 28 de diciembre' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'miércoles 30 de diciembre' })).toBeVisible();
  for (const radio of await dialog.getByRole('radio').all()) await expect(radio).not.toBeChecked();
});

test('con la cocina cerrada no hay botón y se lee cuándo reabre', async ({ page }) => {
  await withStoreData(page, (d) => {
    d.settings.seasons = [{ ordersFrom: '2027-01-04', deliverFrom: '2027-01-06', deliverTo: '2027-01-31' }];
  });
  await seedCart(page, [line(nutella, 1)]);
  const dialog = await openOrder(page);
  await expect(dialog.getByText('lunes 4 de enero')).toBeVisible();
  await expect(waLink(page)).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Copiar pedido' })).toHaveCount(0);
  await expect(dialog.getByRole('radio')).toHaveCount(0);
  await expect(dialog.getByLabel('Nombre')).toBeHidden();
  await expect(dialog.getByText('Día de entrega')).toBeHidden();
});

test('con la cocina cerrada y sin fecha, se anuncian nuevas fechas', async ({ page }) => {
  await withStoreData(page, (d) => {
    d.settings.seasons = [];
  });
  await seedCart(page, [line(nutella, 1)]);
  const dialog = await openOrder(page);
  await expect(dialog.getByText('Pronto anunciaremos nuevas fechas')).toBeVisible();
  await expect(waLink(page)).toHaveCount(0);
});

test('con la cocina cerrada y el pedido vacío, también se lee cuándo reabre', async ({ page }) => {
  await withStoreData(page, (d) => {
    d.settings.seasons = [{ ordersFrom: '2027-01-04', deliverFrom: '2027-01-06', deliverTo: '2027-01-31' }];
  });
  await page.goto('/');
  const dialog = await openOrder(page);
  await expect(dialog.getByText('Todavía no hay roles en tu pedido')).toBeVisible();
  await expect(dialog.getByText('Volvemos a recibir pedidos el lunes 4 de enero.')).toBeVisible();
});

test('con la cocina cerrada sin fecha y el pedido vacío, se anuncian nuevas fechas', async ({ page }) => {
  await withStoreData(page, (d) => {
    d.settings.seasons = [];
  });
  await page.goto('/');
  const dialog = await openOrder(page);
  await expect(dialog.getByText('Todavía no hay roles en tu pedido')).toBeVisible();
  await expect(dialog.getByText('Pronto anunciaremos nuevas fechas')).toBeVisible();
});

test('al recargar, el pedido sigue ahí con sus cambios', async ({ page }) => {
  await seedCart(page, [line(nutella, 1), line(choco, 1)]);
  let dialog = await openOrder(page);
  await dialog.getByRole('button', { name: /^Agregar uno: Lúcuma con chocolate/ }).click();
  await dialog.getByRole('button', { name: /^Quitar Rol armado/ }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('[data-open-order]')).toContainText('2');
  dialog = await openOrder(page);
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
  await expect(dialog.getByRole('listitem')).toContainText('Lúcuma con chocolate');
  await expect(dialog.getByRole('listitem')).toContainText('S/ 42.00');
});

test('un producto deshabilitado se retira y se avisa', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(
    (c) => localStorage.setItem('belrolls-cart', JSON.stringify(c)),
    [line(nutella, 1), line(choco, 2)],
  );
  await withStoreData(page, (d) => {
    d.catalog.flavors.find((f: { id: string }) => f.id === 'chocolucuma').available = false;
  });
  await page.reload();
  const dialog = await openOrder(page);
  await expect(dialog.getByText('Retiramos de tu pedido: Lúcuma con chocolate, ya no está disponible.')).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveCount(1);
});

test('con el pedido vacío se invita a armar un rol', async ({ page }) => {
  await page.goto('/');
  const dialog = await openOrder(page);
  const link = dialog.getByRole('link', { name: 'Arma tu rol' });
  await expect(link).toHaveAttribute('href', '#arma-tu-rol');
  await expect(waLink(page)).toHaveCount(0);
  await link.click();
  await expect(dialog).toBeHidden();
});

test('Escape cierra el panel y el foco vuelve al botón', async ({ page }) => {
  await seedCart(page, [line(nutella, 1)]);
  const opener = page.locator('[data-open-order]');
  await openOrder(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(opener).toBeFocused();
});

test('«Ver mi pedido» del armador abre el panel', async ({ page }) => {
  await page.goto('/');
  const section = page.locator('#arma-tu-rol');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toHaveAttribute('data-ready', 'true');
  const cta = section.locator('[data-cta]');
  await section.getByRole('button', { name: /^Manjar Incluido/ }).click();
  await cta.click();
  await expect(section.locator('[data-options]')).toHaveAttribute('aria-label', 'Coberturas');
  await section.getByRole('button', { name: /^Nutella/ }).click();
  await cta.click();
  await cta.click();
  await cta.click();
  await section.getByRole('button', { name: 'Ver mi pedido' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tu pedido' });
  await expect(dialog).toBeVisible();
  // El relleno elegido aparece en el texto de la línea; el precio suma la cobertura exclusiva (16 + 2.50 = S/ 18.50).
  await expect(dialog.getByRole('listitem')).toContainText('Rol armado: Nutella, relleno de manjar');
  await expect(dialog.getByRole('listitem')).toContainText('S/ 18.50');
});

test.describe('portapapeles', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('«Copiar pedido» deja el mensaje en el portapapeles', async ({ page }) => {
    await seedCart(page, [line(choco, 1)]);
    const dialog = await openOrder(page);
    await dialog.getByLabel('Nombre').fill('Ana');
    await dialog.getByLabel('Distrito').fill('Surco');
    await dialog.getByLabel('Dirección').fill('Jr. Monte Rosa 120');
    await dialog.getByRole('button', { name: 'Copiar pedido' }).click();
    await expect(dialog.getByText('Pedido copiado')).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(decodedText(await waLink(page).getAttribute('href')));
    expect(copied).toContain('1 x Lúcuma con chocolate (S/ 21.00)');
    expect(copied).toContain('Nombre: Ana');
    expect(copied).toContain('Dirección: Jr. Monte Rosa 120');
  });
});
