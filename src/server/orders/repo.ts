import { and, asc, desc, eq, gte, ilike, inArray, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import type { DeliveryStatus, OptionKind, PaymentMethod, PaymentStatus, ProductKind } from '../../domain/types';
import type { Customer } from '../customers/repo';
import type { Db } from '../db/client';
import {
  customers,
  orderEvents,
  orderItemFlavors,
  orderItemOptions,
  orderItems,
  orders,
  user,
} from '../db/schema';

// `tx` es una transacción de Drizzle o la propia base: ambas sirven.
export type Tx = Db;

export interface PricedItem {
  productId: string;
  productName: string;
  kind: ProductKind;
  qty: number;
  listUnitPrice: number;
  unitPrice: number;
  options: { kind: OptionKind; optionId: string; name: string; price: number }[];
  flavors: { productId: string; name: string; qty: number }[];
}

export interface OrderSummary {
  id: string;
  number: number;
  createdAt: Date;
  deliveryDate: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  itemsSummary: string;
  total: number;
  paymentMethod: PaymentMethod;
  payment: PaymentStatus;
  delivery: DeliveryStatus;
  deliveredAt: Date | null;
  voidedAt: Date | null;
  createdBy: string;
  createdByName: string;
}

export interface OrderEventRow {
  id: string;
  at: Date;
  type: string;
  actorId: string;
  actorName: string;
  before: unknown;
  after: unknown;
}

export interface OrderDetail extends OrderSummary {
  items: PricedItem[];
  events: OrderEventRow[];
  customer: Customer;
  comment: string | null;
  voidReason: string | null;
  voidedBy: string | null;
}

export interface OrderQuery {
  deliveryFrom?: string;
  deliveryTo?: string;
  /**
   * R20 («Desde hoy»): entrega desde este día (YYYY-MM-DD, Lima) O pedidos abiertos de antes:
   * no anulados y con pago pendiente o sin entregar. Se suma (AND) a los demás filtros.
   */
  openOrFrom?: string;
  payment?: PaymentStatus;
  delivery?: DeliveryStatus;
  createdBy?: string;
  search?: string;
  includeVoided?: boolean;
  logisticsToday?: string;
}

export interface NewOrderRow {
  // El servicio lo fija con su `now` para que «hoy» en Lima sea el mismo reloj que el de los eventos.
  createdAt?: Date;
  deliveredAt?: Date | null;
  deliveryDate: string;
  customerId: string;
  deliveryAddress: string;
  comment: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  deliveryStatus?: DeliveryStatus;
  createdBy: string;
  total: number;
}

export type OrderPatch = Partial<
  Pick<
    typeof orders.$inferInsert,
    | 'deliveryDate'
    | 'deliveryAddress'
    | 'comment'
    | 'paymentMethod'
    | 'paymentStatus'
    | 'deliveryStatus'
    | 'deliveredAt'
    | 'voidedAt'
    | 'voidReason'
    | 'voidedBy'
    | 'total'
    | 'customerId'
  >
>;

async function writeItems(tx: Tx, orderId: string, items: PricedItem[]): Promise<void> {
  for (const [i, it] of items.entries()) {
    const [row] = await tx
      .insert(orderItems)
      .values({
        orderId,
        productId: it.productId,
        productName: it.productName,
        kind: it.kind,
        qty: it.qty,
        listUnitPrice: it.listUnitPrice,
        unitPrice: it.unitPrice,
        sort: i,
      })
      .returning({ id: orderItems.id });
    const itemId = row!.id;
    if (it.options.length) {
      await tx.insert(orderItemOptions).values(
        it.options.map((o) => ({ itemId, kind: o.kind, optionId: o.optionId, name: o.name, price: o.price })),
      );
    }
    if (it.flavors.length) {
      await tx.insert(orderItemFlavors).values(
        it.flavors.map((f) => ({ itemId, productId: f.productId, name: f.name, qty: f.qty })),
      );
    }
  }
}

export async function insertOrder(
  tx: Tx,
  row: NewOrderRow,
  items: PricedItem[],
): Promise<{ id: string; number: number }> {
  const [o] = await tx.insert(orders).values(row).returning({ id: orders.id, number: orders.number });
  await writeItems(tx, o!.id, items);
  return o!;
}

// Reemplaza todas las líneas del pedido (la edición reescribe el detalle completo).
export async function replaceItems(tx: Tx, orderId: string, items: PricedItem[]): Promise<void> {
  const old = await tx.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.orderId, orderId));
  const ids = old.map((r) => r.id);
  if (ids.length) {
    await tx.delete(orderItemOptions).where(inArray(orderItemOptions.itemId, ids));
    await tx.delete(orderItemFlavors).where(inArray(orderItemFlavors.itemId, ids));
    await tx.delete(orderItems).where(eq(orderItems.orderId, orderId));
  }
  await writeItems(tx, orderId, items);
}

// Bloquea la fila del pedido hasta que termine la transacción: dos toques a la vez
// se atienden uno tras otro y el segundo ve el estado que dejó el primero.
export async function lockOrder(tx: Tx, id: string): Promise<boolean> {
  const rows = await tx.select({ id: orders.id }).from(orders).where(eq(orders.id, id)).for('update');
  return rows.length > 0;
}

// Pedidos no anulados que registró `createdBy` en [start, end).
export async function salesBetween(
  db: Db,
  f: { createdBy: string; start: Date; end: Date },
): Promise<{ count: number; total: number }> {
  const [row] = await db
    .select({
      count: sql<number>`count(*)::int`,
      total: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
    })
    .from(orders)
    .where(
      and(
        eq(orders.createdBy, f.createdBy),
        isNull(orders.voidedAt),
        gte(orders.createdAt, f.start),
        lt(orders.createdAt, f.end),
      ),
    );
  return { count: row?.count ?? 0, total: row?.total ?? 0 };
}

export async function updateOrder(tx: Tx, id: string, patch: OrderPatch): Promise<void> {
  await tx.update(orders).set(patch).where(eq(orders.id, id));
}

export async function insertEvent(
  tx: Tx,
  e: { orderId: string; actorId: string; type: string; before: unknown; after: unknown; at: Date },
): Promise<void> {
  await tx.insert(orderEvents).values({
    orderId: e.orderId,
    actorId: e.actorId,
    type: e.type,
    before: e.before ?? null,
    after: e.after ?? null,
    at: e.at,
  });
}

// «2× Clásico, 1× Rol armado, 1× Caja de 24 mini roles»
function summarize(items: { productName: string; qty: number }[]): string {
  return items.map((i) => `${i.qty}× ${i.productName}`).join(', ');
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

const summaryColumns = {
  id: orders.id,
  number: orders.number,
  createdAt: orders.createdAt,
  deliveryDate: orders.deliveryDate,
  customerName: customers.name,
  customerPhone: customers.phone,
  deliveryAddress: orders.deliveryAddress,
  total: orders.total,
  paymentMethod: orders.paymentMethod,
  payment: orders.paymentStatus,
  delivery: orders.deliveryStatus,
  deliveredAt: orders.deliveredAt,
  voidedAt: orders.voidedAt,
  createdBy: orders.createdBy,
  createdByName: user.name,
};

type SummaryRow = Omit<OrderSummary, 'itemsSummary'>;

function baseSelect(db: Db) {
  return db
    .select(summaryColumns)
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .innerJoin(user, eq(user.id, orders.createdBy));
}

async function withSummaries(db: Db, rows: SummaryRow[]): Promise<OrderSummary[]> {
  if (!rows.length) return [];
  const items = await db
    .select({
      orderId: orderItems.orderId,
      productName: orderItems.productName,
      qty: orderItems.qty,
    })
    .from(orderItems)
    .where(inArray(orderItems.orderId, rows.map((r) => r.id)))
    .orderBy(asc(orderItems.sort));
  const byOrder = new Map<string, { productName: string; qty: number }[]>();
  for (const it of items) {
    const list = byOrder.get(it.orderId) ?? [];
    list.push(it);
    byOrder.set(it.orderId, list);
  }
  return rows.map((r) => ({ ...r, itemsSummary: summarize(byOrder.get(r.id) ?? []) }));
}

export async function listOrders(db: Db, f: OrderQuery): Promise<OrderSummary[]> {
  const conds: (SQL | undefined)[] = [];
  if (f.deliveryFrom) conds.push(sql`${orders.deliveryDate} >= ${f.deliveryFrom}`);
  if (f.deliveryTo) conds.push(sql`${orders.deliveryDate} <= ${f.deliveryTo}`);
  if (f.openOrFrom) {
    conds.push(
      or(
        sql`${orders.deliveryDate} >= ${f.openOrFrom}`,
        and(
          sql`${orders.voidedAt} is null`,
          or(eq(orders.paymentStatus, 'pending'), ne(orders.deliveryStatus, 'delivered')),
        ),
      ),
    );
  }
  if (f.payment) conds.push(eq(orders.paymentStatus, f.payment));
  if (f.delivery) conds.push(eq(orders.deliveryStatus, f.delivery));
  if (f.createdBy) conds.push(eq(orders.createdBy, f.createdBy));
  if (!f.includeVoided || f.logisticsToday) conds.push(sql`${orders.voidedAt} is null`);
  if (f.logisticsToday) {
    // Pendientes o en camino, o entregados hoy (hora de Lima): así logística corrige un error del día.
    conds.push(
      or(
        ne(orders.deliveryStatus, 'delivered'),
        sql`(${orders.deliveredAt} at time zone 'America/Lima')::date = ${f.logisticsToday}::date`,
      ),
    );
  }
  const text = f.search?.trim();
  if (text) {
    const digits = text.replace(/\D/g, '');
    conds.push(
      or(
        ilike(customers.name, `%${escapeLike(text)}%`),
        digits ? ilike(customers.phone, `%${digits}%`) : undefined,
      ),
    );
  }
  const rows = await baseSelect(db)
    .where(and(...conds))
    .orderBy(asc(orders.deliveryDate), desc(orders.number));
  return withSummaries(db, rows as SummaryRow[]);
}

async function loadDetail(db: Db, where: SQL): Promise<OrderDetail | null> {
  const [row] = await baseSelect(db).where(where).limit(1);
  if (!row) return null;
  const [summary] = await withSummaries(db, [row as SummaryRow]);
  const [extra] = await db
    .select({ comment: orders.comment, voidReason: orders.voidReason, voidedBy: orders.voidedBy, customerId: orders.customerId })
    .from(orders)
    .where(eq(orders.id, row.id));
  const [customer] = await db.select().from(customers).where(eq(customers.id, extra!.customerId));

  const itemRows = await db
    .select()
    .from(orderItems)
    .where(eq(orderItems.orderId, row.id))
    .orderBy(asc(orderItems.sort));
  const ids = itemRows.map((i) => i.id);
  const opts = ids.length ? await db.select().from(orderItemOptions).where(inArray(orderItemOptions.itemId, ids)) : [];
  const flv = ids.length ? await db.select().from(orderItemFlavors).where(inArray(orderItemFlavors.itemId, ids)) : [];
  const items: PricedItem[] = itemRows.map((i) => ({
    productId: i.productId,
    productName: i.productName,
    kind: i.kind as ProductKind,
    qty: i.qty,
    listUnitPrice: i.listUnitPrice,
    unitPrice: i.unitPrice,
    options: opts
      .filter((o) => o.itemId === i.id)
      .map((o) => ({ kind: o.kind as OptionKind, optionId: o.optionId, name: o.name, price: o.price })),
    flavors: flv.filter((f) => f.itemId === i.id).map((f) => ({ productId: f.productId, name: f.name, qty: f.qty })),
  }));

  const events = await db
    .select({
      id: orderEvents.id,
      at: orderEvents.at,
      type: orderEvents.type,
      actorId: orderEvents.actorId,
      actorName: user.name,
      before: orderEvents.before,
      after: orderEvents.after,
    })
    .from(orderEvents)
    .innerJoin(user, eq(user.id, orderEvents.actorId))
    .where(eq(orderEvents.orderId, row.id))
    .orderBy(asc(orderEvents.at));

  return {
    ...summary!,
    items,
    events,
    customer: customer!,
    comment: extra!.comment,
    voidReason: extra!.voidReason,
    voidedBy: extra!.voidedBy,
  };
}

export function findOrderById(db: Db, id: string): Promise<OrderDetail | null> {
  return loadDetail(db, eq(orders.id, id));
}

export function findOrderByNumber(db: Db, number: number): Promise<OrderDetail | null> {
  return loadDetail(db, eq(orders.number, number));
}
