import { describe, expect, it } from 'vitest';
import { lineListUnitPrice, orderTotal, validateLine } from '../../../src/domain/pricing';
import type { PanelCatalog } from '../../../src/domain/types';

// Catálogo de prueba propio: no depende de src/data/catalog.ts.
const p = (id: string, kind: 'flavor' | 'custom_roll' | 'box', price: number, boxSize: number | null = null, visible = true) =>
  ({ id, name: id, kind, price, boxSize, image: null, visible, sort: 0 }) as const;
const o = (kind: 'filling' | 'cover' | 'topping', id: string, price: number, visible = true) =>
  ({ kind, id, name: id, price, visible, sort: 0 }) as const;

const cat: PanelCatalog = {
  maxToppings: 1,
  products: [
    p('clasico', 'flavor', 1600),
    p('oculto', 'flavor', 1600, null, false),
    p('rol-armado', 'custom_roll', 1600),
    p('caja-24', 'box', 6500, 24),
  ],
  options: [
    o('filling', 'canela', 0),
    o('filling', 'nutella', 250),
    o('cover', 'manjar', 0),
    o('cover', 'nutella', 250),
    o('topping', 'fresas', 0),
    o('topping', 'pecanas', 0),
    o('topping', 'oculto', 0, false),
  ],
};

describe('lineListUnitPrice', () => {
  it('suma base + relleno + cobertura + toppings', () => {
    expect(
      lineListUnitPrice({ kind: 'custom_roll', productId: 'rol-armado', qty: 1, fillingId: 'nutella', coverId: 'nutella', toppingIds: ['fresas'] }, cat),
    ).toBe(2100);
  });
  it('sabor y caja usan el precio del producto', () => {
    expect(lineListUnitPrice({ kind: 'flavor', productId: 'clasico', qty: 1 }, cat)).toBe(1600);
    expect(lineListUnitPrice({ kind: 'box', productId: 'caja-24', qty: 1, flavors: [] }, cat)).toBe(6500);
  });
});

describe('validateLine', () => {
  const roll = { kind: 'custom_roll' as const, productId: 'rol-armado', qty: 1, fillingId: 'canela', coverId: 'manjar', toppingIds: [] as string[] };
  it('acepta líneas válidas', () => {
    expect(validateLine({ kind: 'flavor', productId: 'clasico', qty: 2 }, cat)).toBeNull();
    expect(validateLine({ ...roll, toppingIds: ['fresas'] }, cat)).toBeNull();
    expect(validateLine({ kind: 'box', productId: 'caja-24', qty: 1, flavors: [{ productId: 'clasico', qty: 24 }] }, cat)).toBeNull();
  });
  it('rechaza con mensajes en español', () => {
    expect(validateLine({ ...roll, toppingIds: ['fresas', 'pecanas'] }, cat)).toBe('Máximo 1 topping');
    expect(validateLine({ kind: 'box', productId: 'caja-24', qty: 1, flavors: [{ productId: 'clasico', qty: 16 }] }, cat)).toBe('La caja lleva 24 roles y elegiste 16');
    expect(validateLine({ kind: 'flavor', productId: 'clasico', qty: 0 }, cat)).toBe('La cantidad debe ser al menos 1');
    expect(validateLine({ kind: 'flavor', productId: 'clasico', qty: 1, unitPrice: -1 }, cat)).toBe('El precio no puede ser negativo');
    expect(validateLine({ kind: 'flavor', productId: 'no-existe', qty: 1 }, cat)).toBe('Producto desconocido');
  });
  it('productos y opciones ocultos son desconocidos', () => {
    expect(validateLine({ kind: 'flavor', productId: 'oculto', qty: 1 }, cat)).toBe('Producto desconocido');
    expect(validateLine({ ...roll, toppingIds: ['oculto'] }, cat)).toBe('Opción desconocida');
    expect(validateLine({ ...roll, fillingId: 'no-existe' }, cat)).toBe('Opción desconocida');
  });
  it('un precio manual de 0 es válido', () => {
    expect(validateLine({ kind: 'flavor', productId: 'clasico', qty: 1, unitPrice: 0 }, cat)).toBeNull();
  });
});

describe('orderTotal', () => {
  it('suma cantidad por precio', () => {
    expect(orderTotal([{ qty: 2, unitPrice: 1600 }, { qty: 1, unitPrice: 1850 }])).toBe(5050);
    expect(orderTotal([])).toBe(0);
  });
});
