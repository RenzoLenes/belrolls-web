import type { Catalog } from '../data/catalog';
import { readStoreData } from '../scripts/store-data';
import { addRoll, restoreCart, serializeCart, setQty, type Cart, type RollSpec } from './cart';

// Pedido compartido por toda la página. Se guarda en localStorage; si el navegador
// lo bloquea o falla, sigue funcionando en memoria sin avisar.
export interface CartStore {
  get(): Cart;
  add(spec: RollSpec): void;
  setQty(key: string, qty: number): void;
  removedOnLoad: string[];
  subscribe(fn: (cart: Cart) => void): () => void;
}

export const CART_STORAGE_KEY = 'belrolls-cart';

type CartStorage = Pick<Storage, 'getItem' | 'setItem'>;

interface Options {
  storage: () => CartStorage | null | undefined;
  catalog: () => Catalog;
}

// Copia profunda: el pedido no comparte arreglos con quien llama.
const copySpec = (spec: RollSpec): RollSpec =>
  spec.kind === 'flavor' ? { ...spec } : { ...spec, toppingIds: [...spec.toppingIds] };

export function createCartStore({ storage, catalog }: Options): CartStore {
  let state: { cart: Cart; removed: string[] } | null = null;
  const listeners = new Set<(cart: Cart) => void>();

  // Se inicia al primer uso, cuando la página ya tiene sus datos.
  const load = () => {
    if (state) return state;
    let raw: string | null = null;
    try {
      raw = storage()?.getItem(CART_STORAGE_KEY) ?? null;
    } catch {
      raw = null;
    }
    const restored = restoreCart(raw, catalog());
    state = { cart: restored.cart, removed: restored.removed };
    // Lo retirado se avisa una vez: se guarda el pedido ya limpio.
    if (restored.removed.length > 0) save(state.cart);
    return state;
  };

  const save = (cart: Cart) => {
    try {
      storage()?.setItem(CART_STORAGE_KEY, serializeCart(cart));
    } catch {
      // Sin almacenamiento: el pedido vive en memoria.
    }
  };

  const commit = (cart: Cart) => {
    load().cart = cart;
    save(cart);
    for (const fn of listeners) fn(cart);
  };

  return {
    get: () => load().cart,
    add: (spec) => commit(addRoll(load().cart, copySpec(spec))),
    setQty: (key, qty) => commit(setQty(load().cart, key, qty)),
    get removedOnLoad() {
      return load().removed;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

export const cartStore: CartStore = createCartStore({
  storage: () => globalThis.localStorage,
  catalog: () => readStoreData().catalog,
});
