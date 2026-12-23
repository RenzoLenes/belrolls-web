import { actions } from 'astro:actions';
import type { OrdersApi } from './stores/orders-store';

// Un `error` de la acción se vuelve excepción, que el store convierte en aviso.
// setPayment y setDelivery ya devuelven el OrderSummary actualizado, así que no hace falta volver a pedir la lista.
function unwrap<T>(r: { data?: T; error?: { message: string } }): T {
  if (r.error || r.data === undefined) throw new Error(r.error?.message ?? 'Ocurrió un error, intenta de nuevo');
  return r.data;
}

export const ordersApi: OrdersApi = {
  list: async (f) => unwrap(await actions.orders.list(f)),
  setPayment: async (id, status) => unwrap(await actions.orders.setPayment({ orderId: id, status })),
  setDelivery: async (id, status) => unwrap(await actions.orders.setDelivery({ orderId: id, status })),
};
