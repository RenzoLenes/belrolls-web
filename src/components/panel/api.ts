import { actions } from 'astro:actions';
// Solo tipos del servidor: nada de él entra al bundle del navegador.
import type { CreateOrderInput, EditOrderInput, FoundCustomer } from '../../server/orders/service';
import { downloadExport } from './admin/export-download';
import type { CatalogApi } from './stores/catalog-store';
import type { OrderDetailApi } from './stores/order-detail-store';
import type { OrdersApi } from './stores/orders-store';
import type { ReportsApi } from './stores/reports-store';
import type { UsersApi } from './stores/users-store';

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

// El detalle de un pedido: lo mismo que la lista, más leerlo de nuevo y anularlo.
export const detailApi: OrderDetailApi = {
  get: async (number) => unwrap(await actions.orders.get({ number })),
  setPayment: ordersApi.setPayment,
  setDelivery: ordersApi.setDelivery,
  void: async (id, reason) => unwrap(await actions.orders.void({ orderId: id, reason })),
};

// Lo que el POS necesita del servidor. Se inyecta en PosScreen para poder probarlo sin Astro.
export interface PosApi {
  create: (input: CreateOrderInput) => Promise<{ id: string; number: number }>;
  edit: (orderId: string, input: EditOrderInput) => Promise<{ number: number }>;
  findByPhone: (phone: string) => Promise<FoundCustomer | null>;
}

export const posApi: PosApi = {
  create: async (input) => unwrap(await actions.orders.create(input)),
  edit: async (orderId, input) => unwrap(await actions.orders.edit({ orderId, input })),
  findByPhone: async (phone) => unwrap(await actions.customers.findByPhone({ phone })) ?? null,
};

// Acciones que no devuelven datos (ocultar, restablecer contraseña): solo importa el error.
function check(r: { error?: { message: string } }): void {
  if (r.error) throw new Error(r.error.message ?? 'Ocurrió un error, intenta de nuevo');
}

export const reportsApi: ReportsApi = {
  get: async (range) => unwrap(await actions.reports.get(range)),
  exportXlsx: (range) => downloadExport(range),
};

export const catalogApi: CatalogApi = {
  saveProduct: async (input) => unwrap(await actions.catalog.saveProduct(input)),
  setProductVisible: async (id, visible) => check(await actions.catalog.setProductVisible({ id, visible })),
  saveOption: async (input) => unwrap(await actions.catalog.saveOption(input)),
  setOptionVisible: async (kind, id, visible) => check(await actions.catalog.setOptionVisible({ kind, id, visible })),
};

export const usersApi: UsersApi = {
  create: async (input) => unwrap(await actions.users.create(input)),
  setRole: async (userId, role) => unwrap(await actions.users.setRole({ userId, role })),
  setActive: async (userId, active) => unwrap(await actions.users.setActive({ userId, active })),
  resetPassword: async (userId, password) => check(await actions.users.resetPassword({ userId, password })),
};
