import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/data/catalog';
import { storeSettings } from '../../src/data/store-settings';
import type { Cart, RollSpec } from '../../src/lib/cart';
import { describeRoll, formatSoles, formatSolesShort, rollCount, amountUntilFreeShipping, unitPrice, cartTotal } from '../../src/lib/pricing';

const nutella: RollSpec = { kind: 'custom', fillingId: 'canela', coverId: 'nutella', toppingIds: ['fresas', 'pecanas'] };
const choco: RollSpec = { kind: 'flavor', flavorId: 'chocolucuma' };
const lines = (n: number): Cart => (n === 0 ? [] : [{ key: 'a', qty: n, spec: choco }]);

describe('precios', () => {
  it('formatea soles', () => {
    expect(formatSoles(1800)).toBe('S/ 18.00');
    expect(formatSoles(5)).toBe('S/ 0.05');
  });
  it('precio de un rol armado y de un sabor', () => {
    expect(unitPrice(nutella, catalog)).toBe(1850);
    expect(unitPrice(choco, catalog)).toBe(2100);
  });
  it('suma el relleno exclusivo al precio; los demás rellenos van incluidos', () => {
    expect(unitPrice({ ...nutella, fillingId: 'nutella' } as RollSpec, catalog)).toBe(2100);
    expect(unitPrice({ ...nutella, fillingId: 'manjar' } as RollSpec, catalog)).toBe(1850);
  });
  it('un relleno y una cobertura exclusivos suman S/ 2.50 cada uno', () => {
    const spec: RollSpec = { kind: 'custom', fillingId: 'pistacho', coverId: 'lucuma', toppingIds: [] };
    expect(unitPrice(spec, catalog)).toBe(1600 + 250 + 250);
  });
  it('los toppings van incluidos: tres no cambian el precio', () => {
    const plain: RollSpec = { kind: 'custom', fillingId: 'canela', coverId: 'caramelo', toppingIds: [] };
    expect(unitPrice(plain, catalog)).toBe(1600);
    expect(unitPrice({ ...plain, toppingIds: ['chispas-chocolate', 'durazno', 'chispas-colores'] }, catalog)).toBe(1600);
  });
  it('lanza error con ids desconocidos', () => {
    expect(() => unitPrice({ kind: 'flavor', flavorId: 'x' }, catalog)).toThrow();
    expect(() => unitPrice({ kind: 'custom', fillingId: 'x', coverId: 'nutella', toppingIds: [] }, catalog)).toThrow();
    expect(() => unitPrice({ kind: 'custom', fillingId: 'canela', coverId: 'x', toppingIds: [] }, catalog)).toThrow();
    expect(() => unitPrice({ kind: 'custom', fillingId: 'canela', coverId: 'nutella', toppingIds: ['x'] }, catalog)).toThrow();
  });
  it('suma el carrito', () => {
    const cart: Cart = [
      { key: 'a', qty: 2, spec: nutella },
      { key: 'b', qty: 1, spec: choco },
    ];
    expect(cartTotal(cart, catalog)).toBe(5800);
    expect(rollCount(cart)).toBe(3);
  });
  it('formatea soles cortos', () => {
    expect(formatSolesShort(3500)).toBe('S/ 35');
    expect(formatSolesShort(3550)).toBe('S/ 35.50');
    expect(formatSolesShort(5)).toBe('S/ 0.05');
  });
  it('monto que falta para el envío gratis: por debajo', () => {
    expect(amountUntilFreeShipping([], catalog, storeSettings)).toBe(3500);
    expect(amountUntilFreeShipping(lines(1), catalog, storeSettings)).toBe(1400);
  });
  it('monto que falta para el envío gratis: justo en el mínimo', () => {
    const atMin: Cart = [{ key: 'a', qty: 1, spec: choco }, { key: 'b', qty: 1, spec: { kind: 'flavor', flavorId: 'tres-leches' } }];
    expect(cartTotal(atMin, catalog)).toBe(3700);
    expect(amountUntilFreeShipping(atMin, catalog, { ...storeSettings, freeShippingMin: 3700 })).toBe(0);
    expect(amountUntilFreeShipping(atMin, catalog, { ...storeSettings, freeShippingMin: 3701 })).toBe(1);
  });
  it('monto que falta para el envío gratis: por encima', () => {
    expect(amountUntilFreeShipping(lines(2), catalog, storeSettings)).toBe(0);
    expect(amountUntilFreeShipping(lines(4), catalog, storeSettings)).toBe(0);
  });
});

describe('descripción', () => {
  const d = (ids: string[], cover = 'nutella', filling = 'canela') =>
    describeRoll({ kind: 'custom', fillingId: filling, coverId: cover, toppingIds: ids }, catalog);
  it('describe roles armados', () => {
    expect(d(['fresas', 'pecanas'])).toBe('Rol armado: Nutella con fresas y pecanas');
    expect(d([], 'frosting')).toBe('Rol armado: Frosting de queso crema');
    expect(d(['chispas-colores', 'fresas', 'pecanas'], 'manjar')).toBe('Rol armado: Manjar con fresas, pecanas y chispas de colores');
    expect(d(['pecanas'])).toBe('Rol armado: Nutella con pecanas');
  });
  it('nombra el relleno de pago, con y sin toppings', () => {
    expect(d([], 'frosting', 'nutella')).toBe('Rol armado: Frosting de queso crema, relleno de nutella');
    expect(d(['pecanas', 'fresas'], 'frosting', 'nutella')).toBe(
      'Rol armado: Frosting de queso crema, relleno de nutella, con fresas y pecanas',
    );
  });
  it('nombra bien los rellenos nuevos de la carta', () => {
    expect(d(['chispas-chocolate'], 'caramelo', 'arandano')).toBe(
      'Rol armado: Salsa de caramelo, relleno de mermelada de arándano, con chispas de chocolate',
    );
    expect(d([], 'tres-leches', 'manzana')).toBe('Rol armado: Tres leches, relleno de compota de manzana');
    expect(d([], 'pistacho', 'lucuma')).toBe('Rol armado: Pistacho, relleno de manjar de lúcuma');
  });
  it('nombra todo relleno que no sea el primero, aunque sea gratis', () => {
    const cat = { ...catalog, fillings: [...catalog.fillings, { ...catalog.fillings[0], id: 'vainilla', name: 'Vainilla' }] };
    const spec = (toppingIds: string[]): RollSpec => ({ kind: 'custom', fillingId: 'vainilla', coverId: 'frosting', toppingIds });
    expect(describeRoll(spec([]), cat)).toBe('Rol armado: Frosting de queso crema, relleno de vainilla');
    expect(describeRoll(spec(['fresas']), cat)).toBe('Rol armado: Frosting de queso crema, relleno de vainilla, con fresas');
    expect(unitPrice(spec([]), cat)).toBe(1600);
  });
  it('no nombra el relleno incluido', () => {
    expect(d([], 'frosting', 'canela')).toBe('Rol armado: Frosting de queso crema');
    expect(d(['pecanas', 'fresas'], 'frosting', 'canela')).toBe('Rol armado: Frosting de queso crema con fresas y pecanas');
  });
  it('describe un sabor', () => {
    expect(describeRoll(choco, catalog)).toBe('Lúcuma con chocolate');
  });
});
