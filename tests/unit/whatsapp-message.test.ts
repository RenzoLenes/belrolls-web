import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/data/catalog';
import { storeSettings } from '../../src/data/store-settings';
import type { Cart, RollSpec } from '../../src/lib/cart';
import { buildOrderMessage, whatsappUrl } from '../../src/lib/whatsapp-message';

const nutella: RollSpec = { kind: 'custom', coverId: 'nutella', toppingIds: ['fresas', 'pecanas'] };
const choco: RollSpec = { kind: 'flavor', flavorId: 'chocolucuma' };
const cart: Cart = [
  { key: 'a', qty: 2, spec: nutella },
  { key: 'b', qty: 1, spec: choco },
];
const details = { name: 'Ana', district: 'Miraflores', deliveryDate: '2026-12-23' };

describe('mensaje de WhatsApp', () => {
  it('arma el texto exacto', () => {
    expect(buildOrderMessage(cart, details, catalog, storeSettings)).toBe(
      [
        '¡Hola, Belrolls! Quiero hacer este pedido:',
        '',
        '2 x Rol armado: Nutella con fresas y pecanas (S/ 21.00 c/u)',
        '1 x Chocolúcuma (S/ 15.00)',
        '',
        'Total: S/ 57.00 + envío gratis',
        'Entrega: miércoles 23 de diciembre',
        'Nombre: Ana',
        'Distrito: Miraflores',
      ].join('\n'),
    );
  });

  it('con 2 roles el envío es por coordinar', () => {
    const two: Cart = [{ key: 'a', qty: 2, spec: nutella }];
    expect(buildOrderMessage(two, details, catalog, storeSettings)).toContain(
      'Total: S/ 42.00 + envío por coordinar',
    );
  });

  it('agrega la dedicatoria al final', () => {
    const msg = buildOrderMessage(cart, { ...details, giftNote: 'Feliz cumple' }, catalog, storeSettings);
    expect(msg.endsWith('\nDistrito: Miraflores\nDedicatoria: Feliz cumple')).toBe(true);
  });

  it('omite la dedicatoria vacía', () => {
    const msg = buildOrderMessage(cart, { ...details, giftNote: '  \n ' }, catalog, storeSettings);
    expect(msg).not.toContain('Dedicatoria');
  });

  it('convierte saltos de línea en espacios', () => {
    const msg = buildOrderMessage(
      cart,
      { ...details, name: 'Ana\r\nPérez', district: '\tSan\n\nIsidro ', giftNote: 'Hola\nmundo' },
      catalog,
      storeSettings,
    );
    expect(msg).toContain('Nombre: Ana Pérez\n');
    expect(msg).toContain('Distrito: San Isidro\n');
    expect(msg).toContain('Dedicatoria: Hola mundo');
  });

  it('la URL conserva &, # y tildes', () => {
    const msg = buildOrderMessage(cart, { ...details, name: 'Ana & José #1' }, catalog, storeSettings);
    const url = whatsappUrl(msg, storeSettings);
    expect(url.startsWith('https://wa.me/51914907495?text=')).toBe(true);
    expect(new URL(url).searchParams.get('text')).toBe(msg);
    expect(msg).toContain('Nombre: Ana & José #1');
  });
});
