import ExcelJS from 'exceljs';
import { and, asc, eq, gte, lt } from 'drizzle-orm';
import { limaRange } from '../../domain/time';
import type { Actor } from '../../domain/types';
import type { Db } from '../db/client';
import {
  customers,
  orderItemFlavors,
  orderItemOptions,
  orderItems,
  orders,
  user,
} from '../db/schema';
import { assertCanReport, validateRange } from './service';

const MONEY_FMT = '"S/ "#,##0.00';
const DATE_FMT = 'dd/mm/yyyy';
const DATETIME_FMT = 'dd/mm/yyyy hh:mm';

const PAYMENT_LABEL: Record<string, string> = {
  yape: 'Yape',
  plin: 'Plin',
  rappi: 'Rappi',
  cash: 'Efectivo',
  transfer: 'Transferencia',
};
const PAY_STATUS_LABEL: Record<string, string> = { pending: 'Pendiente', paid: 'Pagado' };
const DELIVERY_LABEL: Record<string, string> = {
  pending: 'Pendiente',
  on_the_way: 'En camino',
  delivered: 'Entregado',
};
const KIND_LABEL: Record<string, string> = { flavor: 'Sabor', custom_roll: 'Rol armado', box: 'Caja' };

const soles = (cents: number) => cents / 100;

// Excel no guarda zonas horarias: se escribe la hora de pared de Lima (UTC−5) como si fuera UTC.
const limaWallClock = (d: Date) => new Date(d.getTime() - 5 * 60 * 60 * 1000);
// `date` de Postgres ('YYYY-MM-DD') como fecha de Excel a medianoche UTC.
const dateOnly = (s: string) => new Date(`${s}T00:00:00Z`);

export async function buildWorkbook(
  db: Db,
  actor: Actor,
  range: { from: string; to: string },
): Promise<Buffer> {
  assertCanReport(actor);
  validateRange(range);
  const { start, end } = limaRange(range.from, range.to);

  const orderRows = await db
    .select({
      id: orders.id,
      number: orders.number,
      createdAt: orders.createdAt,
      deliveryDate: orders.deliveryDate,
      customerName: customers.name,
      phone: customers.phone,
      dni: customers.dni,
      address: orders.deliveryAddress,
      comment: orders.comment,
      paymentMethod: orders.paymentMethod,
      paymentStatus: orders.paymentStatus,
      deliveryStatus: orders.deliveryStatus,
      voidedAt: orders.voidedAt,
      voidReason: orders.voidReason,
      total: orders.total,
      seller: user.name,
    })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .innerJoin(user, eq(user.id, orders.createdBy))
    .where(and(gte(orders.createdAt, start), lt(orders.createdAt, end)))
    .orderBy(asc(orders.number));

  const itemRows = await db
    .select({
      id: orderItems.id,
      orderId: orderItems.orderId,
      productName: orderItems.productName,
      kind: orderItems.kind,
      qty: orderItems.qty,
      listUnitPrice: orderItems.listUnitPrice,
      unitPrice: orderItems.unitPrice,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(gte(orders.createdAt, start), lt(orders.createdAt, end)))
    .orderBy(asc(orders.number), asc(orderItems.sort));

  const optionRows = await db
    .select({ itemId: orderItemOptions.itemId, name: orderItemOptions.name })
    .from(orderItemOptions)
    .innerJoin(orderItems, eq(orderItems.id, orderItemOptions.itemId))
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(gte(orders.createdAt, start), lt(orders.createdAt, end)));
  const flavorRows = await db
    .select({ itemId: orderItemFlavors.itemId, name: orderItemFlavors.name, qty: orderItemFlavors.qty })
    .from(orderItemFlavors)
    .innerJoin(orderItems, eq(orderItems.id, orderItemFlavors.itemId))
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(gte(orders.createdAt, start), lt(orders.createdAt, end)));

  const detailOf = new Map<string, string>();
  for (const o of optionRows) detailOf.set(o.itemId, [detailOf.get(o.itemId), o.name].filter(Boolean).join(', '));
  for (const f of flavorRows) {
    detailOf.set(f.itemId, [detailOf.get(f.itemId), `${f.qty} ${f.name}`].filter(Boolean).join(', '));
  }

  const itemsByOrder = new Map<string, typeof itemRows>();
  for (const it of itemRows) {
    const list = itemsByOrder.get(it.orderId) ?? [];
    list.push(it);
    itemsByOrder.set(it.orderId, list);
  }
  const orderById = new Map(orderRows.map((o) => [o.id, o]));

  const wb = new ExcelJS.Workbook();

  // ───────── Hoja «Pedidos» ─────────
  const ped = wb.addWorksheet('Pedidos');
  ped.columns = [
    { header: 'N° pedido', width: 11 },
    { header: 'Fecha del pedido', width: 18 },
    { header: 'Fecha de entrega', width: 16 },
    { header: 'Cliente', width: 24 },
    { header: 'Teléfono', width: 14 },
    { header: 'DNI', width: 11 },
    { header: 'Dirección', width: 32 },
    { header: 'Comentario', width: 28 },
    { header: 'Productos', width: 40 },
    { header: 'Cantidad', width: 10 },
    { header: 'Total', width: 13 },
    { header: 'Sin IGV', width: 13 },
    { header: 'IGV', width: 12 },
    { header: 'Método de pago', width: 15 },
    { header: 'Pago', width: 12 },
    { header: 'Entrega', width: 12 },
    { header: 'Anulado', width: 9 },
    { header: 'Motivo', width: 26 },
    { header: 'Vendedor', width: 16 },
  ];
  ped.getRow(1).font = { bold: true };
  ped.views = [{ state: 'frozen', ySplit: 1 }];

  for (const o of orderRows) {
    const items = itemsByOrder.get(o.id) ?? [];
    const n = ped.rowCount + 1;
    // Cada fórmula lleva su resultado: los visores del celular no recalculan y sin él mostrarían 0.
    const total = soles(o.total);
    const net = total / 1.18;
    // Los textos de usuario van como valor de cadena (nunca fórmula) para que `=...` quede como texto.
    const row = ped.addRow([
      o.number,
      limaWallClock(o.createdAt),
      dateOnly(o.deliveryDate),
      o.customerName,
      o.phone,
      o.dni ?? '',
      o.address,
      o.comment ?? '',
      items.map((i) => `${i.qty} × ${i.productName}`).join('; '),
      items.reduce((s, i) => s + i.qty, 0),
      total,
      { formula: `K${n}/1.18`, result: net },
      { formula: `K${n}-L${n}`, result: total - net },
      PAYMENT_LABEL[o.paymentMethod] ?? o.paymentMethod,
      PAY_STATUS_LABEL[o.paymentStatus] ?? o.paymentStatus,
      DELIVERY_LABEL[o.deliveryStatus] ?? o.deliveryStatus,
      o.voidedAt ? 'Sí' : 'No',
      o.voidReason ?? '',
      o.seller,
    ]);
    row.getCell(2).numFmt = DATETIME_FMT;
    row.getCell(3).numFmt = DATE_FMT;
    for (const c of [11, 12, 13]) row.getCell(c).numFmt = MONEY_FMT;
  }

  // ───────── Hoja «Detalle» ─────────
  const det = wb.addWorksheet('Detalle');
  det.columns = [
    { header: 'N° pedido', width: 11 },
    { header: 'Fecha del pedido', width: 18 },
    { header: 'Producto', width: 26 },
    { header: 'Tipo', width: 12 },
    { header: 'Opciones o sabores', width: 44 },
    { header: 'Cantidad', width: 10 },
    { header: 'Precio de lista', width: 15 },
    { header: 'Precio cobrado', width: 15 },
    { header: 'Subtotal', width: 13 },
    { header: 'Vendedor', width: 16 },
    { header: 'Anulado', width: 9 },
  ];
  det.getRow(1).font = { bold: true };
  det.views = [{ state: 'frozen', ySplit: 1 }];

  for (const it of itemRows) {
    const o = orderById.get(it.orderId)!;
    const n = det.rowCount + 1;
    const row = det.addRow([
      o.number,
      limaWallClock(o.createdAt),
      it.productName,
      KIND_LABEL[it.kind] ?? it.kind,
      detailOf.get(it.id) ?? '',
      it.qty,
      soles(it.listUnitPrice),
      soles(it.unitPrice),
      { formula: `F${n}*H${n}`, result: it.qty * soles(it.unitPrice) },
      o.seller,
      o.voidedAt ? 'Sí' : 'No',
    ]);
    row.getCell(2).numFmt = DATETIME_FMT;
    for (const c of [7, 8, 9]) row.getCell(c).numFmt = MONEY_FMT;
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
