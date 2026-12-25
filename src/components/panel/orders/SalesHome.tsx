import { PlusCircle } from 'lucide-react';
import { useState } from 'react';
import { useStore } from 'zustand';
import { formatMoney } from '../../../domain/money';
import type { Actor } from '../../../domain/types';
import type { OrderSummary } from '../../../server/orders/repo';
import { ordersApi } from '../api';
import { formatDay, todayInLima } from '../pos/format';
import { createOrdersStore, type OrdersApi } from '../stores/orders-store';
import { toastStore } from '../stores/toast-store';
import { StatCard } from '../ui';
import { OrderCard } from './OrderCard';

export interface SalesHomeProps {
  actor: Actor;
  /** Pedidos y suma que registró hoy (hora de Lima) quien entró, sin anulados. */
  stats: { count: number; total: number };
  /** Pedidos para entregar hoy que aún no se entregan. */
  deliveries: OrderSummary[];
  api?: OrdersApi;
  now?: Date;
}

// Inicio de ventas: cuánto vendí hoy, qué falta entregar hoy y el atajo al POS.
export function SalesHome({ actor, stats, deliveries, api = ordersApi, now }: SalesHomeProps) {
  const [store] = useState(() =>
    createOrdersStore(api, deliveries, (text) => toastStore.getState().push({ kind: 'error', text })),
  );
  const orders = useStore(store, (s) => s.orders);
  const pending = useStore(store, (s) => s.pending);
  const firstName = actor.name.trim().split(/\s+/)[0] ?? '';
  const left = orders.filter((o) => o.delivery !== 'delivered').length;

  return (
    <div className="p-home">
      <div className="p-head">
        <div>
          <h1 className="p-title">Hola, {firstName}</h1>
          <p className="p-sub p-home__day">{formatDay(todayInLima(now))}</p>
        </div>
      </div>

      <a className="p-btn p-btn--primary p-btn--lg p-home__new" href="/panel/pos">
        <PlusCircle size={22} strokeWidth={2} aria-hidden="true" />
        Nuevo pedido
      </a>

      <h2 className="p-section-title">Mis ventas de hoy</h2>
      <div className="p-stats">
        <StatCard label="Pedidos" value={String(stats.count)} />
        <StatCard label="Vendido" value={formatMoney(stats.total)} />
      </div>

      <h2 className="p-section-title">
        Entregas de hoy por hacer{orders.length > 0 && <span className="p-section-title__n"> · {left}</span>}
      </h2>
      {orders.length === 0 ? (
        <div className="p-card p-orders__empty">
          <p className="p-empty">No quedan entregas para hoy.</p>
        </div>
      ) : (
        <div className="p-ocards p-ocards--always">
          {orders.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              actor={actor}
              busy={pending.has(o.id)}
              onPay={() => void store.getState().markPaid(o.id)}
              onAdvance={() => void store.getState().advanceDelivery(o.id)}
              now={now}
            />
          ))}
        </div>
      )}
      <p className="p-home__all">
        <a className="p-btn p-btn--ghost" href="/panel/pedidos">
          Ver todos los pedidos
        </a>
      </p>
    </div>
  );
}
