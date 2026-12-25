import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { customers, orders, orderItems, products } from '../../../src/server/db/schema';
import type { Actor } from '../../../src/domain/types';
import type { Db } from '../../../src/server/db/client';
import { createTestDb, insertUser } from '../../helpers/test-db';

let db: Db;
let close: () => Promise<void>;
let seller: Actor;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  seller = await insertUser(db, 'sales');
});
afterAll(() => close());

const customer = (phone: string) => ({
  name: 'Ana',
  phone,
  address: 'Av. Lima 123',
  createdBy: seller.id,
});

async function newCustomer(phone: string) {
  const [c] = await db.insert(customers).values(customer(phone)).returning();
  return c;
}

const orderValues = (customerId: string, overrides: Record<string, unknown> = {}) => ({
  deliveryDate: '2026-12-24',
  customerId,
  deliveryAddress: 'Av. Lima 123',
  paymentMethod: 'yape',
  createdBy: seller.id,
  total: 5000,
  ...overrides,
});

describe('esquema del panel', () => {
  it('rechaza dos clientes con el mismo teléfono', async () => {
    await newCustomer('+51900000001');
    await expect(newCustomer('+51900000001')).rejects.toThrow();
  });

  it('numera los pedidos 1 y 2', async () => {
    const c = await newCustomer('+51900000002');
    const [a] = await db.insert(orders).values(orderValues(c.id) as never).returning();
    const [b] = await db.insert(orders).values(orderValues(c.id) as never).returning();
    expect(b.number).toBe(a.number + 1);
    const first = await db.execute(sql`select min(number)::int as n from orders`);
    expect((first as unknown as { rows: { n: number }[] }).rows[0].n).toBe(1);
    expect(a.paymentStatus).toBe('pending');
    expect(a.deliveryStatus).toBe('pending');
  });

  it('rechaza un método de pago inválido', async () => {
    const c = await newCustomer('+51900000003');
    await expect(
      db.insert(orders).values(orderValues(c.id, { paymentMethod: 'bitcoin' }) as never),
    ).rejects.toThrow();
  });

  it('rechaza líneas con qty 0', async () => {
    const c = await newCustomer('+51900000004');
    const [o] = await db.insert(orders).values(orderValues(c.id) as never).returning();
    await db.insert(products).values({
      id: 'p1', name: 'Clásico', kind: 'flavor', price: 1000, visible: true, sort: 1,
    });
    await expect(
      db.insert(orderItems).values({
        orderId: o.id, productId: 'p1', productName: 'Clásico', kind: 'flavor',
        qty: 0, listUnitPrice: 1000, unitPrice: 1000, sort: 0,
      }),
    ).rejects.toThrow();
  });
});
