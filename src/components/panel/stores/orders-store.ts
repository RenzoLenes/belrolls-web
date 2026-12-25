import { createStore } from 'zustand/vanilla';
import { nextDelivery } from '../../../domain/permissions';
import type { DeliveryStatus } from '../../../domain/types';
// Solo tipos: nada del servidor llega al navegador.
import type { OrderQuery, OrderSummary } from '../../../server/orders/repo';

export type OrderFilters = Omit<OrderQuery, 'logisticsToday' | 'includeVoided'>;

export interface OrdersApi {
  list(f: OrderFilters): Promise<OrderSummary[]>;
  setPayment(id: string, s: 'pending' | 'paid'): Promise<OrderSummary>;
  setDelivery(id: string, s: DeliveryStatus): Promise<OrderSummary>;
}

export interface OrdersState {
  orders: OrderSummary[];
  filters: OrderFilters;
  status: 'idle' | 'loading';
  /** Sube cada vez que llega una lista nueva (la vista lo usa para el fundido). */
  version: number;
  pending: Set<string>;
  markPaid: (id: string) => Promise<void>;
  advanceDelivery: (id: string) => Promise<void>;
  setDelivery: (id: string, s: DeliveryStatus) => Promise<void>;
  setFilters: (f: OrderFilters) => Promise<void>;
}

export function createOrdersStore(api: OrdersApi, initial: OrderSummary[], onError: (msg: string) => void) {
  let listSeq = 0;

  return createStore<OrdersState>((set, get) => {
    const setPending = (id: string, on: boolean) =>
      set((s) => {
        const pending = new Set(s.pending);
        if (on) pending.add(id);
        else pending.delete(id);
        return { pending };
      });
    const replace = (order: OrderSummary) =>
      set((s) => ({ orders: s.orders.map((o) => (o.id === order.id ? order : o)) }));

    // Cambio optimista: pinta ya, llama al servidor y, si rechaza, vuelve al pedido exacto de antes.
    async function optimistic(id: string, patch: Partial<OrderSummary>, call: () => Promise<OrderSummary>) {
      const prev = get().orders.find((o) => o.id === id);
      if (!prev || get().pending.has(id)) return; // doble toque: se ignora
      replace({ ...prev, ...patch });
      setPending(id, true);
      try {
        replace(await call());
      } catch (e) {
        replace(prev);
        onError(e instanceof Error ? e.message : 'No se pudo guardar el cambio');
      } finally {
        setPending(id, false);
      }
    }

    const deliveryPatch = (s: DeliveryStatus): Partial<OrderSummary> => ({
      delivery: s,
      deliveredAt: s === 'delivered' ? new Date() : null,
    });

    return {
      orders: initial,
      filters: {},
      status: 'idle',
      version: 0,
      pending: new Set<string>(),

      markPaid: (id) => optimistic(id, { payment: 'paid' }, () => api.setPayment(id, 'paid')),

      setDelivery: (id, s) => optimistic(id, deliveryPatch(s), () => api.setDelivery(id, s)),

      advanceDelivery: async (id) => {
        const order = get().orders.find((o) => o.id === id);
        const next = order ? nextDelivery(order.delivery) : null;
        if (!next) return;
        await get().setDelivery(id, next);
      },

      // La última petición gana: una respuesta vieja no pisa a la nueva.
      setFilters: async (f) => {
        const req = ++listSeq;
        set({ filters: f, status: 'loading' });
        try {
          const orders = await api.list(f);
          if (req !== listSeq) return;
          set((s) => ({ orders, status: 'idle', version: s.version + 1 }));
        } catch (e) {
          if (req !== listSeq) return;
          set({ status: 'idle' });
          onError(e instanceof Error ? e.message : 'No se pudo cargar la lista');
        }
      },
    };
  });
}
