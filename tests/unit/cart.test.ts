import { describe, expect, it } from 'vitest';
import { catalog, type Catalog } from '../../src/data/catalog';
import { addRoll, lineKey, restoreCart, serializeCart, setQty, type RollSpec } from '../../src/lib/cart';

const custom = (toppingIds: string[]): RollSpec => ({ kind: 'custom', coverId: 'nutella', toppingIds });
const choco: RollSpec = { kind: 'flavor', flavorId: 'chocolucuma' };

describe('carrito', () => {
  it('junta toppings iguales en distinto orden', () => {
    let cart = addRoll([], custom(['fresas', 'pecanas']));
    cart = addRoll(cart, custom(['pecanas', 'fresas']));
    expect(cart).toHaveLength(1);
    expect(cart[0].qty).toBe(2);
    expect(lineKey(custom(['fresas', 'pecanas']))).toBe(lineKey(custom(['pecanas', 'fresas'])));
  });
  it('separa especificaciones distintas', () => {
    const cart = addRoll(addRoll([], custom(['fresas'])), choco);
    expect(cart).toHaveLength(2);
  });
  it('setQty 0 elimina y 99 queda en 24', () => {
    const cart = addRoll([], choco);
    const key = cart[0].key;
    expect(setQty(cart, key, 0)).toEqual([]);
    expect(setQty(cart, key, 99)[0].qty).toBe(24);
    expect(setQty(cart, key, 5)[0].qty).toBe(5);
  });
  it('addRoll no pasa de 24', () => {
    let cart = setQty(addRoll([], choco), lineKey(choco), 24);
    cart = addRoll(cart, choco);
    expect(cart[0].qty).toBe(24);
  });
  it('no modifica el arreglo recibido', () => {
    const cart = addRoll([], choco);
    const copy = JSON.parse(JSON.stringify(cart));
    addRoll(cart, choco);
    setQty(cart, cart[0].key, 7);
    setQty(cart, cart[0].key, 0);
    expect(cart).toEqual(copy);
  });
});

describe('recuperación', () => {
  it('ida y vuelta conserva el pedido', () => {
    let cart = addRoll([], custom(['fresas', 'pecanas']));
    cart = addRoll(addRoll(cart, choco), choco);
    const back = restoreCart(serializeCart(cart), catalog);
    expect(back.cart).toEqual(cart);
    expect(back.removed).toEqual([]);
  });
  it.each([null, '{mal', '{"a":1}', '[1,"x",null]', '[{"qty":1}]'])('entrada inválida %s da carrito vacío', (raw) => {
    expect(restoreCart(raw, catalog)).toEqual({ cart: [], removed: [] });
  });
  it('retira sabores no disponibles y avisa el nombre', () => {
    const cat: Catalog = {
      ...catalog,
      flavors: catalog.flavors.map((f) => (f.id === 'chocolucuma' ? { ...f, available: false } : f)),
    };
    const raw = serializeCart(addRoll(addRoll([], choco), custom(['fresas'])));
    const { cart, removed } = restoreCart(raw, cat);
    expect(cart).toHaveLength(1);
    expect(removed).toEqual(['Chocolúcuma']);
  });
  it('retira coberturas y toppings no disponibles', () => {
    const cat: Catalog = {
      ...catalog,
      toppings: catalog.toppings.map((t) => (t.id === 'fresas' ? { ...t, available: false } : t)),
    };
    const { cart, removed } = restoreCart(serializeCart(addRoll([], custom(['fresas']))), cat);
    expect(cart).toEqual([]);
    expect(removed).toEqual(['Fresas']);
  });
  it('id desconocido sale como un producto', () => {
    const raw = JSON.stringify([{ key: 'k', qty: 1, spec: { kind: 'flavor', flavorId: 'nada' } }]);
    expect(restoreCart(raw, catalog)).toEqual({ cart: [], removed: ['un producto'] });
  });
  it('ajusta cantidades a 1..24 y recalcula la clave', () => {
    const raw = JSON.stringify([{ key: 'zzz', qty: 99, spec: choco }]);
    const { cart } = restoreCart(raw, catalog);
    expect(cart[0].qty).toBe(24);
    expect(cart[0].key).toBe(lineKey(choco));
    const low = restoreCart(JSON.stringify([{ key: 'k', qty: -3, spec: choco }]), catalog);
    expect(low.cart[0].qty).toBe(1);
  });
});
