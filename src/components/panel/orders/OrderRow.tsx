import { MessageCircle, Phone } from 'lucide-react';
import { formatMoney } from '../../../domain/money';
import { can, nextDelivery } from '../../../domain/permissions';
import { limaDay } from '../../../domain/time';
import type { Actor, DeliveryStatus } from '../../../domain/types';
// Solo tipos: nada del servidor llega al navegador.
import type { OrderSummary } from '../../../server/orders/repo';
import { Button, StatusBadge } from '../ui';

export interface OrderItemProps {
  order: OrderSummary;
  actor: Actor;
  /** El pedido tiene un cambio en curso: el siguiente toque se ignora. */
  busy: boolean;
  onPay: () => void;
  onAdvance: () => void;
  /** «Hoy» y «mañana» se cuentan desde aquí (hora de Lima). */
  now?: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

// '2026-12-24' → «Hoy», «Mañana» o «jue 24 dic».
export function shortDay(day: string, now: Date = new Date()): string {
  if (day === limaDay(now)) return 'Hoy';
  if (day === limaDay(new Date(now.getTime() + DAY_MS))) return 'Mañana';
  const d = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

// Texto del botón que lleva la entrega a su siguiente paso.
export const NEXT_LABEL: Record<DeliveryStatus, string> = {
  pending: 'Salió a entregar',
  on_the_way: 'Entregado',
  delivered: '',
};

// El teléfono ya viene guardado como +51 y 9 dígitos.
export const telHref = (phone: string) => `tel:${phone}`;
// wa.me pide solo dígitos, sin el «+».
export const whatsappHref = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '')}`;

// «+51933632662» → «933 632 662», como se lo dicta por teléfono.
export function displayPhone(phone: string): string {
  const d = phone.replace(/\D/g, '').replace(/^51(?=\d{9}$)/, '');
  return d.length === 9 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : phone;
}

export function PhoneLinks({ phone }: { phone: string }) {
  return (
    <>
      <a className="p-btn p-btn--secondary" href={telHref(phone)}>
        <Phone size={18} strokeWidth={2} aria-hidden="true" />
        Llamar
      </a>
      <a className="p-btn p-btn--secondary" href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer">
        <MessageCircle size={18} strokeWidth={2} aria-hidden="true" />
        WhatsApp
      </a>
    </>
  );
}

// Las acciones rápidas muestran solo el siguiente paso posible (design system §6).
export function QuickActions({ order, actor, busy, onPay, onAdvance }: Omit<OrderItemProps, 'now'>) {
  if (order.voidedAt) return null;
  const canPay = order.payment === 'pending' && can(actor, 'order.pay');
  const next = can(actor, 'order.deliver') ? nextDelivery(order.delivery) : null;
  return (
    <div className="p-acts">
      {canPay && (
        <Button variant="secondary" onClick={onPay} disabled={busy}>
          Marcar pagado
        </Button>
      )}
      {next && (
        <Button variant="primary" onClick={onAdvance} disabled={busy}>
          {NEXT_LABEL[order.delivery]}
        </Button>
      )}
      {actor.role === 'logistics' && <PhoneLinks phone={order.customerPhone} />}
    </div>
  );
}

// R20: abierto (sin pagar o sin entregar) y con la fecha de entrega antes de hoy en Lima.
export function isLate(order: OrderSummary, now: Date = new Date()): boolean {
  if (order.voidedAt) return false;
  const open = order.payment === 'pending' || order.delivery !== 'delivered';
  return open && order.deliveryDate < limaDay(now);
}

export function Badges({ order, now }: { order: OrderSummary; now?: Date }) {
  if (order.voidedAt) return <StatusBadge kind="voided" />;
  return (
    <>
      {isLate(order, now) && <StatusBadge kind="late" />}
      <StatusBadge kind="payment" value={order.payment} />
      <StatusBadge kind="delivery" value={order.delivery} />
    </>
  );
}

// Logística cobra al entregar: ve cuánto falta cobrar.
export function DueNote({ order, actor }: { order: OrderSummary; actor: Actor }) {
  if (actor.role !== 'logistics' || order.payment !== 'pending' || order.voidedAt) return null;
  return <small className="p-due">Por cobrar {formatMoney(order.total)}</small>;
}

export const detailHref = (number: number) => `/panel/pedidos/${number}`;

// Fila de la tabla de pedidos (laptop).
export function OrderRow({ order, actor, busy, onPay, onAdvance, now }: OrderItemProps) {
  return (
    <tr className={order.voidedAt ? 'is-voided' : undefined}>
      <td className="p-order__n">
        <a href={detailHref(order.number)}>#{order.number}</a>
      </td>
      <td>
        <strong className="p-order__name">{order.customerName}</strong>
        <small>{order.deliveryAddress}</small>
        <small>{order.itemsSummary}</small>
      </td>
      <td className="p-order__day">
        {shortDay(order.deliveryDate, now)}
        {isLate(order, now) && (
          <>
            {' '}
            <StatusBadge kind="late" />
          </>
        )}
      </td>
      <td className="p-num p-order__total">
        {formatMoney(order.total)}
        <DueNote order={order} actor={actor} />
      </td>
      {order.voidedAt ? (
        <td colSpan={2}>
          <StatusBadge kind="voided" />
        </td>
      ) : (
        <>
          <td>
            <StatusBadge kind="payment" value={order.payment} />
          </td>
          <td>
            <StatusBadge kind="delivery" value={order.delivery} />
          </td>
        </>
      )}
      <td>
        <QuickActions order={order} actor={actor} busy={busy} onPay={onPay} onAdvance={onAdvance} />
      </td>
    </tr>
  );
}
