import { createStore } from 'zustand/vanilla';
import type { OptionKind, PanelCatalog, PanelOption, PanelProduct, ProductKind } from '../../../domain/types';

export interface ProductInput {
  id?: string;
  name: string;
  kind: ProductKind;
  price: number;
  boxSize: number | null;
}
export interface OptionInput {
  kind: OptionKind;
  id?: string;
  name: string;
  price: number;
}

export interface CatalogApi {
  saveProduct(input: ProductInput): Promise<PanelProduct>;
  setProductVisible(id: string, visible: boolean): Promise<void>;
  saveOption(input: OptionInput): Promise<PanelOption>;
  setOptionVisible(kind: OptionKind, id: string, visible: boolean): Promise<void>;
}

export interface CatalogState {
  products: PanelProduct[];
  options: PanelOption[];
  /** Claves en curso: `p:{id}` para productos y `o:{kind}:{id}` para opciones. */
  pending: Set<string>;
  setProductVisible: (id: string, visible: boolean) => Promise<void>;
  setOptionVisible: (kind: OptionKind, id: string, visible: boolean) => Promise<void>;
  /** true si quedó guardado. Editar es optimista; crear espera al servidor (necesita su código). */
  saveProduct: (input: ProductInput) => Promise<boolean>;
  saveOption: (input: OptionInput) => Promise<boolean>;
}

export const productKey = (id: string) => `p:${id}`;
export const optionKey = (kind: OptionKind, id: string) => `o:${kind}:${id}`;
const BUSY = 'Espera a que termine el cambio anterior';

// Productos y opciones del catálogo. Mismo patrón que los pedidos: la pantalla cambia
// primero y, si el servidor rechaza, vuelve al elemento exacto de antes con un aviso.
export function createCatalogStore(api: CatalogApi, initial: PanelCatalog, onError: (msg: string) => void) {
  return createStore<CatalogState>((set, get) => {
    const setPending = (key: string, on: boolean) =>
      set((s) => {
        const pending = new Set(s.pending);
        if (on) pending.add(key);
        else pending.delete(key);
        return { pending };
      });
    const putProduct = (p: PanelProduct) =>
      set((s) => ({ products: s.products.map((x) => (x.id === p.id ? p : x)) }));
    const putOption = (o: PanelOption) =>
      set((s) => ({ options: s.options.map((x) => (x.kind === o.kind && x.id === o.id ? o : x)) }));
    const message = (e: unknown) => (e instanceof Error ? e.message : 'No se pudo guardar el cambio');

    async function optimistic<T>(
      key: string,
      prev: T,
      next: T,
      put: (v: T) => void,
      call: () => Promise<T | void>,
    ): Promise<boolean> {
      put(next);
      setPending(key, true);
      try {
        const saved = await call();
        if (saved) put(saved);
        return true;
      } catch (e) {
        put(prev);
        onError(message(e));
        return false;
      } finally {
        setPending(key, false);
      }
    }

    return {
      products: initial.products,
      options: initial.options,
      pending: new Set<string>(),

      setProductVisible: async (id, visible) => {
        const prev = get().products.find((p) => p.id === id);
        if (!prev || get().pending.has(productKey(id))) return;
        await optimistic(productKey(id), prev, { ...prev, visible }, putProduct, () => api.setProductVisible(id, visible));
      },

      setOptionVisible: async (kind, id, visible) => {
        const prev = get().options.find((o) => o.kind === kind && o.id === id);
        if (!prev || get().pending.has(optionKey(kind, id))) return;
        await optimistic(optionKey(kind, id), prev, { ...prev, visible }, putOption, () =>
          api.setOptionVisible(kind, id, visible),
        );
      },

      saveProduct: async (input) => {
        if (input.id) {
          const prev = get().products.find((p) => p.id === input.id);
          if (!prev) return false;
          if (get().pending.has(productKey(prev.id))) {
            onError(BUSY);
            return false;
          }
          const next = { ...prev, name: input.name, kind: input.kind, price: input.price, boxSize: input.boxSize };
          return optimistic(productKey(prev.id), prev, next, putProduct, () => api.saveProduct(input));
        }
        try {
          const created = await api.saveProduct(input);
          set((s) => ({ products: [...s.products, created] }));
          return true;
        } catch (e) {
          onError(message(e));
          return false;
        }
      },

      saveOption: async (input) => {
        if (input.id) {
          const prev = get().options.find((o) => o.kind === input.kind && o.id === input.id);
          if (!prev) return false;
          if (get().pending.has(optionKey(prev.kind, prev.id))) {
            onError(BUSY);
            return false;
          }
          const next = { ...prev, name: input.name, price: input.price };
          return optimistic(optionKey(prev.kind, prev.id), prev, next, putOption, () => api.saveOption(input));
        }
        try {
          const created = await api.saveOption(input);
          set((s) => ({ options: [...s.options, created] }));
          return true;
        } catch (e) {
          onError(message(e));
          return false;
        }
      },
    };
  });
}
