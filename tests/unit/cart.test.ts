import { describe, expect, it } from 'vitest';
import { catalog, type Catalog } from '../../src/data/catalog';
import { addRoll, lineKey, restoreCart, serializeCart, setQty, type RollSpec } from '../../src/lib/cart';

const custom = (toppingIds: string[], fillingId = 'canela'): RollSpec => ({ kind: 'custom', fillingId, coverId: 'nutella', toppingIds });
const choco: RollSpec = { kind: 'flavor', flavorId: 'chocolucuma' };

describe('carrito', () => {
  it('junta toppings iguales en distinto orden', () => {
    let cart = addRoll([], custom(['fresas', 'pecanas']));
    cart = addRoll(cart, custom(['pecanas', 'fresas']));
    expect(cart).toHaveLength(1);
    expect(cart[0].qty).toBe(2);
    expect(lineKey(custom(['fresas', 'pecanas']))).toBe(lineKey(custom(['pecanas', 'fresas'])));
  });
  it('la clave incluye el relleno y separa rellenos distintos', () => {
    expect(lineKey(custom(['fresas']))).toBe('custom:canela:nutella:fresas');
    expect(lineKey(custom(['fresas'], 'manjar'))).toBe('custom:manjar:nutella:fresas');
    const cart = addRoll(addRoll([], custom(['fresas'])), custom(['fresas'], 'manjar'));
    expect(cart).toHaveLength(2);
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
    expect(removed).toEqual(['Lúcuma con chocolate']);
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
  it('un rol guardado sin relleno toma el primero del catálogo', () => {
    const old = [{ key: 'k', qty: 2, spec: { kind: 'custom', coverId: 'nutella', toppingIds: ['fresas'] } }];
    const { cart, removed } = restoreCart(JSON.stringify(old), catalog);
    expect(removed).toEqual([]);
    expect(cart[0].spec).toEqual(custom(['fresas'], catalog.fillings[0].id));
    expect(cart[0].key).toBe('custom:canela:nutella:fresas');
    expect(cart[0].qty).toBe(2);
  });
  it('retira rellenos no disponibles o ausentes y avisa el nombre', () => {
    const cat: Catalog = {
      ...catalog,
      fillings: catalog.fillings.map((f) => (f.id === 'manjar' ? { ...f, available: false } : f)),
    };
    const raw = serializeCart(addRoll(addRoll([], custom(['fresas'], 'manjar')), custom([], 'nutella')));
    const off = restoreCart(raw, cat);
    expect(off.cart).toHaveLength(1);
    expect(off.removed).toEqual(['Manjar']);
    const gone = restoreCart(serializeCart(addRoll([], custom([], 'xyz'))), catalog);
    expect(gone).toEqual({ cart: [], removed: ['un producto'] });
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

describe('recuperación endurecida', () => {
  const line = (toppingIds: string[]) => ({ key: 'k', qty: 1, spec: { kind: 'custom', fillingId: 'canela', coverId: 'nutella', toppingIds } });
  it('quita toppings repetidos y junta la línea con su gemela', () => {
    const raw = JSON.stringify([line(['fresas', 'fresas', 'pecanas']), line(['pecanas', 'fresas'])]);
    const { cart } = restoreCart(raw, catalog);
    expect(cart).toHaveLength(1);
    expect(cart[0].spec).toEqual(custom(['fresas', 'pecanas']));
    expect(cart[0].key).toBe(lineKey(custom(['fresas', 'pecanas'])));
    expect(cart[0].qty).toBe(2);
  });
  it('descarta roles armados con más de 3 toppings distintos', () => {
    const raw = JSON.stringify([line(['fresas', 'arandanos', 'pecanas', 'durazno']), line(['durazno'])]);
    const { cart, removed } = restoreCart(raw, catalog);
    expect(cart).toHaveLength(1);
    expect(cart[0].spec).toEqual(custom(['durazno']));
    expect(removed).toEqual([]);
  });
  it('cuatro repetidos de un mismo topping cuentan como uno', () => {
    const { cart } = restoreCart(JSON.stringify([line(['durazno', 'durazno', 'durazno', 'durazno'])]), catalog);
    expect(cart).toHaveLength(1);
    expect(cart[0].spec).toEqual(custom(['durazno']));
  });
  // Pedidos guardados antes de la carta real: la cobertura Maracumango y el topping Oreo ya no existen.
  it('retira sin romperse los roles con opciones que ya no se venden', () => {
    const old = [
      { key: 'a', qty: 1, spec: { kind: 'custom', fillingId: 'canela', coverId: 'maracumango', toppingIds: [] } },
      { key: 'b', qty: 2, spec: { kind: 'custom', fillingId: 'manjar', coverId: 'nutella', toppingIds: ['fresas', 'oreo'] } },
      { key: 'c', qty: 1, spec: { kind: 'custom', fillingId: 'canela', coverId: 'caramelo', toppingIds: ['fresas'] } },
    ];
    const { cart, removed } = restoreCart(JSON.stringify(old), catalog);
    expect(cart).toHaveLength(1);
    expect(cart[0].spec).toEqual({ kind: 'custom', fillingId: 'canela', coverId: 'caramelo', toppingIds: ['fresas'] });
    expect(removed).toEqual(['un producto']);
  });
});
