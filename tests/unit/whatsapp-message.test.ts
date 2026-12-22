import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/data/catalog';
import { storeSettings } from '../../src/data/store-settings';
import type { Cart, RollSpec } from '../../src/lib/cart';
import { buildOrderMessage, whatsappUrl } from '../../src/lib/whatsapp-message';

const nutella: RollSpec = { kind: 'custom', fillingId: 'canela', coverId: 'nutella', toppingIds: ['fresas'] };
const choco: RollSpec = { kind: 'flavor', flavorId: 'chocolucuma' };
const cart: Cart = [
  { key: 'a', qty: 2, spec: nutella },
  { key: 'b', qty: 1, spec: choco },
];
const details = { name: 'Ana', district: 'Miraflores', address: 'Av. Larco 345, dpto. 502', deliveryDate: '2026-12-23' };

describe('mensaje de WhatsApp', () => {
  it('arma el texto exacto', () => {
    expect(buildOrderMessage(cart, details, catalog, storeSettings)).toBe(
      [
        '¡Hola, Belrolls! Quiero hacer este pedido:',
        '',
        '2 x Rol armado: Nutella con fresas (S/ 18.50 c/u)',
        '1 x Lúcuma con chocolate (S/ 21.00)',
        '',
        'Total: S/ 58.00 + envío gratis',
        'Entrega: miércoles 23 de diciembre',
        'Nombre: Ana',
        'Distrito: Miraflores',
        'Dirección: Av. Larco 345, dpto. 502',
      ].join('\n'),
    );
  });

  it('un rol con relleno exclusivo lo nombra y lo cobra', () => {
    const filled: Cart = [{ key: 'a', qty: 1, spec: { kind: 'custom', fillingId: 'nutella', coverId: 'frosting', toppingIds: ['fresas'] } }];
    const msg = buildOrderMessage(filled, details, catalog, storeSettings);
    expect(msg).toContain('1 x Rol armado: Frosting de queso crema, relleno de nutella, con fresas (S/ 18.50)');
    expect(msg).toContain('Total: S/ 18.50');
  });

  it('nombra bien un relleno nuevo de la carta', () => {
    const jam: Cart = [
      { key: 'a', qty: 1, spec: { kind: 'custom', fillingId: 'arandano', coverId: 'caramelo', toppingIds: ['chispas-chocolate'] } },
    ];
    const msg = buildOrderMessage(jam, details, catalog, storeSettings);
    expect(msg).toContain('1 x Rol armado: Salsa de caramelo, relleno de mermelada de arándano, con chispas de chocolate (S/ 16.00)');
  });

  it('con menos de S/ 35 el envío es por coordinar', () => {
    const one: Cart = [{ key: 'a', qty: 1, spec: nutella }];
    expect(buildOrderMessage(one, details, catalog, storeSettings)).toContain(
      'Total: S/ 18.50 + envío por coordinar',
    );
  });

  it('con S/ 35 o más el envío es gratis', () => {
    const two: Cart = [{ key: 'a', qty: 2, spec: nutella }];
    expect(buildOrderMessage(two, details, catalog, storeSettings)).toContain('Total: S/ 37.00 + envío gratis');
  });

  it('agrega la dedicatoria al final', () => {
    const msg = buildOrderMessage(cart, { ...details, giftNote: 'Feliz cumple' }, catalog, storeSettings);
    expect(msg.endsWith('\nDistrito: Miraflores\nDirección: Av. Larco 345, dpto. 502\nDedicatoria: Feliz cumple')).toBe(true);
  });

  it('omite la dedicatoria vacía', () => {
    const msg = buildOrderMessage(cart, { ...details, giftNote: '  \n ' }, catalog, storeSettings);
    expect(msg).not.toContain('Dedicatoria');
  });

  it('convierte saltos de línea en espacios', () => {
    const msg = buildOrderMessage(
      cart,
      { ...details, name: 'Ana\r\nPérez', district: '\tSan\n\nIsidro ', address: ' Jr. Lima\n123\t', giftNote: 'Hola\nmundo' },
      catalog,
      storeSettings,
    );
    expect(msg).toContain('Nombre: Ana Pérez\n');
    expect(msg).toContain('Distrito: San Isidro\n');
    expect(msg).toContain('Dirección: Jr. Lima 123\n');
    expect(msg).toContain('Dedicatoria: Hola mundo');
  });

  it('la URL conserva &, # y tildes', () => {
    const msg = buildOrderMessage(cart, { ...details, name: 'Ana & José #1' }, catalog, storeSettings);
    const url = whatsappUrl(msg, storeSettings);
    expect(url.startsWith('https://wa.me/51933632662?text=')).toBe(true);
    expect(new URL(url).searchParams.get('text')).toBe(msg);
    expect(msg).toContain('Nombre: Ana & José #1');
  });
  it('convierte en espacio cualquier separador de línea', () => {
    const name = 'Ana\vMaría\fdel\u0085Carmen\u2028Pérez\u2029Ruiz';
    const msg = buildOrderMessage(cart, { ...details, name }, catalog, storeSettings);
    expect(msg).toContain('Nombre: Ana María del Carmen Pérez Ruiz\n');
  });

  it('un nombre con emoji llega completo en el enlace', () => {
    const msg = buildOrderMessage(cart, { ...details, name: 'Ana 🎂' }, catalog, storeSettings);
    expect(msg).toContain('Nombre: Ana 🎂\n');
    expect(new URL(whatsappUrl(msg, storeSettings)).searchParams.get('text')).toBe(msg);
  });

  it('quita los sustitutos sueltos para que el enlace nunca falle', () => {
    const msg = buildOrderMessage(
      cart,
      { ...details, name: 'Ana\uD83D', district: '\uDE00Miraflores', giftNote: 'Hola \uDC00\uD800' },
      catalog,
      storeSettings,
    );
    expect(msg).toContain('Nombre: Ana\n');
    expect(msg).toContain('Distrito: Miraflores\n');
    expect(msg.endsWith('Dedicatoria: Hola')).toBe(true);
    expect(() => whatsappUrl(msg, storeSettings)).not.toThrow();
  });
});
