// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Actor, PanelCatalog } from '../../../src/domain/types';
import type { OrderDetail as Detail, OrderSummary } from '../../../src/server/orders/repo';

// Las pantallas hablan con el servidor por api.ts (Astro Actions); aquí se reemplaza por props.
vi.mock('../../../src/components/panel/api', () => ({ ordersApi: {}, posApi: {}, detailApi: {} }));

import { OrderDetail, detailToInitial, describeEvent } from '../../../src/components/panel/orders/OrderDetail';
import { OrderRow } from '../../../src/components/panel/orders/OrderRow';
import { defaultOrderFilters, OrdersScreen } from '../../../src/components/panel/orders/OrdersScreen';
import { SalesHome } from '../../../src/components/panel/orders/SalesHome';
import { VoidDialog } from '../../../src/components/panel/orders/VoidDialog';
import type { OrderDetailApi } from '../../../src/components/panel/stores/order-detail-store';
import type { OrdersApi } from '../../../src/components/panel/stores/orders-store';
import { toastStore } from '../../../src/components/panel/stores/toast-store';
import { REFRESH_DELAY_MS } from '../../../src/components/panel/ui/Refreshing';

const sales: Actor = { id: 'u-sales', name: 'Andrea Ventas', role: 'sales' };
const logistics: Actor = { id: 'u-log', name: 'Luis Reparto', role: 'logistics' };
const admin: Actor = { id: 'u-admin', name: 'Bel Admin', role: 'admin' };

const NOW = new Date('2026-12-23T19:05:00Z'); // 14:05 en Lima

function summary(over: Partial<OrderSummary> = {}): OrderSummary {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    number: 12,
    createdAt: NOW,
    deliveryDate: '2026-12-24',
    customerName: 'María Pérez',
    customerPhone: '+51933632662',
    deliveryAddress: 'Av. Larco 123, Miraflores',
    itemsSummary: '2× Clásico',
    total: 3200,
    paymentMethod: 'yape',
    payment: 'pending',
    delivery: 'pending',
    deliveredAt: null,
    voidedAt: null,
    createdBy: 'u-sales',
    createdByName: 'Andrea Ventas',
    ...over,
  };
}

function detail(over: Partial<Detail> = {}): Detail {
  const s = summary(over);
  return {
    ...s,
    items: [
      {
        productId: 'clasico',
        productName: 'Clásico',
        kind: 'flavor',
        qty: 2,
        listUnitPrice: 1600,
        unitPrice: 1600,
        options: [],
        flavors: [],
      },
    ],
    events: [],
    customer: {
      id: 'c1',
      name: s.customerName,
      phone: s.customerPhone,
      dni: '12345678',
      address: s.deliveryAddress,
      note: 'Cliente frecuente',
      createdBy: 'u-sales',
      createdAt: NOW,
    } as Detail['customer'],
    comment: null,
    voidReason: null,
    voidedBy: null,
    ...over,
  };
}

// Catálogo mínimo: con él OrderDetail puede ofrecer «Editar» (sin catálogo nunca lo ofrece).
const catalog: PanelCatalog = {
  products: [{ id: 'clasico', name: 'Clásico', kind: 'flavor', price: 1600, boxSize: null, image: null, visible: true, sort: 0 }],
  options: [],
  maxToppings: 1,
};

const never = <T,>() => new Promise<T>(() => {});

function ordersApi(over: Partial<OrdersApi> = {}): OrdersApi {
  return {
    list: vi.fn(async () => []),
    setPayment: vi.fn(async () => summary({ payment: 'paid' })),
    setDelivery: vi.fn(async () => summary()),
    ...over,
  };
}

function detailApi(over: Partial<OrderDetailApi> = {}): OrderDetailApi {
  return {
    get: vi.fn(async () => detail()),
    setPayment: vi.fn(async () => summary({ payment: 'paid' })),
    setDelivery: vi.fn(async () => summary()),
    void: vi.fn(async () => summary({ voidedAt: NOW })),
    ...over,
  };
}

const flush = () => act(() => new Promise((r) => setTimeout(r, 0)));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const t of toastStore.getState().toasts) toastStore.getState().dismiss(t.id);
});

function rowHarness(order: OrderSummary, actor: Actor) {
  return render(
    <table>
      <tbody>
        <OrderRow order={order} actor={actor} busy={false} onPay={() => {}} onAdvance={() => {}} />
      </tbody>
    </table>,
  );
}

describe('OrdersScreen', () => {
  it("con status 'loading' → las filas de antes se quedan atenuadas con un círculo, sin esqueleto", async () => {
    const api = ordersApi({ list: vi.fn(() => never<OrderSummary[]>()) });
    const { container } = render(<OrdersScreen actor={sales} initial={[summary()]} api={api} />);
    expect(screen.getAllByText('María Pérez').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    await flush();
    expect(container.querySelector('[data-refreshing]')).toBeNull();

    await act(() => new Promise((r) => setTimeout(r, REFRESH_DELAY_MS + 50)));

    expect(container.querySelector('[data-refreshing]')).not.toBeNull();
    expect(screen.getByRole('status', { name: 'Actualizando' })).toBeTruthy();
    expect(container.querySelector('[data-skeleton]')).toBeNull();
    expect(container.querySelector('tbody tr')).not.toBeNull();
  });

  it('al llegar la lista nueva, se quita la atenuación y entra con fundido; una respuesta vieja no la pisa', async () => {
    const resolvers: Array<(o: OrderSummary[]) => void> = [];
    const api = ordersApi({ list: vi.fn(() => new Promise<OrderSummary[]>((r) => resolvers.push(r))) });
    const { container } = render(<OrdersScreen actor={sales} initial={[summary()]} api={api} />);

    fireEvent.click(screen.getByRole('button', { name: 'Hoy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mañana' }));
    await flush();
    expect(resolvers).toHaveLength(2);

    await act(async () => resolvers[1]([summary({ customerName: 'Rosa Nueva' })]));
    await act(async () => resolvers[0]([summary({ customerName: 'Vieja Respuesta' })]));

    expect(container.querySelector('[data-refreshing]')).toBeNull();
    expect(screen.getAllByText('Rosa Nueva').length).toBeGreaterThan(0);
    expect(screen.queryByText('Vieja Respuesta')).toBeNull();
    expect(container.querySelector('.p-refresh__body.p-fade-in')).not.toBeNull();
  });

  it('pago pendiente + ventas → «Marcar pagado»; al tocarlo la etiqueta cambia a «Pagado» antes de resolver la promesa', async () => {
    const api = ordersApi({ setPayment: vi.fn(() => never<OrderSummary>()) });
    render(<OrdersScreen actor={sales} initial={[summary()]} api={api} />);
    const table = within(screen.getByRole('table'));

    fireEvent.click(table.getByRole('button', { name: 'Marcar pagado' }));

    expect(api.setPayment).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', 'paid');
    expect(table.getByText('Pagado')).toBeTruthy();
    expect(table.queryByText('Pago pendiente')).toBeNull();
    expect(table.queryByRole('button', { name: 'Marcar pagado' })).toBeNull();
  });

  it('si el servidor rechaza el pago, vuelve a «Pago pendiente» y sale un aviso', async () => {
    const api = ordersApi({ setPayment: vi.fn(async () => Promise.reject(new Error('El pedido #12 está anulado'))) });
    render(<OrdersScreen actor={sales} initial={[summary()]} api={api} />);
    const table = within(screen.getByRole('table'));
    fireEvent.click(table.getByRole('button', { name: 'Marcar pagado' }));
    await flush();
    expect(table.getByText('Pago pendiente')).toBeTruthy();
    expect(toastStore.getState().toasts.map((t) => t.text)).toContain('El pedido #12 está anulado');
  });

  it('la búsqueda espera 300 ms antes de pedir la lista', async () => {
    vi.useFakeTimers();
    const api = ordersApi();
    render(<OrdersScreen actor={sales} initial={[summary()]} api={api} now={NOW} />);
    fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'mar' } });
    await act(async () => vi.advanceTimersByTime(299));
    expect(api.list).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1));
    expect(api.list).toHaveBeenCalledWith({ openOrFrom: '2026-12-23', search: 'mar' });
  });

  it('R17/R20: ventas abre en «Desde hoy» (openOrFrom = hoy en Lima); logística en «Todas»', async () => {
    expect(defaultOrderFilters(sales, NOW)).toEqual({ openOrFrom: '2026-12-23' });
    expect(defaultOrderFilters(admin, NOW)).toEqual({ openOrFrom: '2026-12-23' });
    expect(defaultOrderFilters(logistics, NOW)).toEqual({});

    const api = ordersApi();
    const { unmount } = render(<OrdersScreen actor={sales} initial={[summary()]} api={api} now={NOW} />);
    const days = within(screen.getByRole('group', { name: 'Entrega para' }));
    expect(days.getByRole('button', { name: 'Desde hoy' })).toHaveAttribute('aria-pressed', 'true');
    expect(days.getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'false');
    // Otro filtro conserva «Desde hoy»; «Todas» quita la fecha.
    fireEvent.click(within(screen.getByRole('group', { name: 'Pago' })).getByRole('button', { name: 'Pendiente' }));
    expect(api.list).toHaveBeenLastCalledWith({ openOrFrom: '2026-12-23', payment: 'pending' });
    fireEvent.click(days.getByRole('button', { name: 'Todas' }));
    expect(api.list).toHaveBeenLastCalledWith({ payment: 'pending' });
    await flush();
    unmount();

    render(<OrdersScreen actor={logistics} initial={[summary()]} api={ordersApi()} now={NOW} />);
    expect(
      within(screen.getByRole('group', { name: 'Entrega para' })).getByRole('button', { name: 'Todas' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('R20: un pedido abierto con entrega pasada lleva «Atrasado» en la tabla y en la tarjeta', () => {
    const late = summary({ id: 'late', number: 20, deliveryDate: '2026-12-22' });
    const closed = summary({ id: 'closed', number: 21, deliveryDate: '2026-12-22', payment: 'paid', delivery: 'delivered', deliveredAt: NOW });
    const voided = summary({ id: 'voided', number: 22, deliveryDate: '2026-12-22', voidedAt: NOW });
    const onTime = summary({ id: 'ontime', number: 23, deliveryDate: '2026-12-23' });
    const { container } = render(<OrdersScreen actor={sales} initial={[late, closed, voided, onTime]} api={ordersApi()} now={NOW} />);
    const rows = [...container.querySelectorAll('.p-orders__table tbody tr')];
    const cards = [...container.querySelectorAll('.p-ocard')];
    const lateIn = (els: Element[]) => els.map((el) => within(el as HTMLElement).queryByText('Atrasado') !== null);
    expect(lateIn(rows)).toEqual([true, false, false, false]);
    expect(lateIn(cards)).toEqual([true, false, false, false]);
  });

  it('el filtro de vendedor sale para ventas y no para logística', () => {
    const initial = [summary(), summary({ id: '2', number: 13, createdBy: 'u2', createdByName: 'Bruno Ventas' })];
    const { unmount } = render(<OrdersScreen actor={sales} initial={initial} api={ordersApi()} />);
    expect(screen.getByRole('group', { name: 'Vendedor' })).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Vendedor' })).getByRole('button', { name: 'Bruno Ventas' })).toBeTruthy();
    unmount();
    render(<OrdersScreen actor={logistics} initial={initial} api={ordersApi()} />);
    expect(screen.queryByRole('group', { name: 'Vendedor' })).toBeNull();
  });
});

describe('OrderRow', () => {
  it('actor logística → no hay «Marcar pagado»; sí «Llamar» con tel: y WhatsApp con wa.me', () => {
    rowHarness(summary(), logistics);
    expect(screen.queryByRole('button', { name: 'Marcar pagado' })).toBeNull();
    expect(screen.getByRole('link', { name: /Llamar/ })).toHaveAttribute('href', 'tel:+51933632662');
    expect(screen.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', 'https://wa.me/51933632662');
  });

  it('el siguiente paso de entrega dice «Salió a entregar» y luego «Entregado»', () => {
    const { unmount } = rowHarness(summary(), sales);
    expect(screen.getByRole('button', { name: 'Salió a entregar' })).toBeTruthy();
    unmount();
    rowHarness(summary({ delivery: 'on_the_way' }), sales);
    expect(screen.getByRole('button', { name: 'Entregado' })).toBeTruthy();
  });

  it('ventas no ve «Llamar» ni «WhatsApp»', () => {
    rowHarness(summary(), sales);
    expect(screen.queryByRole('link', { name: /Llamar/ })).toBeNull();
  });
});

describe('OrderDetail', () => {
  it('anulado → sin botones de pago/entrega/editar; etiqueta «Anulado» y el motivo visible', () => {
    const d = detail({ voidedAt: NOW, voidReason: 'Cliente canceló por viaje', voidedBy: 'u-sales' });
    render(<OrderDetail actor={sales} initial={d} catalog={catalog} api={detailApi()} now={NOW} />);
    for (const name of ['Marcar pagado', 'Salió a entregar', 'Entregado', 'Editar', 'Anular', 'Regresar entrega']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.getAllByText('Anulado').length).toBeGreaterThan(0);
    expect(screen.getByText(/Cliente canceló por viaje/)).toBeTruthy();
  });

  it('muestra precio de lista contra precio cobrado cuando difieren', () => {
    const d = detail();
    d.items[0] = { ...d.items[0], unitPrice: 1400 };
    render(<OrderDetail actor={sales} initial={d} api={detailApi()} now={NOW} />);
    expect(screen.getByText('S/ 16.00')).toBeTruthy();
    expect(screen.getByText('S/ 14.00')).toBeTruthy();
  });

  it('«Regresar entrega» solo si can(order.revertDelivered): ventas el mismo día sí, otro día no', () => {
    const today = detail({ delivery: 'delivered', deliveredAt: new Date('2026-12-23T15:00:00Z') });
    const { unmount } = render(<OrderDetail actor={sales} initial={today} api={detailApi()} now={NOW} />);
    expect(screen.getByRole('button', { name: 'Regresar entrega' })).toBeTruthy();
    unmount();
    const yesterday = detail({ delivery: 'delivered', deliveredAt: new Date('2026-12-22T15:00:00Z') });
    const r = render(<OrderDetail actor={sales} initial={yesterday} api={detailApi()} now={NOW} />);
    expect(screen.queryByRole('button', { name: 'Regresar entrega' })).toBeNull();
    r.unmount();
    render(<OrderDetail actor={admin} initial={yesterday} api={detailApi()} now={NOW} />);
    expect(screen.getByRole('button', { name: 'Regresar entrega' })).toBeTruthy();
  });

  it('«Regresar entrega» vuelve al estado anterior registrado, al instante', () => {
    const d = detail({
      delivery: 'delivered',
      deliveredAt: new Date('2026-12-23T15:00:00Z'),
      events: [
        {
          id: 'e1',
          at: new Date('2026-12-23T15:00:00Z'),
          type: 'delivery',
          actorId: 'u-sales',
          actorName: 'Andrea Ventas',
          before: { delivery: 'pending' },
          after: { delivery: 'delivered' },
        },
      ],
    });
    const api = detailApi({ setDelivery: vi.fn(() => never<OrderSummary>()) });
    render(<OrderDetail actor={sales} initial={d} api={api} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Regresar entrega' }));
    expect(api.setDelivery).toHaveBeenCalledWith(d.id, 'pending');
    expect(screen.getAllByText('Por entregar').length).toBeGreaterThan(0);
  });

  it('logística no ve «Editar» ni «Anular» y sí «Llamar»', () => {
    render(<OrderDetail actor={logistics} initial={detail()} catalog={catalog} api={detailApi()} now={NOW} />);
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Anular' })).toBeNull();
    expect(screen.getByRole('link', { name: /Llamar/ })).toHaveAttribute('href', 'tel:+51933632662');
  });

  it('«Editar»: ventas no lo ve en un entregado; el admin sí; ventas sí en uno sin entregar', () => {
    const delivered = detail({ delivery: 'delivered', deliveredAt: new Date('2026-12-23T15:00:00Z') });
    const a = render(<OrderDetail actor={sales} initial={delivered} catalog={catalog} api={detailApi()} now={NOW} />);
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    a.unmount();
    const b = render(<OrderDetail actor={admin} initial={delivered} catalog={catalog} api={detailApi()} now={NOW} />);
    expect(screen.getByRole('button', { name: 'Editar' })).toBeTruthy();
    b.unmount();
    render(<OrderDetail actor={sales} initial={detail()} catalog={catalog} api={detailApi()} now={NOW} />);
    expect(screen.getByRole('button', { name: 'Editar' })).toBeTruthy();
  });

  it('«Editar» abre el POS en modo edición; al guardar relee el pedido y vuelve al detalle', async () => {
    const saved = detail({ total: 4800, itemsSummary: '3× Clásico' });
    saved.items = [{ ...saved.items[0], qty: 3 }];
    const api = detailApi({ get: vi.fn(async () => saved) });
    const pos = { create: vi.fn(), edit: vi.fn(async () => ({ number: 12 })), findByPhone: vi.fn() };
    render(<OrderDetail actor={sales} initial={detail()} catalog={catalog} api={api} posApi={pos} now={NOW} />);

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(screen.getByRole('heading', { name: 'Editar pedido' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Pedido #12' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Sumar uno de Clásico' }));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await flush();
    await flush();

    expect(pos.edit).toHaveBeenCalledWith(
      detail().id,
      expect.objectContaining({ lines: [{ kind: 'flavor', productId: 'clasico', qty: 3, unitPrice: 1600 }] }),
    );
    expect(api.get).toHaveBeenCalledWith(12);
    expect(screen.getByRole('heading', { name: 'Pedido #12' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Editar pedido' })).toBeNull();
    expect(screen.getByText('S/ 48.00', { selector: '.p-items__total strong' })).toBeTruthy();
  });

  // I1/R8 en edición: DNI y nota sin tocar no viajan, así nunca pisan al cliente de otro teléfono.
  describe('«Editar» y el DNI/nota del cliente (R8)', () => {
    const ana = {
      id: 'c-ana', name: 'Ana Torres', phone: '+51944555666', dni: '87654321', address: 'Jr. Ica 45', note: 'Nota de Ana',
      createdBy: 'u-sales', createdAt: NOW, updatedAt: NOW, orderCount: 3,
    };
    function openEdit(findByPhone = vi.fn(async () => null as typeof ana | null)) {
      const pos = { create: vi.fn(), edit: vi.fn(async () => ({ number: 12 })), findByPhone };
      render(<OrderDetail actor={sales} initial={detail()} catalog={catalog} api={detailApi()} posApi={pos} now={NOW} />);
      fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
      fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
      return pos;
    }
    async function save(pos: ReturnType<typeof openEdit>) {
      fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
      await flush();
      await flush();
      const [, sent] = pos.edit.mock.calls[0] as unknown as [string, { customer: Record<string, unknown> }];
      return sent.customer;
    }

    it('sin tocar nada: muestra el DNI y la nota guardados, pero no los manda', async () => {
      const pos = openEdit();
      expect(screen.getByLabelText('DNI (opcional)')).toHaveValue('12345678');
      expect(screen.getByLabelText('Nota del cliente (opcional)')).toHaveValue('Cliente frecuente');
      const customer = await save(pos);
      expect(customer).not.toHaveProperty('dni');
      expect(customer).not.toHaveProperty('note');
    });

    it('cambiar el teléfono a otro cliente: muestra los datos de ese cliente y no manda DNI ni nota', async () => {
      const pos = openEdit(vi.fn(async () => ana));
      const phone = screen.getByLabelText('Teléfono');
      fireEvent.change(phone, { target: { value: '944555666' } });
      fireEvent.blur(phone);
      await flush();
      expect(screen.getByLabelText('DNI (opcional)')).toHaveValue('87654321');
      expect(screen.getByLabelText('Nota del cliente (opcional)')).toHaveValue('Nota de Ana');
      const customer = await save(pos);
      expect(customer).toMatchObject({ phone: '944555666', name: 'Ana Torres' });
      expect(customer).not.toHaveProperty('dni');
      expect(customer).not.toHaveProperty('note');
    });

    it('escribir un DNI nuevo sí lo manda', async () => {
      const pos = openEdit();
      fireEvent.change(screen.getByLabelText('DNI (opcional)'), { target: { value: '11223344' } });
      const customer = await save(pos);
      expect(customer.dni).toBe('11223344');
      expect(customer).not.toHaveProperty('note');
    });
  });

  it('«Anular» abre la ventana y manda el motivo; el pedido queda «Anulado» al instante', async () => {
    const api = detailApi({ void: vi.fn(() => never<OrderSummary>()) });
    render(<OrderDetail actor={sales} initial={detail()} api={api} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Anular' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Motivo'), { target: { value: 'Pedido duplicado' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Anular pedido' }));
    expect(api.void).toHaveBeenCalledWith(detail().id, 'Pedido duplicado');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByText('Anulado').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Marcar pagado' })).toBeNull();
  });
});

describe('VoidDialog', () => {
  it('pide al menos 3 caracteres que no sean espacios', () => {
    const onConfirm = vi.fn();
    render(<VoidDialog open number={12} onClose={() => {}} onConfirm={onConfirm} />);
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: ' a  b ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anular pedido' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe el motivo, con al menos 3 letras')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: ' abc ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Anular pedido' }));
    expect(onConfirm).toHaveBeenCalledWith('abc');
  });
});

describe('historial y edición', () => {
  it('describe cada evento en español con la hora de Lima', () => {
    const base = { id: 'e', at: NOW, actorId: 'u-sales', actorName: 'Andrea Ventas' };
    expect(describeEvent({ ...base, type: 'payment', before: { payment: 'pending' }, after: { payment: 'paid' } })).toEqual({
      text: 'Andrea Ventas marcó el pago como Pagado',
      when: '23 dic, 14:05',
      changes: [],
    });
    expect(describeEvent({ ...base, type: 'delivery', before: { delivery: 'pending' }, after: { delivery: 'on_the_way' } }).text).toBe(
      'Andrea Ventas marcó la entrega como En camino',
    );
    expect(describeEvent({ ...base, type: 'delivery', before: { delivery: 'delivered' }, after: { delivery: 'on_the_way' } }).text).toBe(
      'Andrea Ventas regresó la entrega a En camino',
    );
    expect(describeEvent({ ...base, type: 'created', before: null, after: { number: 12, total: 3200 } }).text).toBe(
      'Andrea Ventas registró el pedido por S/ 32.00',
    );
    expect(describeEvent({ ...base, type: 'voided', before: null, after: { reason: 'Duplicado' } }).text).toBe(
      'Andrea Ventas anuló el pedido: Duplicado',
    );
    const edited = describeEvent({
      ...base,
      type: 'edited',
      before: { items: '2× Clásico', total: 3200, comment: null },
      after: { items: '3× Clásico', total: 4800, comment: null },
    });
    expect(edited.text).toBe('Andrea Ventas editó el pedido');
    expect(edited.changes).toEqual(['Productos: 2× Clásico → 3× Clásico', 'Total: S/ 32.00 → S/ 48.00']);
    // R22: con las líneas guardadas en el evento, el historial sigue mostrando el resumen.
    const line = { productId: 'clasico', name: 'Clásico', kind: 'flavor', listUnitPrice: 1600 };
    const withLines = describeEvent({
      ...base,
      type: 'edited',
      before: { itemsSummary: '2× Clásico', items: [{ ...line, qty: 2, unitPrice: 1600 }], total: 3200, comment: null },
      after: { itemsSummary: '3× Clásico', items: [{ ...line, qty: 3, unitPrice: 1600 }], total: 4800, comment: null },
    });
    expect(withLines.changes).toEqual(['Productos: 2× Clásico → 3× Clásico', 'Total: S/ 32.00 → S/ 48.00']);
  });

  it('arma el initial del POS desde el pedido guardado, con el precio cobrado en cada línea', () => {
    const d = detail({ comment: 'Sin nueces' });
    d.items = [
      { ...d.items[0], unitPrice: 1400 },
      {
        productId: 'rol-armado',
        productName: 'Rol armado',
        kind: 'custom_roll',
        qty: 1,
        listUnitPrice: 2100,
        unitPrice: 2100,
        options: [
          { kind: 'filling', optionId: 'nutella', name: 'Nutella', price: 300 },
          { kind: 'cover', optionId: 'nutella', name: 'Nutella', price: 300 },
          { kind: 'topping', optionId: 'fresas', name: 'Fresas', price: 0 },
        ],
        flavors: [],
      },
      {
        productId: 'caja-24-mini',
        productName: 'Caja de 24 mini roles',
        kind: 'box',
        qty: 1,
        listUnitPrice: 6500,
        unitPrice: 6500,
        options: [],
        flavors: [{ productId: 'clasico', name: 'Clásico', qty: 24 }],
      },
    ];
    const init = detailToInitial(d);
    expect(init.orderId).toBe(d.id);
    expect(init.input).toMatchObject({
      customer: { phone: '+51933632662', name: 'María Pérez' },
      saveAddress: false,
      deliveryDate: '2026-12-24',
      deliveryAddress: 'Av. Larco 123, Miraflores',
      comment: 'Sin nueces',
      paymentMethod: 'yape',
      paymentStatus: 'pending',
    });
    // R8: DNI y nota quedan sin tocar (undefined); el POS muestra lo guardado aparte.
    expect(init.input.customer).not.toHaveProperty('dni');
    expect(init.input.customer).not.toHaveProperty('note');
    expect(init.stored).toEqual({ dni: '12345678', note: 'Cliente frecuente' });
    expect(init.input.lines).toEqual([
      { kind: 'flavor', productId: 'clasico', qty: 2, unitPrice: 1400 },
      { kind: 'custom_roll', productId: 'rol-armado', qty: 1, unitPrice: 2100, fillingId: 'nutella', coverId: 'nutella', toppingIds: ['fresas'] },
      { kind: 'box', productId: 'caja-24-mini', qty: 1, unitPrice: 6500, flavors: [{ productId: 'clasico', qty: 24 }] },
    ]);
  });
});

describe('SalesHome', () => {
  it('muestra «Mis ventas de hoy» con pedidos y suma, las entregas pendientes y «Nuevo pedido»', () => {
    render(
      <SalesHome actor={sales} stats={{ count: 4, total: 12450 }} deliveries={[summary()]} api={ordersApi()} now={NOW} />,
    );
    expect(screen.getByRole('heading', { name: 'Mis ventas de hoy' })).toBeTruthy();
    expect(screen.getByText('Pedidos').nextSibling).toHaveTextContent('4');
    expect(screen.getByText('S/ 124.50')).toBeTruthy();
    expect(screen.getByText('María Pérez')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Nuevo pedido' })).toHaveAttribute('href', '/panel/pos');
  });
});
