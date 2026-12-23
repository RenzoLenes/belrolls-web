import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PanelCatalog } from '../../../src/domain/types';
import { createOrdersStore, type OrdersApi } from '../../../src/components/panel/stores/orders-store';
import { createPosStore } from '../../../src/components/panel/stores/pos-store';
import { toastStore } from '../../../src/components/panel/stores/toast-store';
import type { OrderSummary } from '../../../src/server/orders/repo';
import type { CreateOrderInput } from '../../../src/server/orders/service';

const cat: PanelCatalog = {
  maxToppings: 1,
  products: [
    { id: 'clasico', name: 'Clásico', kind: 'flavor', price: 1600, boxSize: null, image: null, visible: true, sort: 1 },
    { id: 'arma', name: 'Arma tu rol', kind: 'custom_roll', price: 1500, boxSize: null, image: null, visible: true, sort: 2 },
    { id: 'caja2', name: 'Caja 2', kind: 'box', price: 3000, boxSize: 2, image: null, visible: true, sort: 3 },
  ],
  options: [
    { kind: 'filling', id: 'dulce', name: 'Dulce', price: 200, visible: true, sort: 1 },
    { kind: 'cover', id: 'glase', name: 'Glaseado', price: 100, visible: true, sort: 1 },
    { kind: 'topping', id: 'nuez', name: 'Nuez', price: 300, visible: true, sort: 1 },
  ],
};

function order(p: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: 'o1', number: 12, createdAt: new Date('2026-12-20T15:00:00Z'), deliveryDate: '2026-12-24',
    customerName: 'Ana', customerPhone: '+51933632662', deliveryAddress: 'Av. Lima 1', itemsSummary: '1 Clásico',
    total: 1600, paymentMethod: 'yape', payment: 'pending', delivery: 'pending', deliveredAt: null,
    voidedAt: null, createdBy: 'u1', createdByName: 'Ventas', ...p,
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('pos store', () => {
  it('suma líneas, totales y precio cobrado', () => {
    const pos = createPosStore(cat);
    pos.getState().addFlavor('clasico');
    pos.getState().addFlavor('clasico');
    expect(pos.getState().lines).toHaveLength(1);
    expect(pos.getState().total()).toBe(3200);
    expect(pos.getState().count()).toBe(2);
    pos.getState().setUnitPrice(pos.getState().lines[0].key, 1400);
    expect(pos.getState().total()).toBe(2800);
    pos.getState().setQty(pos.getState().lines[0].key, 0);
    expect(pos.getState().lines).toHaveLength(0);
  });

  it('toInput manda unitPrice solo si difiere de la lista y nunca listUnitPrice ni key', () => {
    const pos = createPosStore(cat);
    pos.getState().addFlavor('clasico');
    pos.getState().addCustomRoll({ productId: 'arma', fillingId: 'dulce', coverId: 'glase', toppingIds: ['nuez'] });
    pos.getState().addBox('caja2', [{ productId: 'clasico', qty: 2 }]);
    const [flavor, roll, box] = pos.getState().lines;
    expect(roll.listUnitPrice).toBe(2100);
    pos.getState().setUnitPrice(flavor.key, 1400);
    pos.getState().setUnitPrice(roll.key, 2100); // igual a la lista
    const input = pos.getState().toInput();
    expect(input.lines[0]).toMatchObject({ unitPrice: 1400 });
    expect(input.lines[1]).not.toHaveProperty('unitPrice');
    expect(input.lines[2]).not.toHaveProperty('unitPrice');
    for (const l of input.lines) {
      expect(l).not.toHaveProperty('listUnitPrice');
      expect(l).not.toHaveProperty('key');
    }
    expect(box.kind).toBe('box');
  });

  it('dni y note: sin tocar quedan undefined; limpiados pasan vacío', () => {
    const pos = createPosStore(cat);
    pos.getState().setCustomer({ phone: '933632662', name: 'Ana' });
    let c = pos.getState().toInput().customer;
    expect(c.dni).toBeUndefined();
    expect(c.note).toBeUndefined();
    pos.getState().setCustomer({ dni: '', note: null });
    c = pos.getState().toInput().customer;
    expect(c.dni).toBe('');
    expect(c.note).toBeNull();
  });

  it('con initial arranca poblado, expone orderId y conserva precios guardados', () => {
    const input: CreateOrderInput = {
      customer: { phone: '+51933632662', name: 'Ana', dni: '12345678' },
      saveAddress: true, deliveryDate: '2026-12-24', deliveryAddress: 'Av. Lima 1', comment: 'sin nueces',
      paymentMethod: 'plin', paymentStatus: 'paid',
      lines: [
        { kind: 'flavor', productId: 'clasico', qty: 2, unitPrice: 1600 },
        { kind: 'flavor', productId: 'clasico', qty: 1 },
      ],
    };
    const pos = createPosStore(cat, { orderId: 'o9', input });
    const s = pos.getState();
    expect(s.orderId).toBe('o9');
    expect(s.lines.map((l) => l.listUnitPrice)).toEqual([1600, 1600]);
    expect(s.customer.dni).toBe('12345678');
    expect(s.paymentMethod).toBe('plin');
    expect(s.comment).toBe('sin nueces');
    const out = s.toInput();
    expect(out.lines[0]).toMatchObject({ unitPrice: 1600 }); // precio guardado, aunque igual a la lista
    expect(out.lines[1]).not.toHaveProperty('unitPrice');
    expect(out.customer.note).toBeUndefined();
    expect(createPosStore(cat).getState().orderId).toBeNull();
  });
});

describe('orders store', () => {
  function setup(initial = [order()]) {
    let resolve!: (o: OrderSummary) => void;
    let reject!: (e: Error) => void;
    const mk = () => new Promise<OrderSummary>((res, rej) => { resolve = res; reject = rej; });
    const api = { list: vi.fn(), setPayment: vi.fn(mk), setDelivery: vi.fn(mk) } satisfies OrdersApi;
    const errors: string[] = [];
    const s = createOrdersStore(api, initial, (m) => errors.push(m));
    return { api, s, errors, resolve: (o: OrderSummary) => resolve(o), reject: (e: Error) => reject(e) };
  }

  it('markPaid es optimista, ignora el doble toque y revierte si falla', async () => {
    const { api, s, errors, reject } = setup();
    const before = s.getState().orders[0];
    void s.getState().markPaid('o1');
    expect(s.getState().orders[0].payment).toBe('paid');
    expect(s.getState().pending.has('o1')).toBe(true);
    void s.getState().markPaid('o1');
    expect(api.setPayment).toHaveBeenCalledTimes(1);
    reject(new Error('El pedido #12 está anulado'));
    await flush();
    expect(s.getState().orders[0]).toBe(before);
    expect(s.getState().orders[0].payment).toBe('pending');
    expect(errors).toEqual(['El pedido #12 está anulado']);
    expect(s.getState().pending.has('o1')).toBe(false);
  });

  it('en éxito reemplaza por la versión del servidor', async () => {
    const { s, resolve } = setup();
    void s.getState().markPaid('o1');
    resolve(order({ payment: 'paid', total: 1700 }));
    await flush();
    expect(s.getState().orders[0].total).toBe(1700);
    expect(s.getState().pending.size).toBe(0);
  });

  it('advanceDelivery usa nextDelivery y no hace nada tras entregado', async () => {
    const { api, s, resolve } = setup([order({ delivery: 'on_the_way' })]);
    void s.getState().advanceDelivery('o1');
    expect(s.getState().orders[0].delivery).toBe('delivered');
    expect(s.getState().orders[0].deliveredAt).toBeInstanceOf(Date);
    expect(api.setDelivery).toHaveBeenCalledWith('o1', 'delivered');
    resolve(order({ delivery: 'delivered', deliveredAt: new Date() }));
    await flush();
    await s.getState().advanceDelivery('o1');
    expect(api.setDelivery).toHaveBeenCalledTimes(1);
  });

  it('setDelivery revierte con error', async () => {
    const { s, errors, reject } = setup([order({ delivery: 'delivered', deliveredAt: new Date() })]);
    void s.getState().setDelivery('o1', 'on_the_way');
    expect(s.getState().orders[0].deliveredAt).toBeNull();
    reject(new Error('No puedes'));
    await flush();
    expect(s.getState().orders[0].delivery).toBe('delivered');
    expect(errors).toEqual(['No puedes']);
  });

  it('setFilters: loading mientras espera y gana la última respuesta', async () => {
    const { api, s } = setup();
    const resolvers: ((o: OrderSummary[]) => void)[] = [];
    api.list.mockImplementation(() => new Promise((res) => resolvers.push(res)));
    const p1 = s.getState().setFilters({ search: 'a' });
    const p2 = s.getState().setFilters({ search: 'ab' });
    expect(s.getState().status).toBe('loading');
    resolvers[1]([order({ id: 'nuevo' })]);
    await p2;
    expect(s.getState().status).toBe('idle');
    resolvers[0]([order({ id: 'viejo' })]);
    await p1;
    expect(s.getState().orders.map((o) => o.id)).toEqual(['nuevo']);
    expect(s.getState().filters).toEqual({ search: 'ab' });
  });

  it('setFilters con error avisa y vuelve a idle', async () => {
    const { api, s, errors } = setup();
    api.list.mockRejectedValue(new Error('Sin conexión'));
    await s.getState().setFilters({});
    expect(s.getState().status).toBe('idle');
    expect(errors).toEqual(['Sin conexión']);
  });
});

describe('toast store', () => {
  afterEach(() => {
    vi.useRealTimers();
    toastStore.setState({ toasts: [] });
  });

  it('push devuelve el id y dismiss lo quita', () => {
    const id = toastStore.getState().push({ kind: 'error', text: 'x' });
    expect(typeof id).toBe('string');
    expect(toastStore.getState().toasts.map((t) => t.id)).toContain(id);
    toastStore.getState().dismiss(id);
    expect(toastStore.getState().toasts).toHaveLength(0);
  });

  it('ok se va solo a los 5000 ms y error se queda', () => {
    vi.useFakeTimers();
    toastStore.getState().push({ kind: 'ok', text: 'listo' });
    toastStore.getState().push({ kind: 'error', text: 'falló' });
    vi.advanceTimersByTime(4999);
    expect(toastStore.getState().toasts).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(toastStore.getState().toasts.map((t) => t.kind)).toEqual(['error']);
    vi.advanceTimersByTime(60000);
    expect(toastStore.getState().toasts).toHaveLength(1);
  });
});
