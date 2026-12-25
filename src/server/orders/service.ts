import { can } from '../../domain/permissions';
import { isValidDni, normalizePhone } from '../../domain/phone';
import { lineListUnitPrice, orderTotal, validateLine } from '../../domain/pricing';
import { limaDay, limaRange } from '../../domain/time';
import type {
  Actor,
  DeliveryStatus,
  LineInput,
  OrderState,
  PanelCatalog,
  PaymentMethod,
  PaymentStatus,
} from '../../domain/types';
import { getPanelCatalog } from '../catalog/service';
import { countOrdersOf, findCustomerByPhone, upsertCustomer, type Customer } from '../customers/repo';
import type { Db } from '../db/client';
import { DomainError } from '../errors';
import {
  findOrderById,
  findOrderByNumber,
  insertEvent,
  insertOrder,
  listOrders,
  lockOrder,
  replaceItems,
  salesBetween,
  updateOrder,
  type OrderDetail,
  type OrderQuery,
  type OrderSummary,
  type PricedItem,
} from './repo';

/*
 * Orden de las revisiones en las acciones sobre un pedido que ya existe
 * (editar, pagar, cambiar la entrega, anular). Es el mismo en todas:
 *
 *   1. Rol: si el rol nunca puede hacer la acción → FORBIDDEN (logística pagando).
 *   2. Argumentos simples (estado pedido, motivo) → INVALID.
 *   3. El pedido existe → NOT_FOUND. Se bloquea su fila hasta el final de la transacción.
 *   4. Anulado → CONFLICT «El pedido #N está anulado», para todos los roles.
 *   5. Permiso según el estado del pedido (ventas editando un entregado, regresar
 *      un entregado otro día, logística con un pedido que no ve) → FORBIDDEN.
 *   6. Datos del pedido (cliente, líneas, fecha) → INVALID (solo al editar).
 *   7. Mismo estado que ya tiene → se devuelve el pedido sin evento nuevo.
 *   8. Escritura y evento en `order_events`, en la misma transacción.
 */

export interface CreateOrderInput {
  customer: { phone: string; name: string; dni?: string | null; note?: string | null };
  saveAddress: boolean;
  deliveryDate: string;
  deliveryAddress: string;
  comment?: string | null;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  lines: LineInput[];
}

// El estado de pago no se edita aquí: cambia con setPayment para que tenga su propio evento.
export type EditOrderInput = Omit<CreateOrderInput, 'paymentStatus'>;

const PAYMENT_METHODS: PaymentMethod[] = ['yape', 'plin', 'rappi', 'cash', 'transfer'];
const PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'paid'];
const DELIVERY_STATUSES: DeliveryStatus[] = ['pending', 'on_the_way', 'delivered'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_VOID_REASON = 3;

function forbidden(what: string): never {
  throw new DomainError('FORBIDDEN', `No tienes permiso para ${what}`);
}

function invalid(message: string): never {
  throw new DomainError('INVALID', message);
}

function stateOf(o: OrderSummary): OrderState {
  return {
    payment: o.payment,
    delivery: o.delivery,
    deliveredAt: o.deliveredAt,
    voidedAt: o.voidedAt,
    createdBy: o.createdBy,
  };
}

function toSummary(d: OrderDetail): OrderSummary {
  const { items: _i, events: _e, customer: _c, comment: _m, voidReason: _r, voidedBy: _v, ...summary } = d;
  return summary;
}

// Lo que logística ve (spec §3 y Review Focus 1): no anulados que faltan entregar,
// más los entregados hoy en Lima, para que pueda corregir un «entregado» del día.
function visibleToLogistics(o: OrderSummary, now: Date): boolean {
  if (o.voidedAt !== null) return false;
  if (o.delivery !== 'delivered') return true;
  return o.deliveredAt !== null && limaDay(o.deliveredAt) === limaDay(now);
}

function assertNotVoided(o: OrderSummary): void {
  if (o.voidedAt !== null) throw new DomainError('CONFLICT', `El pedido #${o.number} está anulado`);
}

// Pasos 3 y 4: bloquea la fila, lee el pedido y rechaza los anulados.
async function loadForWrite(tx: Db, orderId: string): Promise<OrderDetail> {
  if (!UUID_RE.test(orderId) || !(await lockOrder(tx, orderId))) {
    throw new DomainError('NOT_FOUND', 'El pedido no existe');
  }
  const order = (await findOrderById(tx, orderId))!;
  assertNotVoided(order);
  return order;
}

function optionalText(v: string | null | undefined): string | null {
  const clean = typeof v === 'string' ? v.trim() : '';
  return clean ? clean : null;
}

// Tres estados para dni y nota del cliente: undefined = conservar lo guardado,
// '' o null = borrar, un valor = reemplazar.
function keepOrText(v: string | null | undefined): string | null | undefined {
  return v === undefined ? undefined : optionalText(v);
}

function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Forma mínima de una línea: lo que llega por HTTP puede venir incompleto.
function hasLineShape(l: unknown): l is LineInput {
  if (!l || typeof l !== 'object') return false;
  const line = l as Record<string, unknown>;
  if (typeof line.productId !== 'string') return false;
  if (line.kind === 'flavor') return true;
  if (line.kind === 'custom_roll') {
    return typeof line.fillingId === 'string' && typeof line.coverId === 'string' && Array.isArray(line.toppingIds);
  }
  if (line.kind === 'box') {
    return Array.isArray(line.flavors) && line.flavors.every((f) => f && typeof f === 'object');
  }
  return false;
}

// Precio de lista calculado aquí con el catálogo visible; `unitPrice` del cliente
// solo cambia el precio cobrado.
function priceLine(line: LineInput, cat: PanelCatalog): PricedItem {
  const product = cat.products.find((p) => p.id === line.productId)!;
  const listUnitPrice = lineListUnitPrice(line, cat);
  const option = (kind: 'filling' | 'cover' | 'topping', id: string) => {
    const o = cat.options.find((x) => x.kind === kind && x.id === id)!;
    return { kind, optionId: o.id, name: o.name, price: o.price };
  };
  return {
    productId: product.id,
    productName: product.name,
    kind: product.kind,
    qty: line.qty,
    listUnitPrice,
    unitPrice: line.unitPrice ?? listUnitPrice,
    options:
      line.kind === 'custom_roll'
        ? [option('filling', line.fillingId), option('cover', line.coverId), ...line.toppingIds.map((id) => option('topping', id))]
        : [],
    flavors:
      line.kind === 'box'
        ? line.flavors.map((f) => ({
            productId: f.productId,
            name: cat.products.find((p) => p.id === f.productId)!.name,
            qty: f.qty,
          }))
        : [],
  };
}

// Llave de una línea para reconocerla entre las del pedido guardado: producto,
// opciones (toppings sin orden) y, en las cajas, sabores con su cantidad.
function lineKey(kind: string, productId: string, options: string[], flavors: string[]): string {
  return [kind, productId, options.join(','), [...flavors].sort().join(',')].join('|');
}

function inputKey(line: LineInput): string {
  if (line.kind === 'custom_roll') {
    const opts = [`filling:${line.fillingId}`, `cover:${line.coverId}`, ...[...line.toppingIds].sort().map((id) => `topping:${id}`)];
    return lineKey(line.kind, line.productId, opts, []);
  }
  if (line.kind === 'box') {
    return lineKey(line.kind, line.productId, [], line.flavors.map((f) => `${f.productId}:${f.qty}`));
  }
  return lineKey(line.kind, line.productId, [], []);
}

function storedKey(item: PricedItem): string {
  const by = (k: string) => item.options.filter((o) => o.kind === k).map((o) => `${k}:${o.optionId}`);
  const opts = [...by('filling'), ...by('cover'), ...by('topping').sort()];
  return lineKey(item.kind, item.productId, opts, item.flavors.map((f) => `${f.productId}:${f.qty}`));
}

// Catálogo completo con todo marcado visible: valida las líneas que ya estaban en
// el pedido aunque su producto u opción se haya ocultado después de la venta.
function allVisible(cat: PanelCatalog): PanelCatalog {
  return {
    ...cat,
    products: cat.products.map((p) => ({ ...p, visible: true })),
    options: cat.options.map((o) => ({ ...o, visible: true })),
  };
}

interface ParsedOrder {
  customer: { phone: string; name: string; dni?: string | null; note?: string | null };
  deliveryDate: string;
  deliveryAddress: string;
  comment: string | null;
  paymentMethod: PaymentMethod;
  items: PricedItem[];
  total: number;
}

// Valida y normaliza los datos de un pedido nuevo o editado. Las líneas nuevas o
// cambiadas solo pueden usar productos y opciones visibles y toman el precio de
// lista actual. Al editar, una línea que coincide con un ítem guardado (`existing`)
// conserva su precio de lista y su precio cobrado (salvo que llegue otro
// `unitPrice`) y se valida contra el catálogo completo, ocultos incluidos.
async function parseOrder(db: Db, input: EditOrderInput, existing: PricedItem[] = []): Promise<ParsedOrder> {
  const c = input.customer ?? ({} as CreateOrderInput['customer']);
  const phone = typeof c.phone === 'string' ? normalizePhone(c.phone) : null;
  if (!phone) invalid('El teléfono debe tener 9 dígitos');
  const name = typeof c.name === 'string' ? c.name.trim() : '';
  if (!name) invalid('El nombre del cliente no puede estar vacío');
  const dni = keepOrText(c.dni);
  if (typeof dni === 'string' && !isValidDni(dni)) invalid('El DNI tiene 8 dígitos');

  if (!isIsoDate(input.deliveryDate)) invalid('La fecha de entrega no es válida');
  const deliveryAddress = typeof input.deliveryAddress === 'string' ? input.deliveryAddress.trim() : '';
  if (!deliveryAddress) invalid('La dirección de entrega no puede estar vacía');
  if (!PAYMENT_METHODS.includes(input.paymentMethod)) invalid('Método de pago no válido');

  if (!Array.isArray(input.lines) || input.lines.length === 0) invalid('El pedido no tiene productos');
  const cat = await getPanelCatalog(db);
  const full = existing.length ? allVisible(await getPanelCatalog(db, { includeHidden: true })) : cat;
  // Cada ítem guardado se puede reconocer una sola vez.
  const pool = existing.map((item) => ({ item, key: storedKey(item), used: false }));
  const items = input.lines.map((line) => {
    if (!hasLineShape(line)) invalid('Producto desconocido');
    const key = inputKey(line);
    const match = pool.find((p) => !p.used && p.key === key);
    if (match) {
      const error = validateLine(line, full);
      if (error) invalid(error);
      match.used = true;
      return { ...match.item, qty: line.qty, unitPrice: line.unitPrice ?? match.item.unitPrice };
    }
    const error = validateLine(line, cat);
    if (error) invalid(error);
    return priceLine(line, cat);
  });

  return {
    customer: { phone, name, dni, note: keepOrText(c.note) },
    deliveryDate: input.deliveryDate,
    deliveryAddress,
    comment: optionalText(input.comment),
    paymentMethod: input.paymentMethod,
    items,
    total: orderTotal(items),
  };
}

// Un cliente nuevo toma la dirección del pedido; uno existente solo si saveAddress.
function saveCustomer(tx: Db, actor: Actor, p: ParsedOrder, saveAddress: boolean): Promise<Customer> {
  return upsertCustomer(
    tx,
    { ...p.customer, address: p.deliveryAddress, createdBy: actor.id },
    { saveAddress: saveAddress === true },
  );
}

// Foto pequeña de los campos editables, para el antes y después del evento «edited».
// R22: `items` guarda lo cobrado por línea, porque replaceItems borra las filas viejas;
// `itemsSummary` es el resumen que muestra el historial.
function editSnapshot(d: OrderDetail) {
  return {
    customerName: d.customerName,
    customerPhone: d.customerPhone,
    deliveryDate: d.deliveryDate,
    deliveryAddress: d.deliveryAddress,
    comment: d.comment,
    paymentMethod: d.paymentMethod,
    itemsSummary: d.itemsSummary,
    items: d.items.map((it) => ({
      productId: it.productId,
      name: it.productName,
      kind: it.kind,
      qty: it.qty,
      listUnitPrice: it.listUnitPrice,
      unitPrice: it.unitPrice,
    })),
    total: d.total,
  };
}

export async function createOrder(
  db: Db,
  actor: Actor,
  input: CreateOrderInput,
  now: Date = new Date(),
): Promise<{ id: string; number: number; total: number }> {
  if (!can(actor, 'order.create')) forbidden('registrar pedidos');
  if (!PAYMENT_STATUSES.includes(input.paymentStatus)) invalid('Estado de pago no válido');
  const parsed = await parseOrder(db, input);

  return db.transaction(async (tx) => {
    const customer = await saveCustomer(tx, actor, parsed, input.saveAddress);
    const { id, number } = await insertOrder(
      tx,
      {
        createdAt: now,
        deliveryDate: parsed.deliveryDate,
        customerId: customer.id,
        deliveryAddress: parsed.deliveryAddress,
        comment: parsed.comment,
        paymentMethod: parsed.paymentMethod,
        paymentStatus: input.paymentStatus,
        createdBy: actor.id,
        total: parsed.total,
      },
      parsed.items,
    );
    await insertEvent(tx, {
      orderId: id,
      actorId: actor.id,
      type: 'created',
      before: null,
      after: { number, total: parsed.total },
      at: now,
    });
    return { id, number, total: parsed.total };
  });
}

export async function editOrder(
  db: Db,
  actor: Actor,
  orderId: string,
  input: EditOrderInput,
  now: Date = new Date(),
): Promise<OrderDetail> {
  if (!can(actor, 'order.edit')) forbidden('editar pedidos');

  return db.transaction(async (tx) => {
    const order = await loadForWrite(tx, orderId);
    if (!can(actor, 'order.edit', stateOf(order), now)) forbidden('editar un pedido entregado');
    const parsed = await parseOrder(tx, input, order.items);

    const customer = await saveCustomer(tx, actor, parsed, input.saveAddress);
    await replaceItems(tx, orderId, parsed.items);
    await updateOrder(tx, orderId, {
      customerId: customer.id,
      deliveryDate: parsed.deliveryDate,
      deliveryAddress: parsed.deliveryAddress,
      comment: parsed.comment,
      paymentMethod: parsed.paymentMethod,
      total: parsed.total,
    });
    const updated = (await findOrderById(tx, orderId))!;
    const before = editSnapshot(order);
    const after = editSnapshot(updated);
    // Guardar sin cambios no deja un evento vacío.
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      await insertEvent(tx, { orderId, actorId: actor.id, type: 'edited', before, after, at: now });
      return (await findOrderById(tx, orderId))!;
    }
    return updated;
  });
}

export async function setPayment(
  db: Db,
  actor: Actor,
  orderId: string,
  status: PaymentStatus,
  now: Date = new Date(),
): Promise<OrderSummary> {
  if (!can(actor, 'order.pay')) forbidden('marcar el pago');
  if (!PAYMENT_STATUSES.includes(status)) invalid('Estado de pago no válido');

  return db.transaction(async (tx) => {
    const order = await loadForWrite(tx, orderId);
    if (order.payment === status) return toSummary(order);
    await updateOrder(tx, orderId, { paymentStatus: status });
    await insertEvent(tx, {
      orderId,
      actorId: actor.id,
      type: 'payment',
      before: { payment: order.payment },
      after: { payment: status },
      at: now,
    });
    return toSummary((await findOrderById(tx, orderId))!);
  });
}

export async function setDelivery(
  db: Db,
  actor: Actor,
  orderId: string,
  status: DeliveryStatus,
  now: Date = new Date(),
): Promise<OrderSummary> {
  if (!can(actor, 'order.deliver')) forbidden('cambiar la entrega');
  if (!DELIVERY_STATUSES.includes(status)) invalid('Estado de entrega no válido');

  return db.transaction(async (tx) => {
    const order = await loadForWrite(tx, orderId);
    if (actor.role === 'logistics' && !visibleToLogistics(order, now)) forbidden('ver este pedido');
    if (order.delivery === status) return toSummary(order);
    // Solo es un regreso si hoy está entregado: can() no mira eso para el admin.
    if (order.delivery === 'delivered' && !can(actor, 'order.revertDelivered', stateOf(order), now)) {
      forbidden('regresar un pedido que se entregó otro día');
    }
    await updateOrder(tx, orderId, {
      deliveryStatus: status,
      deliveredAt: status === 'delivered' ? now : null,
    });
    await insertEvent(tx, {
      orderId,
      actorId: actor.id,
      type: 'delivery',
      before: { delivery: order.delivery },
      after: { delivery: status },
      at: now,
    });
    return toSummary((await findOrderById(tx, orderId))!);
  });
}

export async function voidOrder(
  db: Db,
  actor: Actor,
  orderId: string,
  reason: string,
  now: Date = new Date(),
): Promise<OrderSummary> {
  if (!can(actor, 'order.void')) forbidden('anular pedidos');
  const clean = typeof reason === 'string' ? reason.trim() : '';
  if (clean.length < MIN_VOID_REASON) invalid(`El motivo debe tener al menos ${MIN_VOID_REASON} caracteres`);

  return db.transaction(async (tx) => {
    await loadForWrite(tx, orderId);
    await updateOrder(tx, orderId, { voidedAt: now, voidReason: clean, voidedBy: actor.id });
    await insertEvent(tx, {
      orderId,
      actorId: actor.id,
      type: 'voided',
      before: null,
      after: { reason: clean },
      at: now,
    });
    return toSummary((await findOrderById(tx, orderId))!);
  });
}

export async function listOrdersFor(
  db: Db,
  actor: Actor,
  filters: Omit<OrderQuery, 'logisticsToday' | 'includeVoided'>,
  now: Date = new Date(),
): Promise<OrderSummary[]> {
  if (!can(actor, 'order.view')) forbidden('ver pedidos');
  // Lo que venga del cliente en estos dos campos se descarta: los fija el rol.
  const { logisticsToday: _l, includeVoided: _v, ...rest } = filters as OrderQuery;
  const query: OrderQuery =
    actor.role === 'logistics'
      ? { ...rest, logisticsToday: limaDay(now), includeVoided: false }
      : { ...rest, includeVoided: true };
  return listOrders(db, query);
}

export async function getOrderFor(
  db: Db,
  actor: Actor,
  number: number,
  now: Date = new Date(),
): Promise<OrderDetail> {
  const order = Number.isSafeInteger(number) ? await findOrderByNumber(db, number) : null;
  if (!order) throw new DomainError('NOT_FOUND', `El pedido #${number} no existe`);
  if (!can(actor, 'order.view', stateOf(order), now)) forbidden('ver este pedido');
  if (actor.role === 'logistics' && !visibleToLogistics(order, now)) forbidden('ver este pedido');
  // Logística no necesita el DNI del cliente para entregar (las listas no lo traen).
  if (actor.role === 'logistics') return { ...order, customer: { ...order.customer, dni: null } };
  return order;
}

// Ventas del día (hora de Lima) que registró el propio actor, sin anulados.
export async function salesToday(
  db: Db,
  actor: Actor,
  now: Date = new Date(),
): Promise<{ count: number; total: number }> {
  if (!can(actor, 'order.create')) forbidden('ver ventas');
  const today = limaDay(now);
  const { start, end } = limaRange(today, today);
  return salesBetween(db, { createdBy: actor.id, start, end });
}

// El cliente con cuántos pedidos hizo antes (sin anulados), para el aviso del POS.
export type FoundCustomer = Customer & { orderCount: number };

export async function findCustomerFor(db: Db, actor: Actor, phone: string): Promise<FoundCustomer | null> {
  if (!can(actor, 'order.create')) forbidden('buscar clientes');
  const normalized = typeof phone === 'string' ? normalizePhone(phone) : null;
  if (!normalized) invalid('El teléfono debe tener 9 dígitos');
  const customer = await findCustomerByPhone(db, normalized);
  if (!customer) return null;
  return { ...customer, orderCount: await countOrdersOf(db, customer.id) };
}
