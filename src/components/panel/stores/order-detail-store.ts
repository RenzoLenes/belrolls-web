import { createStore } from 'zustand/vanilla';
import type { DeliveryStatus, PaymentStatus } from '../../../domain/types';
// Solo tipos: nada del servidor llega al navegador.
import type { OrderDetail, OrderSummary } from '../../../server/orders/repo';

export interface OrderDetailApi {
  get(number: number): Promise<OrderDetail>;
  setPayment(id: string, s: PaymentStatus): Promise<OrderSummary>;
  setDelivery(id: string, s: DeliveryStatus): Promise<OrderSummary>;
  void(id: string, reason: string): Promise<OrderSummary>;
}

export interface OrderDetailState {
  order: OrderDetail;
  busy: boolean;
  markPaid: () => Promise<void>;
  setDelivery: (s: DeliveryStatus) => Promise<void>;
  voidOrder: (reason: string) => Promise<void>;
  /** Tras editar en el POS: se pide el pedido otra vez al servidor. false si no se pudo. */
  refresh: () => Promise<boolean>;
}

// Estado del detalle de un pedido. Igual que la lista: cambia al instante, el servidor
// confirma y, si rechaza, vuelve al pedido exacto de antes con un aviso.
export function createOrderDetailStore(api: OrderDetailApi, initial: OrderDetail, onError: (msg: string) => void) {
  return createStore<OrderDetailState>((set, get) => {
    // El historial lo arma el servidor: después de cada cambio se vuelve a pedir el detalle.
    // Si esa segunda lectura falla, queda lo que devolvió la acción (el cambio ya se guardó).
    async function reload(): Promise<boolean> {
      try {
        set({ order: await api.get(get().order.number) });
        return true;
      } catch {
        // Sin historial nuevo hasta la próxima visita; el estado ya es el del servidor.
        return false;
      }
    }

    async function optimistic(patch: Partial<OrderDetail>, call: (id: string) => Promise<OrderSummary>) {
      if (get().busy) return; // doble toque: se ignora
      const prev = get().order;
      set({ order: { ...prev, ...patch }, busy: true });
      try {
        const confirmed = await call(prev.id);
        set((s) => ({ order: { ...s.order, ...confirmed } }));
        await reload();
      } catch (e) {
        set({ order: prev });
        onError(e instanceof Error ? e.message : 'No se pudo guardar el cambio');
      } finally {
        set({ busy: false });
      }
    }

    return {
      order: initial,
      busy: false,
      markPaid: () => optimistic({ payment: 'paid' }, (id) => api.setPayment(id, 'paid')),
      setDelivery: (s) =>
        optimistic({ delivery: s, deliveredAt: s === 'delivered' ? new Date() : null }, (id) => api.setDelivery(id, s)),
      voidOrder: (reason) =>
        optimistic({ voidedAt: new Date(), voidReason: reason }, (id) => api.void(id, reason)),
      refresh: reload,
    };
  });
}
