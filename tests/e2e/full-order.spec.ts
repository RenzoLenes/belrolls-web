import { expect, test, type Page } from '@playwright/test';
import { withStoreData } from './store-data';

// Recorridos completos de punta a punta. Reloj fijo en Lima; ninguna prueba abre WhatsApp:
// cualquier pedido a wa.me se corta y solo se lee el enlace.

const LIMA_SUNDAY = new Date('2026-12-20T13:00:00-05:00');

let waRequests: string[];

test.beforeEach(async ({ page, context }) => {
  waRequests = [];
  await context.route(/https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => {
    waRequests.push(route.request().url());
    return route.abort();
  });
  await page.clock.setFixedTime(LIMA_SUNDAY);
  await withStoreData(page);
});

test.afterEach(() => {
  expect(waRequests).toEqual([]);
});

const decodedText = (href: string | null) => new URL(href ?? '').searchParams.get('text');

const builderOption = (page: Page, name: string) =>
  page.locator('#arma-tu-rol').getByRole('button', { name: new RegExp(`^${name}`) });

test('pedido completo en el celular: un rol armado y dos sabores llegan al envío gratis', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'recorrido pensado para 390 × 844');
  await page.goto('/');

  // 1. Armar un rol: relleno de Nutella, cobertura Nutella y fresas.
  await page.locator('[data-hero]').getByRole('link', { name: 'Arma tu rol' }).click();
  const builder = page.locator('#arma-tu-rol');
  await expect(builder).toHaveAttribute('data-ready', 'true');
  const cta = builder.locator('[data-cta]');
  await builderOption(page, 'Nutella').click();
  await expect(cta).toHaveText('Sigue: cobertura');
  await cta.click();
  await expect(builder.locator('[data-options]')).toHaveAttribute('aria-label', 'Coberturas');
  await builderOption(page, 'Nutella').click();
  await cta.click();
  await builderOption(page, 'Fresas').click();
  await expect(builder.locator('[data-price-text]')).toHaveText('S/ 21.00');
  await cta.click();
  await expect(cta).toHaveText('Agregar al pedido');
  await cta.click();
  await expect(page.locator('[data-open-order]')).toHaveAccessibleName('Pedido 1 rol');

  // 2. Dos sabores: uno del destacado y otro del menú.
  const carousel = page.locator('#sabores').getByRole('region', { name: 'Sabores destacados' });
  await carousel.scrollIntoViewIfNeeded();
  await expect(carousel).toHaveAttribute('data-ready', 'true');
  await carousel.getByRole('button', { name: 'Agregar Fresas con manjar al pedido' }).click();
  await page.locator('#menu').getByRole('button', { name: 'Agregar Tres leches al pedido' }).click();
  await expect(page.locator('[data-open-order]')).toHaveAccessibleName('Pedido 3 roles');

  // 3. El pedido ya tiene envío gratis.
  await page.locator('[data-open-order]').click();
  const dialog = page.getByRole('dialog', { name: 'Tu pedido' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('listitem')).toHaveCount(3);
  await expect(dialog.getByText('Tienes envío gratis')).toBeVisible();
  await expect(dialog.getByText('El envío se coordina por WhatsApp')).toBeHidden();

  // 4. Datos y mensaje exacto.
  await expect(dialog.getByRole('radio', { name: 'miércoles 23 de diciembre' })).toBeChecked();
  await dialog.getByLabel('Nombre').fill('Ana');
  await dialog.getByLabel('Distrito').fill('Miraflores');
  const link = dialog.getByRole('link', { name: 'Pedir por WhatsApp' });
  // Sin dirección no sale: se enfoca el campo y se explica.
  await link.click();
  await expect(dialog.getByText('Falta tu dirección.')).toBeVisible();
  await expect(dialog.getByLabel('Dirección')).toBeFocused();
  await dialog.getByLabel('Dirección').fill('Av. Larco 345, dpto. 502');
  await expect(dialog.getByText('Falta tu dirección.')).toBeHidden();
  await expect(link).toHaveAttribute('href', /^https:\/\/wa\.me\/51933632662\?text=/);
  expect(decodedText(await link.getAttribute('href'))).toBe(
    [
      '¡Hola, Belrolls! Quiero hacer este pedido:',
      '',
      '1 x Rol armado: Nutella, relleno de nutella, con fresas (S/ 21.00)',
      '1 x Fresas con manjar (S/ 16.00)',
      '1 x Tres leches (S/ 16.00)',
      '',
      'Total: S/ 53.00 + envío gratis',
      'Entrega: miércoles 23 de diciembre',
      'Nombre: Ana',
      'Distrito: Miraflores',
      'Dirección: Av. Larco 345, dpto. 502',
    ].join('\n'),
  );
});

// Avanza con Tab (o Shift+Tab) hasta que el foco cumpla la condición.
async function tabUntil(page: Page, matches: (el: Element) => boolean, { back = false, max = 40 } = {}) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
    const hit = await page.evaluate(
      (src) => {
        const el = document.activeElement;
        return !!el && (new Function('el', `return (${src})(el)`) as (e: Element) => boolean)(el);
      },
      matches.toString(),
    );
    if (hit) return;
  }
  throw new Error(`No se llegó con el teclado a: ${matches.toString()}`);
}

const startsWith = (text: string) =>
  new Function('el', `return (el.textContent || '').trim().startsWith(${JSON.stringify(text)})`) as (
    el: Element,
  ) => boolean;

test('recorrido completo solo con teclado', async ({ page }) => {
  await page.goto('/');
  const builder = page.locator('#arma-tu-rol');
  const idle = () => expect(builder).toHaveAttribute('data-busy', 'false', { timeout: 15_000 });

  // Desde arriba hasta el «Arma tu rol» de la portada.
  await tabUntil(page, (el) => !!el.closest('[data-hero]') && el.getAttribute('href') === '#arma-tu-rol');
  await page.keyboard.press('Enter');
  await expect(builder).toHaveAttribute('data-ready', 'true');

  // Relleno: el incluido ya viene elegido; sigue a la cobertura.
  await tabUntil(page, startsWith('Sigue: cobertura'));
  await page.keyboard.press('Enter');
  await idle();
  await expect(builderOption(page, 'Frosting')).toBeVisible();

  // Cobertura: las opciones están antes del botón principal, se vuelve con Shift+Tab.
  await tabUntil(page, startsWith('Nutella'), { back: true });
  await page.keyboard.press('Enter');
  await expect(builderOption(page, 'Nutella')).toHaveAttribute('aria-pressed', 'true');
  await idle();

  // «Sigue: topping».
  await tabUntil(page, startsWith('Sigue: topping'));
  await page.keyboard.press('Enter');
  await idle();
  await expect(builderOption(page, 'Fresas')).toBeVisible();

  // Topping: está antes del botón principal, se vuelve con Shift+Tab. Elegir otro lo cambia.
  await tabUntil(page, startsWith('Fresas'), { back: true });
  await page.keyboard.press('Space');
  await expect(builderOption(page, 'Fresas')).toHaveAttribute('aria-pressed', 'true');
  await idle();
  await tabUntil(page, startsWith('Pecanas'));
  await page.keyboard.press('Space');
  await expect(builderOption(page, 'Pecanas')).toHaveAttribute('aria-pressed', 'true');
  await expect(builderOption(page, 'Fresas')).toHaveAttribute('aria-pressed', 'false');
  await expect(builder.locator('[data-price-text]')).toHaveText('S/ 18.50');
  await idle();

  // «Sigue: ver mi rol» y «Agregar al pedido».
  await tabUntil(page, startsWith('Sigue: ver mi rol'));
  await page.keyboard.press('Enter');
  await idle();
  await expect(page.locator(':focus')).toHaveText('Agregar al pedido');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-open-order]')).toContainText('1');

  // «Ver mi pedido» abre el panel.
  await tabUntil(page, startsWith('Ver mi pedido'));
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Tu pedido' });
  await expect(dialog).toBeVisible();

  // Datos del pedido.
  await tabUntil(page, (el) => el.getAttribute('name') === 'name');
  await page.keyboard.type('Ana');
  await page.keyboard.press('Tab');
  await expect(dialog.getByLabel('Distrito')).toBeFocused();
  await page.keyboard.type('Miraflores');
  await page.keyboard.press('Tab');
  await expect(dialog.getByLabel('Dirección')).toBeFocused();
  await page.keyboard.type('Av. Larco 345');

  // Hasta el enlace de WhatsApp, sin activarlo.
  await tabUntil(page, startsWith('Pedir por WhatsApp'));
  const link = dialog.getByRole('link', { name: 'Pedir por WhatsApp' });
  await expect(link).toBeFocused();
  const text = decodedText(await link.getAttribute('href'));
  expect(text).toContain('1 x Rol armado: Nutella con pecanas (S/ 18.50)');
  expect(text).not.toContain('relleno de');
  expect(text).toContain('Entrega: miércoles 23 de diciembre');
  expect(text).toContain('Nombre: Ana');
  expect(text).toContain('Distrito: Miraflores');
  expect(text).toContain('Dirección: Av. Larco 345');
});
