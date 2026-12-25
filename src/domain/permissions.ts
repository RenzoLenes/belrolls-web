import { limaDay } from './time';
import type { Action, Actor, DeliveryStatus, OrderState } from './types';

// Un pedido está cerrado cuando está pagado, entregado y no anulado.
export function isClosed(o: OrderState): boolean {
  return o.payment === 'paid' && o.delivery === 'delivered' && o.voidedAt === null;
}

export function nextDelivery(s: DeliveryStatus): DeliveryStatus | null {
  if (s === 'pending') return 'on_the_way';
  if (s === 'on_the_way') return 'delivered';
  return null;
}

// Tabla de permisos del spec §3. Las reglas por estado (p. ej. rechazar cambios
// a un pedido anulado) las aplica el servicio con CONFLICT, no esta función.
export function can(actor: Actor, action: Action, order?: OrderState, now: Date = new Date()): boolean {
  const { role } = actor;
  switch (action) {
    case 'order.create':
    case 'order.pay':
    case 'order.void':
      return role === 'admin' || role === 'sales';
    case 'order.view':
      if (role === 'logistics') return order ? order.voidedAt === null : true;
      return true;
    case 'order.edit':
      if (role === 'admin') return true;
      if (role === 'sales') return order ? order.delivery !== 'delivered' : true;
      return false;
    case 'order.deliver':
      return true;
    case 'order.revertDelivered':
      if (role === 'admin') return true;
      if (!order || order.delivery !== 'delivered' || !order.deliveredAt) return false;
      return limaDay(order.deliveredAt) === limaDay(now);
    case 'reports.view':
    case 'catalog.manage':
    case 'users.manage':
      return role === 'admin';
  }
}
