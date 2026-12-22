import { afterEach, describe, expect, it, vi } from 'vitest';
import { catalog, type Catalog } from '../../src/data/catalog';
import { storeSettings } from '../../src/data/store-settings';
import { lineKey, serializeCart, addRoll, type RollSpec } from '../../src/lib/cart';
import { CART_STORAGE_KEY, createCartStore } from '../../src/lib/cart-store';

const roll: RollSpec = { kind: 'custom', fillingId: 'canela', coverId: 'nutella', toppingIds: ['fresas', 'pecanas'] };
const choco: RollSpec = { kind: 'flavor', flavorId: 'chocolucuma' };

// Almacenamiento en memoria que imita a localStorage.
function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const throwingStorage = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

describe('cartStore', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('con un localStorage que lanza error, add funciona y get devuelve la línea', () => {
    const store = createCartStore({ storage: () => throwingStorage, catalog: () => catalog });
    store.add(roll);
    expect(store.get()).toEqual([{ key: lineKey(roll), qty: 1, spec: roll }]);
    expect(store.removedOnLoad).toEqual([]);
  });

  it('si leer localStorage mismo lanza error, sigue en memoria', () => {
    const store = createCartStore({
      storage: () => {
        throw new Error('SecurityError');
      },
      catalog: () => catalog,
    });
    store.add(choco);
    store.add(choco);
    expect(store.get()).toEqual([{ key: lineKey(choco), qty: 2, spec: choco }]);
  });

  it('guarda cada cambio con la clave belrolls-cart', () => {
    const storage = memoryStorage();
    const store = createCartStore({ storage: () => storage, catalog: () => catalog });
    store.add(roll);
    expect(CART_STORAGE_KEY).toBe('belrolls-cart');
    expect(storage.data.get('belrolls-cart')).toBe(serializeCart(store.get()));
    store.setQty(lineKey(roll), 0);
    expect(storage.data.get('belrolls-cart')).toBe('[]');
  });

  it('recupera lo guardado y anota en removedOnLoad lo que ya no está disponible', () => {
    const cat: Catalog = {
      ...catalog,
      flavors: catalog.flavors.map((f) => (f.id === 'chocolucuma' ? { ...f, available: false } : f)),
    };
    const storage = memoryStorage({ 'belrolls-cart': serializeCart(addRoll(addRoll([], roll), choco)) });
    const store = createCartStore({ storage: () => storage, catalog: () => cat });
    expect(store.get()).toEqual([{ key: lineKey(roll), qty: 1, spec: roll }]);
    expect(store.removedOnLoad).toEqual(['Lúcuma con chocolate']);
  });

  it('un pedido guardado con la cobertura Maracumango (ya no se vende) se limpia al cargar', () => {
    const old = JSON.stringify([
      { key: 'x', qty: 1, spec: { kind: 'custom', fillingId: 'canela', coverId: 'maracumango', toppingIds: ['oreo'] } },
      { key: lineKey(roll), qty: 1, spec: roll },
    ]);
    const storage = memoryStorage({ 'belrolls-cart': old });
    const store = createCartStore({ storage: () => storage, catalog: () => catalog });
    expect(store.get()).toEqual([{ key: lineKey(roll), qty: 1, spec: roll }]);
    expect(store.removedOnLoad).toEqual(['un producto']);
    expect(storage.data.get('belrolls-cart')).toBe(serializeCart(store.get()));
  });

  it('no guarda la especificación por referencia', () => {
    const store = createCartStore({ storage: () => memoryStorage(), catalog: () => catalog });
    const spec = { kind: 'custom' as const, fillingId: 'canela', coverId: 'nutella', toppingIds: ['fresas'] };
    store.add(spec);
    spec.toppingIds.push('durazno');
    expect(store.get()[0].spec).toEqual({ kind: 'custom', fillingId: 'canela', coverId: 'nutella', toppingIds: ['fresas'] });
  });

  it('avisa a los suscriptores en cada cambio hasta que se dan de baja', () => {
    const store = createCartStore({ storage: () => memoryStorage(), catalog: () => catalog });
    const seen: number[] = [];
    const off = store.subscribe((cart) => seen.push(cart.length));
    store.add(roll);
    store.add(choco);
    off();
    store.add(choco);
    expect(seen).toEqual([1, 2]);
  });

  it('el cartStore de la página lee el catálogo de #store-data y tolera localStorage roto', async () => {
    vi.stubGlobal('localStorage', throwingStorage);
    vi.stubGlobal('document', {
      getElementById: (id: string) =>
        id === 'store-data' ? { textContent: JSON.stringify({ catalog, settings: storeSettings }) } : null,
    });
    const { cartStore } = await import('../../src/lib/cart-store');
    cartStore.add(roll);
    expect(cartStore.get()).toEqual([{ key: lineKey(roll), qty: 1, spec: roll }]);
    expect(cartStore.removedOnLoad).toEqual([]);
  });
});
