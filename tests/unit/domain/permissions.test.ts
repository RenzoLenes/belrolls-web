import { describe, expect, it } from 'vitest';
import { can, isClosed, nextDelivery } from '../../../src/domain/permissions';
import type { Action, Actor, OrderState } from '../../../src/domain/types';

const admin: Actor = { id: 'a', name: 'A', role: 'admin' };
const sales: Actor = { id: 's', name: 'S', role: 'sales' };
const logi: Actor = { id: 'l', name: 'L', role: 'logistics' };
const open: OrderState = { payment: 'pending', delivery: 'pending', deliveredAt: null, voidedAt: null, createdBy: 's' };
const deliveredAt = new Date('2026-12-24T04:50:00Z'); // 23:50 del 23 en Lima
const delivered: OrderState = { ...open, delivery: 'delivered', deliveredAt };
const voided: OrderState = { ...open, voidedAt: new Date('2026-12-23T15:00:00Z') };

describe('can: ejemplos del brief', () => {
  it('cubre los casos puntuales', () => {
    expect(can(logi, 'order.create')).toBe(false);
    expect(can(logi, 'order.pay', open)).toBe(false);
    expect(can(logi, 'order.deliver', open)).toBe(true);
    expect(can(sales, 'order.edit', open)).toBe(true);
    expect(can(sales, 'order.edit', delivered)).toBe(false);
    expect(can(admin, 'order.edit', delivered)).toBe(true);
    expect(can(sales, 'order.revertDelivered', delivered, new Date('2026-12-24T04:55:00Z'))).toBe(true);
    expect(can(sales, 'order.revertDelivered', delivered, new Date('2026-12-24T05:10:00Z'))).toBe(false);
    expect(can(logi, 'order.revertDelivered', delivered, new Date('2026-12-24T05:10:00Z'))).toBe(false);
    expect(can(admin, 'order.revertDelivered', delivered, new Date('2027-02-01T00:00:00Z'))).toBe(true);
    expect(can(sales, 'reports.view')).toBe(false);
    expect(can(sales, 'catalog.manage')).toBe(false);
    expect(can(sales, 'users.manage')).toBe(false);
    expect(can(admin, 'users.manage')).toBe(true);
    expect(can(logi, 'order.void', open)).toBe(false);
  });
});

describe('can: tabla del spec §3, fila por fila', () => {
  const sameDay = new Date('2026-12-24T04:55:00Z');
  const rows: [Action, OrderState | undefined, boolean, boolean, boolean][] = [
    // acción, pedido, admin, ventas, logística
    ['order.create', undefined, true, true, false],
    ['order.view', open, true, true, true],
    ['order.view', delivered, true, true, true],
    ['order.view', voided, true, true, false],
    ['order.edit', open, true, true, false],
    ['order.edit', delivered, true, false, false],
    ['order.pay', open, true, true, false],
    ['order.deliver', open, true, true, true],
    ['order.revertDelivered', delivered, true, true, true],
    ['order.void', open, true, true, false],
    ['reports.view', undefined, true, false, false],
    ['catalog.manage', undefined, true, false, false],
    ['users.manage', undefined, true, false, false],
  ];
  it.each(rows)('%s (%o)', (action, order, a, s, l) => {
    expect(can(admin, action, order, sameDay)).toBe(a);
    expect(can(sales, action, order, sameDay)).toBe(s);
    expect(can(logi, action, order, sameDay)).toBe(l);
  });

  it('revertir exige que el pedido esté entregado para ventas y logística', () => {
    expect(can(sales, 'order.revertDelivered', open, sameDay)).toBe(false);
    expect(can(logi, 'order.revertDelivered', open, sameDay)).toBe(false);
  });
});

describe('isClosed y nextDelivery', () => {
  it('cerrado = pagado + entregado + no anulado', () => {
    expect(isClosed({ ...delivered, payment: 'paid' })).toBe(true);
    expect(isClosed({ ...delivered, payment: 'paid', voidedAt: new Date() })).toBe(false);
    expect(isClosed(delivered)).toBe(false);
  });
  it('avanza la entrega', () => {
    expect(nextDelivery('pending')).toBe('on_the_way');
    expect(nextDelivery('on_the_way')).toBe('delivered');
    expect(nextDelivery('delivered')).toBeNull();
  });
});
