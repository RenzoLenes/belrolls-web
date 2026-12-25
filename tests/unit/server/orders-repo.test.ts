import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '../../../src/domain/types';
import { catalog } from '../../../src/data/catalog';
import { seedCatalog } from '../../../src/server/catalog/seed';
import { findCustomerByPhone, upsertCustomer } from '../../../src/server/customers/repo';
import type { Db } from '../../../src/server/db/client';
import {
  findOrderById,
  findOrderByNumber,
  insertEvent,
  insertOrder,
  listOrders,
  replaceItems,
  updateOrder,
  type PricedItem,
} from '../../../src/server/orders/repo';
import { createTestDb, insertUser } from '../../helpers/test-db';

const flavor = (qty: number): PricedItem => ({
  productId: 'clasico', productName: 'Clásico', kind: 'flavor', qty,
  listUnitPrice: 1500, unitPrice: 1500, options: [], flavors: [],
});
const custom: PricedItem = {
  productId: 'rol-armado', productName: 'Rol armado', kind: 'custom_roll', qty: 1,
  listUnitPrice: 2000, unitPrice: 2000,
  options: [
    { kind: 'filling', optionId: 'manjar', name: 'Manjar', price: 200 },
    { kind: 'cover', optionId: 'nutella', name: 'Nutella', price: 300 },
    { kind: 'topping', optionId: 'fresas', name: 'Fresas', price: 100 },
  ],
  flavors: [],
};
const box: PricedItem = {
  productId: 'caja-24-mini', productName: 'Caja de 24 mini roles', kind: 'box', qty: 1,
  listUnitPrice: 6500, unitPrice: 6500, options: [],
  flavors: [
    { productId: 'clasico', name: 'Clásico', qty: 20 },
    { productId: 'nutella', name: 'Nutella', qty: 4 },
  ],
};

describe('repositorios de clientes y pedidos', () => {
  let db: Db;
  let close: () => Promise<void>;
  let ana: Actor;
  let beto: Actor;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    ana = await insertUser(db, 'sales', 'Ana');
    beto = await insertUser(db, 'sales', 'Beto');
    await seedCatalog(db, catalog);
  });
  afterAll(() => close());

  const customer = (phone: string, name: string, by = ana) =>
    upsertCustomer(db, { phone, name, dni: null, note: null, address: 'Av. Lima 1', createdBy: by.id }, { saveAddress: true });

  const order = async (
    c: { id: string }, by: Actor, over: Partial<Parameters<typeof insertOrder>[1]> = {},
    items: PricedItem[] = [flavor(1)],
  ) =>
    insertOrder(db, {
      deliveryDate: '2026-12-24', customerId: c.id, deliveryAddress: 'Av. Lima 1', comment: null,
      paymentMethod: 'yape', createdBy: by.id, total: 1500, ...over,
    }, items);

  it('upsertCustomer actualiza nombre y DNI; la dirección solo con saveAddress', async () => {
    const a = await customer('+51900000001', 'Rosa');
    const b = await upsertCustomer(db, { phone: '+51900000001', name: 'Rosa M.', dni: '12345678', note: 'x', address: 'Otra 2', createdBy: ana.id }, { saveAddress: false });
    expect(b.id).toBe(a.id);
    expect(b).toMatchObject({ name: 'Rosa M.', dni: '12345678', address: 'Av. Lima 1' });
    const c = await upsertCustomer(db, { phone: '+51900000001', name: 'Rosa M.', dni: '12345678', note: 'x', address: 'Otra 2', createdBy: ana.id }, { saveAddress: true });
    expect(c.address).toBe('Otra 2');
    expect((await findCustomerByPhone(db, '+51900000001'))!.address).toBe('Otra 2');
    expect(await findCustomerByPhone(db, '+51999999999')).toBeNull();
  });

  it('upsertCustomer: dni y nota undefined conservan lo guardado; null los borra', async () => {
    await upsertCustomer(db, { phone: '+51900000009', name: 'Eva', dni: '12345678', note: 'n', address: 'A 1', createdBy: ana.id }, { saveAddress: true });
    const kept = await upsertCustomer(db, { phone: '+51900000009', name: 'Eva', address: 'A 1', createdBy: ana.id }, { saveAddress: false });
    expect(kept).toMatchObject({ dni: '12345678', note: 'n' });
    const cleared = await upsertCustomer(db, { phone: '+51900000009', name: 'Eva', dni: null, note: null, address: 'A 1', createdBy: ana.id }, { saveAddress: false });
    expect(cleared).toMatchObject({ dni: null, note: null });
    const fresh = await upsertCustomer(db, { phone: '+51900000010', name: 'Sin datos', address: 'B 2', createdBy: ana.id }, { saveAddress: false });
    expect(fresh).toMatchObject({ dni: null, note: null });
  });

  it('crea un pedido con sabor, rol armado y caja y lo lee completo', async () => {
    const c = await customer('+51900000002', 'Lucía');
    const { id, number } = await order(c, ana, { total: 11000 }, [flavor(2), custom, box]);
    await insertEvent(db, { orderId: id, actorId: ana.id, type: 'created', before: null, after: { total: 11000 }, at: new Date() });
    const d = (await findOrderByNumber(db, number))!;
    expect((await findOrderById(db, id))!.number).toBe(number);
    expect(d.customer.id).toBe(c.id);
    expect(d.createdByName).toBe('Ana');
    expect(d.itemsSummary).toBe('2× Clásico, 1× Rol armado, 1× Caja de 24 mini roles');
    expect(d.items).toEqual([flavor(2), custom, box]);
    expect(d.events).toHaveLength(1);
    expect(d.events[0]).toMatchObject({ type: 'created', actorName: 'Ana' });
    expect(d.payment).toBe('pending');
    expect(d.delivery).toBe('pending');

    await replaceItems(db, id, [flavor(3)]);
    await updateOrder(db, id, { total: 4500 });
    const e = (await findOrderById(db, id))!;
    expect(e.items).toEqual([flavor(3)]);
    expect(e.total).toBe(4500);
  });

  it('busca por teléfono y por nombre, sin tratar % y _ como comodines', async () => {
    const c = await customer('+51933632662', 'Camila Ríos');
    const { id } = await order(c, ana);
    expect((await listOrders(db, { search: '9336' })).map((o) => o.id)).toContain(id);
    expect((await listOrders(db, { search: 'camila' })).map((o) => o.id)).toContain(id);
    expect((await listOrders(db, { search: 'CAMILA' })).map((o) => o.id)).toContain(id);
    expect(await listOrders(db, { search: '%' })).toEqual([]);
    expect(await listOrders(db, { search: 'Cam_la' })).toEqual([]);
  });

  it('filtra por pago, entrega, creador y fechas; ordena por fecha y número', async () => {
    const c = await customer('+51900000003', 'Filtro');
    const a = await order(c, beto, { deliveryDate: '2027-02-02', paymentStatus: 'paid' });
    const b = await order(c, beto, { deliveryDate: '2027-02-01', deliveryStatus: 'on_the_way' });
    const d = await order(c, beto, { deliveryDate: '2027-02-01' });
    const range = { createdBy: beto.id, deliveryFrom: '2027-02-01', deliveryTo: '2027-02-02' };
    expect((await listOrders(db, range)).map((o) => o.id)).toEqual([d.id, b.id, a.id]);
    expect((await listOrders(db, { ...range, payment: 'paid' })).map((o) => o.id)).toEqual([a.id]);
    expect((await listOrders(db, { ...range, delivery: 'on_the_way' })).map((o) => o.id)).toEqual([b.id]);
    expect((await listOrders(db, { createdBy: ana.id, deliveryFrom: '2027-02-01' }))).toEqual([]);
    expect((await listOrders(db, { ...range, deliveryTo: '2027-02-01' })).map((o) => o.id)).toEqual([d.id, b.id]);
  });

  it('R20 openOrFrom: desde la fecha, más los abiertos atrasados; los demás filtros se suman', async () => {
    const c = await customer('+51900000005', 'Atrasos');
    const today = '2027-04-10';
    const yesterday = '2027-04-09';
    const openPay = await order(c, beto, { deliveryDate: yesterday, deliveryStatus: 'delivered', deliveredAt: new Date('2027-04-09T20:00:00Z') });
    const openDelivery = await order(c, beto, { deliveryDate: yesterday, paymentStatus: 'paid', deliveryStatus: 'on_the_way' });
    const closed = await order(c, beto, { deliveryDate: yesterday, paymentStatus: 'paid', deliveryStatus: 'delivered', deliveredAt: new Date('2027-04-09T20:00:00Z') });
    const voidedOpen = await order(c, beto, { deliveryDate: yesterday });
    await updateOrder(db, voidedOpen.id, { voidedAt: new Date(), voidReason: 'x', voidedBy: ana.id });
    const closedToday = await order(c, beto, { deliveryDate: today, paymentStatus: 'paid', deliveryStatus: 'delivered', deliveredAt: new Date('2027-04-10T20:00:00Z') });
    const future = await order(c, beto, { deliveryDate: '2027-04-12', paymentStatus: 'paid' });

    const ids = (await listOrders(db, { createdBy: beto.id, openOrFrom: today, includeVoided: true })).map((o) => o.id);
    expect(ids).toContain(openPay.id);
    expect(ids).toContain(openDelivery.id);
    expect(ids).not.toContain(closed.id);
    expect(ids).not.toContain(voidedOpen.id);
    expect(ids).toContain(closedToday.id);
    expect(ids).toContain(future.id);
    // AND con el resto: solo pago pendiente.
    // (la búsqueda por nombre deja fuera los pedidos de Beto de otras pruebas)
    const pendingIds = (await listOrders(db, { search: 'Atrasos', openOrFrom: today, payment: 'pending', includeVoided: true })).map((o) => o.id);
    expect(pendingIds).toEqual([openPay.id]);
  });

  it('logisticsToday: pendientes, entregados hoy en Lima; no ayer ni anulados', async () => {
    const c = await customer('+51900000004', 'Logística');
    const day = '2027-03-10';
    const base = { deliveryDate: day };
    const pending = await order(c, ana, base);
    // 10-mar 22:00 Lima = 11-mar 03:00 UTC (mismo día en Lima, distinto en UTC)
    const today = await order(c, ana, { ...base, deliveryStatus: 'delivered', deliveredAt: new Date('2027-03-11T03:00:00Z') });
    const yesterday = await order(c, ana, { ...base, deliveryStatus: 'delivered', deliveredAt: new Date('2027-03-10T04:59:00Z') });
    const voided = await order(c, ana, base);
    await updateOrder(db, voided.id, { voidedAt: new Date(), voidReason: 'x', voidedBy: ana.id });
    const voidedDelivered = await order(c, ana, base);
    await updateOrder(db, voidedDelivered.id, { deliveryStatus: 'delivered', deliveredAt: new Date('2027-03-10T20:00:00Z'), voidedAt: new Date(), voidReason: 'x', voidedBy: ana.id });

    const ids = (await listOrders(db, { logisticsToday: day, deliveryFrom: day, deliveryTo: day })).map((o) => o.id);
    expect(ids).toContain(pending.id);
    expect(ids).toContain(today.id);
    expect(ids).not.toContain(yesterday.id);
    expect(ids).not.toContain(voided.id);
    expect(ids).not.toContain(voidedDelivered.id);
    const all = (await listOrders(db, { deliveryFrom: day, deliveryTo: day, includeVoided: true })).map((o) => o.id);
    expect(all).toContain(voided.id);
    expect((await listOrders(db, { deliveryFrom: day, deliveryTo: day })).map((o) => o.id)).not.toContain(voided.id);
  });
});
