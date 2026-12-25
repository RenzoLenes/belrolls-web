import { ArrowLeft, Ban, Pencil, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { formatMoney } from '../../../domain/money';
import { can, nextDelivery } from '../../../domain/permissions';
import type { Actor, DeliveryStatus, LineInput, OrderState, PanelCatalog, PaymentMethod } from '../../../domain/types';
// Solo tipos: nada del servidor llega al navegador.
import type { OrderDetail as Detail, OrderEventRow, PricedItem } from '../../../server/orders/repo';
import type { CreateOrderInput } from '../../../server/orders/service';
import { detailApi, posApi as defaultPosApi, type PosApi } from '../api';
import { formatDay } from '../pos/format';
import { METHODS } from '../pos/PaymentStep';
import { PosScreen } from '../pos/PosScreen';
import { createOrderDetailStore, type OrderDetailApi } from '../stores/order-detail-store';
import { toastStore } from '../stores/toast-store';
import { Button, Skeleton, StatusBadge } from '../ui';
import { displayPhone, NEXT_LABEL, PhoneLinks } from './OrderRow';
import { VoidDialog } from './VoidDialog';

export interface OrderDetailProps {
  actor: Actor;
  initial: Detail;
  /** Catálogo y fotos para «Editar». Sin ellos (logística, anulados) no se puede editar. */
  catalog?: PanelCatalog;
  images?: Record<string, string>;
  api?: OrderDetailApi;
  /** Lo que usa el POS al guardar la edición (pruebas). */
  posApi?: PosApi;
  /** Reloj para las reglas del mismo día (pruebas). */
  now?: Date;
}

const LIMA_OFFSET_MS = 5 * 60 * 60 * 1000;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const PAYMENT_LABEL = { pending: 'Pendiente', paid: 'Pagado' } as const;
const DELIVERY_LABEL: Record<DeliveryStatus, string> = {
  pending: 'Por entregar',
  on_the_way: 'En camino',
  delivered: 'Entregado',
};
const methodLabel = (m: unknown) => METHODS.find((x) => x.id === m)?.label ?? String(m);

// «23 dic, 14:05» en hora de Lima (UTC−5, sin horario de verano).
export function limaStamp(at: Date | string): string {
  const d = new Date(new Date(at).getTime() - LIMA_OFFSET_MS);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${hh}:${mm}`;
}

type Snapshot = Record<string, unknown>;
const asSnap = (v: unknown): Snapshot => (v && typeof v === 'object' ? (v as Snapshot) : {});

// Resumen de productos del evento «edited». R22 lo guarda en `itemsSummary` (y las líneas en
// `items`); los eventos anteriores traían el resumen en `items` como texto.
const itemsSummaryOf = (s: Snapshot): unknown =>
  typeof s.itemsSummary === 'string' ? s.itemsSummary : typeof s.items === 'string' ? s.items : undefined;

// Campos del evento «edited» (editSnapshot del servicio), en el orden en que se leen.
const EDIT_FIELDS: { key: string; label: string; show: (v: unknown) => string; get?: (s: Snapshot) => unknown }[] = [
  { key: 'customerName', label: 'Cliente', show: String },
  { key: 'customerPhone', label: 'Teléfono', show: (v) => displayPhone(String(v)) },
  { key: 'deliveryDate', label: 'Fecha de entrega', show: (v) => formatDay(String(v)) },
  { key: 'deliveryAddress', label: 'Dirección', show: String },
  { key: 'comment', label: 'Comentario', show: (v) => (v ? String(v) : 'sin comentario') },
  { key: 'paymentMethod', label: 'Método de pago', show: methodLabel },
  { key: 'items', label: 'Productos', show: String, get: itemsSummaryOf },
  { key: 'total', label: 'Total', show: (v) => formatMoney(Number(v)) },
];

// Un evento del historial en español: quién, qué y cuándo.
export function describeEvent(e: OrderEventRow): { text: string; when: string; changes: string[] } {
  const before = asSnap(e.before);
  const after = asSnap(e.after);
  const who = e.actorName;
  const when = limaStamp(e.at);
  let text: string;
  let changes: string[] = [];
  switch (e.type) {
    case 'created':
      text =
        typeof after.total === 'number' ? `${who} registró el pedido por ${formatMoney(after.total)}` : `${who} registró el pedido`;
      break;
    case 'payment':
      text = `${who} marcó el pago como ${PAYMENT_LABEL[after.payment as 'paid'] ?? String(after.payment)}`;
      break;
    case 'delivery': {
      const to = DELIVERY_LABEL[after.delivery as DeliveryStatus] ?? String(after.delivery);
      text = before.delivery === 'delivered' ? `${who} regresó la entrega a ${to}` : `${who} marcó la entrega como ${to}`;
      break;
    }
    case 'voided':
      text = after.reason ? `${who} anuló el pedido: ${String(after.reason)}` : `${who} anuló el pedido`;
      break;
    case 'edited':
      text = `${who} editó el pedido`;
      changes = EDIT_FIELDS.flatMap((f) => {
        const read = f.get ?? ((s: Snapshot) => s[f.key]);
        const [a, b] = [read(before), read(after)];
        return JSON.stringify(a) === JSON.stringify(b) ? [] : [`${f.label}: ${f.show(a)} → ${f.show(b)}`];
      });
      break;
    default:
      text = `${who} cambió el pedido`;
  }
  return { text, when, changes };
}

// El pedido guardado como entrada del POS (R4/R8/R9): cada línea lleva su precio cobrado.
// DNI y nota quedan sin tocar (undefined): el servidor conserva lo guardado y nunca se copian
// a otro cliente si cambia el teléfono (I1). `stored` solo sirve para mostrarlos en el paso del cliente.
export function detailToInitial(d: Detail): {
  orderId: string;
  input: CreateOrderInput;
  stored: { dni: string | null; note: string | null };
} {
  const toLine = (it: PricedItem): LineInput => {
    if (it.kind === 'custom_roll') {
      const ids = (k: string) => it.options.filter((o) => o.kind === k).map((o) => o.optionId);
      return {
        kind: 'custom_roll',
        productId: it.productId,
        qty: it.qty,
        unitPrice: it.unitPrice,
        fillingId: ids('filling')[0] ?? '',
        coverId: ids('cover')[0] ?? '',
        toppingIds: ids('topping'),
      };
    }
    if (it.kind === 'box') {
      return {
        kind: 'box',
        productId: it.productId,
        qty: it.qty,
        unitPrice: it.unitPrice,
        flavors: it.flavors.map((f) => ({ productId: f.productId, qty: f.qty })),
      };
    }
    return { kind: 'flavor', productId: it.productId, qty: it.qty, unitPrice: it.unitPrice };
  };
  return {
    orderId: d.id,
    input: {
      customer: { phone: d.customer.phone, name: d.customer.name },
      // La dirección cambiada al editar es solo de este pedido.
      saveAddress: false,
      deliveryDate: d.deliveryDate,
      deliveryAddress: d.deliveryAddress,
      comment: d.comment ?? '',
      paymentMethod: d.paymentMethod as PaymentMethod,
      paymentStatus: d.payment,
      lines: d.items.map(toLine),
    },
    stored: { dni: d.customer.dni, note: d.customer.note },
  };
}

// A qué estado vuelve «Regresar entrega»: el que tenía antes del último «entregado», o «en camino».
function previousDelivery(d: Detail): DeliveryStatus {
  const last = [...d.events]
    .reverse()
    .find((e) => e.type === 'delivery' && asSnap(e.after).delivery === 'delivered');
  const before = last ? asSnap(last.before).delivery : undefined;
  return before === 'pending' || before === 'on_the_way' ? before : 'on_the_way';
}

function stateOf(d: Detail): OrderState {
  return { payment: d.payment, delivery: d.delivery, deliveredAt: d.deliveredAt, voidedAt: d.voidedAt, createdBy: d.createdBy };
}

// «Relleno Nutella · Cobertura Nutella · Topping Fresas» o «12 Clásico, 12 Nutella».
function itemDetail(it: PricedItem): string | null {
  if (it.kind === 'custom_roll') {
    const label = { filling: 'Relleno', cover: 'Cobertura', topping: 'Topping' } as const;
    return it.options.map((o) => `${label[o.kind]} ${o.name}`).join(' · ') || null;
  }
  if (it.kind === 'box') return it.flavors.map((f) => `${f.qty} ${f.name}`).join(', ') || null;
  return null;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function OrderDetail({
  actor,
  initial,
  catalog,
  images = {},
  api = detailApi,
  posApi = defaultPosApi,
  now,
}: OrderDetailProps) {
  const [store] = useState(() =>
    createOrderDetailStore(api, initial, (text) => toastStore.getState().push({ kind: 'error', text })),
  );
  const order = useStore(store, (s) => s.order);
  const busy = useStore(store, (s) => s.busy);
  const [voiding, setVoiding] = useState(false);
  const [mode, setModeRaw] = useState<'view' | 'edit' | 'refreshing'>('view');
  // Tras el primer cambio de modo (ver ↔ editar), cada vista entra con un fundido suave.
  const [moved, setMoved] = useState(false);
  const setMode = (m: 'view' | 'edit' | 'refreshing') => {
    setMoved(true);
    setModeRaw(m);
  };
  const fade = moved ? ' p-fade-in' : '';

  const clock = now ?? new Date();
  const voided = order.voidedAt !== null;
  const state = stateOf(order);
  const canPay = !voided && order.payment === 'pending' && can(actor, 'order.pay');
  const next = !voided && can(actor, 'order.deliver') ? nextDelivery(order.delivery) : null;
  const canRevert = !voided && order.delivery === 'delivered' && can(actor, 'order.revertDelivered', state, clock);
  const canEdit = !voided && catalog !== undefined && can(actor, 'order.edit', state, clock);
  const canVoid = !voided && can(actor, 'order.void');
  const isLogistics = actor.role === 'logistics';

  const toTop = () => window.scrollTo?.({ top: 0 });

  if (mode === 'edit' && catalog) {
    return (
      <div className={`p-detail-edit${fade}`}>
        <Button variant="ghost" className="p-back" onClick={() => setMode('view')}>
          <ArrowLeft size={18} strokeWidth={2} aria-hidden="true" />
          Volver al pedido sin guardar
        </Button>
        <PosScreen
          catalog={catalog}
          images={images}
          api={posApi}
          initial={detailToInitial(order)}
          onSaved={async () => {
            setMode('refreshing');
            toTop();
            // Si no se puede leer el pedido guardado, se recarga la página para no mostrar datos viejos.
            if (await store.getState().refresh()) setMode('view');
            else window.location.reload();
          }}
        />
      </div>
    );
  }
  if (mode === 'refreshing') return <Skeleton variant="detail" />;

  const events = [...order.events].reverse();
  const listTotal = order.items.reduce((n, it) => n + it.qty * it.listUnitPrice, 0);

  return (
    <div className={`p-detail${fade}`}>
      <a className="p-btn p-btn--ghost p-back" href="/panel/pedidos">
        <ArrowLeft size={18} strokeWidth={2} aria-hidden="true" />
        Pedidos
      </a>

      <div className="p-head">
        <div>
          <h1 className="p-title">Pedido #{order.number}</h1>
          <p className="p-sub">
            Registrado por {order.createdByName} · {limaStamp(order.createdAt)}
          </p>
        </div>
        <div className="p-badges">
          {voided ? (
            <StatusBadge kind="voided" />
          ) : (
            <>
              <StatusBadge kind="payment" value={order.payment} />
              <StatusBadge kind="delivery" value={order.delivery} />
            </>
          )}
        </div>
      </div>

      {voided && (
        <div className="p-void-note" role="note">
          <strong>Anulado</strong>
          {order.voidReason ? ` · ${order.voidReason}` : null}
        </div>
      )}

      {(canPay || next || canRevert || canEdit || canVoid || isLogistics) && (
        <div className="p-acts p-detail__acts">
          {canPay && (
            <Button variant="secondary" onClick={() => void store.getState().markPaid()} disabled={busy}>
              Marcar pagado
            </Button>
          )}
          {next && (
            <Button variant="primary" onClick={() => void store.getState().setDelivery(next)} disabled={busy}>
              {NEXT_LABEL[order.delivery]}
            </Button>
          )}
          {canRevert && (
            <Button
              variant="ghost"
              onClick={() => void store.getState().setDelivery(previousDelivery(order))}
              disabled={busy}
            >
              <Undo2 size={18} strokeWidth={2} aria-hidden="true" />
              Regresar entrega
            </Button>
          )}
          {isLogistics && <PhoneLinks phone={order.customerPhone} />}
          {canEdit && (
            <Button
              variant="secondary"
              onClick={() => {
                setMode('edit');
                toTop();
              }}
              disabled={busy}
            >
              <Pencil size={18} strokeWidth={2} aria-hidden="true" />
              Editar
            </Button>
          )}
          {canVoid && (
            <Button variant="danger" onClick={() => setVoiding(true)} disabled={busy}>
              <Ban size={18} strokeWidth={2} aria-hidden="true" />
              Anular
            </Button>
          )}
        </div>
      )}

      <div className="p-detail__grid">
        <section className="p-card p-detail__card p-detail__items" aria-labelledby="d-items">
          <h2 className="p-card-title" id="d-items">
            Productos
          </h2>
          <table className="p-items">
            <thead>
              <tr>
                <th scope="col">Producto</th>
                <th scope="col">Cant.</th>
                <th scope="col">Precio de lista</th>
                <th scope="col">Precio cobrado</th>
                <th scope="col">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((it, i) => {
                const detail = itemDetail(it);
                const changed = it.unitPrice !== it.listUnitPrice;
                return (
                  <tr key={i}>
                    <td>
                      <strong>{it.productName}</strong>
                      {detail && <small>{detail}</small>}
                    </td>
                    <td className="p-num" data-label="Cantidad">
                      {it.qty}
                    </td>
                    <td className="p-num" data-label="Precio de lista">
                      {changed ? <s>{formatMoney(it.listUnitPrice)}</s> : formatMoney(it.listUnitPrice)}
                    </td>
                    <td className={['p-num', changed && 'p-items__changed'].filter(Boolean).join(' ')} data-label="Precio cobrado">
                      {formatMoney(it.unitPrice)}
                    </td>
                    <td className="p-num p-items__sub" data-label="Subtotal">
                      {formatMoney(it.qty * it.unitPrice)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="p-items__total">
            <span>Total</span>
            <strong className="p-num">{formatMoney(order.total)}</strong>
          </div>
          {listTotal !== order.total && (
            <p className="p-items__note">A precio de lista serían {formatMoney(listTotal)}.</p>
          )}
        </section>

        <div className="p-detail__side">
          <section className="p-card p-detail__card" aria-labelledby="d-customer">
            <h2 className="p-card-title" id="d-customer">
              Cliente
            </h2>
            <dl className="p-facts">
              <Fact label="Nombre">{order.customerName}</Fact>
              <Fact label="Teléfono">{displayPhone(order.customerPhone)}</Fact>
              {order.customer.dni && <Fact label="DNI">{order.customer.dni}</Fact>}
              {order.customer.note && <Fact label="Nota del cliente">{order.customer.note}</Fact>}
            </dl>
          </section>

          <section className="p-card p-detail__card" aria-labelledby="d-delivery">
            <h2 className="p-card-title" id="d-delivery">
              Entrega
            </h2>
            <dl className="p-facts">
              <Fact label="Fecha">{formatDay(order.deliveryDate)}</Fact>
              <Fact label="Dirección">{order.deliveryAddress}</Fact>
              {order.comment && <Fact label="Comentario">{order.comment}</Fact>}
              <Fact label="Estado">{voided ? 'Anulado' : DELIVERY_LABEL[order.delivery]}</Fact>
            </dl>
          </section>

          <section className="p-card p-detail__card" aria-labelledby="d-payment">
            <h2 className="p-card-title" id="d-payment">
              Pago
            </h2>
            <dl className="p-facts">
              <Fact label="Método">{methodLabel(order.paymentMethod)}</Fact>
              <Fact label="Estado">{PAYMENT_LABEL[order.payment]}</Fact>
              {!voided && order.payment === 'pending' && (
                <Fact label="Por cobrar">
                  <span className="p-num">{formatMoney(order.total)}</span>
                </Fact>
              )}
            </dl>
          </section>
        </div>

        <section className="p-card p-detail__card p-history" aria-labelledby="d-history">
          <h2 className="p-card-title" id="d-history">
            Historial
          </h2>
          {events.length === 0 ? (
            <p className="p-empty">Sin cambios registrados.</p>
          ) : (
            <ol className="p-history__list">
              {events.map((e) => {
                const d = describeEvent(e);
                return (
                  <li key={e.id}>
                    <span className="p-history__text">
                      {d.text} <span className="p-history__when">· {d.when}</span>
                    </span>
                    {d.changes.length > 0 && (
                      <ul className="p-history__changes">
                        {d.changes.map((c) => (
                          <li key={c}>{c}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>


      <VoidDialog
        open={voiding}
        number={order.number}
        onClose={() => setVoiding(false)}
        onConfirm={(reason) => {
          setVoiding(false);
          void store.getState().voidOrder(reason);
        }}
      />
    </div>
  );
}
