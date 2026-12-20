import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/data/catalog';
import { storeSettings } from '../../src/data/store-settings';
import type { Cart, RollSpec } from '../../src/lib/cart';
import { describeRoll, formatSoles, rollCount, rollsUntilFreeShipping, unitPrice, cartTotal } from '../../src/lib/pricing';

const nutella: RollSpec = { kind: 'custom', coverId: 'nutella', toppingIds: ['fresas', 'pecanas'] };
const choco: RollSpec = { kind: 'flavor', flavorId: 'chocolucuma' };
const lines = (n: number): Cart => (n === 0 ? [] : [{ key: 'a', qty: n, spec: choco }]);

describe('precios', () => {
  it('formatea soles', () => {
    expect(formatSoles(1800)).toBe('S/ 18.00');
    expect(formatSoles(5)).toBe('S/ 0.05');
  });
  it('precio de un rol armado y de un sabor', () => {
    expect(unitPrice(nutella, catalog)).toBe(2100);
    expect(unitPrice(choco, catalog)).toBe(1500);
  });
  it('lanza error con ids desconocidos', () => {
    expect(() => unitPrice({ kind: 'flavor', flavorId: 'x' }, catalog)).toThrow();
    expect(() => unitPrice({ kind: 'custom', coverId: 'x', toppingIds: [] }, catalog)).toThrow();
    expect(() => unitPrice({ kind: 'custom', coverId: 'nutella', toppingIds: ['x'] }, catalog)).toThrow();
  });
  it('suma el carrito', () => {
    const cart: Cart = [
      { key: 'a', qty: 2, spec: nutella },
      { key: 'b', qty: 1, spec: choco },
    ];
    expect(cartTotal(cart, catalog)).toBe(5700);
    expect(rollCount(cart)).toBe(3);
  });
  it('roles que faltan para el envío gratis', () => {
    expect([1, 2, 3, 4].map((n) => rollsUntilFreeShipping(lines(n), storeSettings))).toEqual([2, 1, 0, 0]);
  });
});

describe('descripción', () => {
  const d = (ids: string[], cover = 'nutella') => describeRoll({ kind: 'custom', coverId: cover, toppingIds: ids }, catalog);
  it('describe roles armados', () => {
    expect(d(['fresas', 'pecanas'])).toBe('Rol armado: Nutella con fresas y pecanas');
    expect(d([], 'frosting')).toBe('Rol armado: Frosting');
    expect(d(['oreo', 'fresas', 'pecanas'], 'manjar')).toBe('Rol armado: Manjar con fresas, pecanas y oreo');
    expect(d(['pecanas'])).toBe('Rol armado: Nutella con pecanas');
  });
  it('describe un sabor', () => {
    expect(describeRoll(choco, catalog)).toBe('Chocolúcuma');
  });
});
