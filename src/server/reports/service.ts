import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { can } from '../../domain/permissions';
import { exceedsYears, limaRange, RANGE_TOO_LONG } from '../../domain/time';
import type { Actor, OptionKind, PaymentMethod } from '../../domain/types';
import type { Db } from '../db/client';
import { orderItemFlavors, orderItemOptions, orderItems, orders, user } from '../db/schema';
import { DomainError } from '../errors';

export interface Report {
  totals: {
    sold: number;
    orders: number;
    closed: number;
    toCollect: number;
    toDeliver: number;
    voidedCount: number;
    voidedAmount: number;
  };
  byDay: { day: string; orders: number; total: number }[];
  bySeller: { userId: string; name: string; orders: number; total: number }[];
  byPayment: { method: PaymentMethod; orders: number; total: number }[];
  topProducts: { productId: string; name: string; units: number; revenue: number }[];
  boxFlavors: { productId: string; name: string; minis: number }[];
  topOptions: { kind: OptionKind; optionId: string; name: string; units: number }[];
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function isRealDay(s: unknown): s is string {
  if (typeof s !== 'string' || !DAY_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Valida el rango antes de cualquier SQL: una cadena mala en `::date` sería un error crudo.
export function validateRange(range: { from: string; to: string }): void {
  if (!isRealDay(range?.from) || !isRealDay(range?.to)) {
    throw new DomainError('INVALID', 'El rango de fechas no es válido');
  }
  if (range.from > range.to) throw new DomainError('INVALID', 'La fecha inicial es posterior a la final');
  if (exceedsYears(range.from, range.to)) throw new DomainError('INVALID', RANGE_TOO_LONG);
}

export function assertCanReport(actor: Actor): void {
  if (!can(actor, 'reports.view')) throw new DomainError('FORBIDDEN', 'No tienes permiso para ver reportes');
}

function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY_MS) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

export async function getReport(db: Db, actor: Actor, range: { from: string; to: string }): Promise<Report> {
  assertCanReport(actor);
  validateRange(range);
  const { start, end } = limaRange(range.from, range.to);
  const inRange = and(gte(orders.createdAt, start), lt(orders.createdAt, end));
  const active = and(inRange, isNull(orders.voidedAt));

  const [t] = await db
    .select({
      sold: sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.voidedAt} is null), 0)::int`,
      orders: sql<number>`count(*) filter (where ${orders.voidedAt} is null)::int`,
      closed: sql<number>`count(*) filter (where ${orders.voidedAt} is null and ${orders.paymentStatus} = 'paid' and ${orders.deliveryStatus} = 'delivered')::int`,
      toCollect: sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.voidedAt} is null and ${orders.paymentStatus} = 'pending'), 0)::int`,
      toDeliver: sql<number>`count(*) filter (where ${orders.voidedAt} is null and ${orders.deliveryStatus} <> 'delivered')::int`,
      voidedCount: sql<number>`count(*) filter (where ${orders.voidedAt} is not null)::int`,
      voidedAmount: sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.voidedAt} is not null), 0)::int`,
    })
    .from(orders)
    .where(inRange);

  const limaDayExpr = sql<string>`to_char((${orders.createdAt} at time zone 'America/Lima')::date, 'YYYY-MM-DD')`;
  const dayRows = await db
    .select({
      day: limaDayExpr,
      orders: sql<number>`count(*)::int`,
      total: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
    })
    .from(orders)
    .where(active)
    .groupBy(limaDayExpr);
  const dayMap = new Map(dayRows.map((r) => [r.day, r]));
  const byDay = daysBetween(range.from, range.to).map((day) => ({
    day,
    orders: dayMap.get(day)?.orders ?? 0,
    total: dayMap.get(day)?.total ?? 0,
  }));

  const bySeller = await db
    .select({
      userId: orders.createdBy,
      name: user.name,
      orders: sql<number>`count(*)::int`,
      total: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
    })
    .from(orders)
    .innerJoin(user, eq(user.id, orders.createdBy))
    .where(active)
    .groupBy(orders.createdBy, user.name)
    .orderBy(sql`sum(${orders.total}) desc`, user.name);

  const byPayment = (await db
    .select({
      method: orders.paymentMethod,
      orders: sql<number>`count(*)::int`,
      total: sql<number>`coalesce(sum(${orders.total}), 0)::int`,
    })
    .from(orders)
    .where(active)
    .groupBy(orders.paymentMethod)
    .orderBy(sql`sum(${orders.total}) desc`)) as Report['byPayment'];

  const topProducts = await db
    .select({
      productId: orderItems.productId,
      name: sql<string>`max(${orderItems.productName})`,
      units: sql<number>`sum(${orderItems.qty})::int`,
      revenue: sql<number>`sum(${orderItems.qty} * ${orderItems.unitPrice})::int`,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(active)
    .groupBy(orderItems.productId)
    .orderBy(sql`sum(${orderItems.qty}) desc`, orderItems.productId);

  // Minis por sabor: lo que lleva cada caja por la cantidad de cajas del renglón.
  const boxFlavors = await db
    .select({
      productId: orderItemFlavors.productId,
      name: sql<string>`max(${orderItemFlavors.name})`,
      minis: sql<number>`sum(${orderItemFlavors.qty} * ${orderItems.qty})::int`,
    })
    .from(orderItemFlavors)
    .innerJoin(orderItems, eq(orderItems.id, orderItemFlavors.itemId))
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(active)
    .groupBy(orderItemFlavors.productId)
    .orderBy(sql`sum(${orderItemFlavors.qty} * ${orderItems.qty}) desc`, orderItemFlavors.productId);

  const topOptions = (await db
    .select({
      kind: orderItemOptions.kind,
      optionId: orderItemOptions.optionId,
      name: sql<string>`max(${orderItemOptions.name})`,
      units: sql<number>`sum(${orderItems.qty})::int`,
    })
    .from(orderItemOptions)
    .innerJoin(orderItems, eq(orderItems.id, orderItemOptions.itemId))
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(active)
    .groupBy(orderItemOptions.kind, orderItemOptions.optionId)
    .orderBy(sql`sum(${orderItems.qty}) desc`, orderItemOptions.optionId)) as Report['topOptions'];

  return {
    totals: t ?? { sold: 0, orders: 0, closed: 0, toCollect: 0, toDeliver: 0, voidedCount: 0, voidedAmount: 0 },
    byDay,
    bySeller,
    byPayment,
    topProducts,
    boxFlavors,
    topOptions,
  };
}
