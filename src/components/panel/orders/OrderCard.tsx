import { formatMoney } from '../../../domain/money';
import { Badges, detailHref, DueNote, QuickActions, shortDay, type OrderItemProps } from './OrderRow';

// Tarjeta de pedido: la misma información que la fila, para el celular.
export function OrderCard({ order, actor, busy, onPay, onAdvance, now }: OrderItemProps) {
  return (
    <article className={['p-card p-ocard', order.voidedAt && 'is-voided'].filter(Boolean).join(' ')}>
      <a className="p-ocard__link" href={detailHref(order.number)}>
        <div className="p-ocard__top">
          <span className="p-order__n">#{order.number}</span>
          <span className="p-ocard__day">Entrega {shortDay(order.deliveryDate, now).toLowerCase()}</span>
          <span className="p-num p-ocard__total">{formatMoney(order.total)}</span>
        </div>
        <strong className="p-order__name">{order.customerName}</strong>
        <small>{order.deliveryAddress}</small>
        <small>{order.itemsSummary}</small>
      </a>
      <div className="p-badges">
        <Badges order={order} now={now} />
        <DueNote order={order} actor={actor} />
      </div>
      <QuickActions order={order} actor={actor} busy={busy} onPay={onPay} onAdvance={onAdvance} />
    </article>
  );
}
