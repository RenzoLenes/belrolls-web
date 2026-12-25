import { Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { can } from '../../../domain/permissions';
import { limaDay } from '../../../domain/time';
import type { Actor, DeliveryStatus, PaymentStatus } from '../../../domain/types';
import type { OrderSummary } from '../../../server/orders/repo';
import { ordersApi } from '../api';
import { createOrdersStore, type OrderFilters, type OrdersApi } from '../stores/orders-store';
import { toastStore } from '../stores/toast-store';
import { Chip, Field, Refreshing } from '../ui';
import { OrderCard } from './OrderCard';
import { OrderRow } from './OrderRow';

export interface OrdersScreenProps {
  actor: Actor;
  /** La lista ya filtrada por rol, armada en el servidor. */
  initial: OrderSummary[];
  api?: OrdersApi;
  now?: Date;
}

type DayFilter = 'from_today' | 'today' | 'tomorrow' | 'all';
interface UiFilters {
  day: DayFilter;
  payment: PaymentStatus | 'all';
  delivery: DeliveryStatus | 'all';
  seller: string;
  search: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const SEARCH_WAIT_MS = 300;

// R17: admin y ventas abren en «Desde hoy». El repo ordena por fecha de entrega ascendente,
// así que sin filtro la lista empezaría por los pedidos más viejos. R20: «Desde hoy» también
// trae los pedidos abiertos atrasados (sin pagar o sin entregar). Logística abre en «Todas»:
// el servicio ya le fija su lista y un pendiente de ayer no debe quedar escondido.
function defaultDay(actor: Actor): DayFilter {
  return actor.role === 'logistics' ? 'all' : 'from_today';
}

function defaults(actor: Actor): UiFilters {
  return { day: defaultDay(actor), payment: 'all', delivery: 'all', seller: 'all', search: '' };
}

const DAYS: { id: DayFilter; label: string }[] = [
  { id: 'from_today', label: 'Desde hoy' },
  { id: 'today', label: 'Hoy' },
  { id: 'tomorrow', label: 'Mañana' },
  { id: 'all', label: 'Todas' },
];
const PAYMENTS: { id: UiFilters['payment']; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'pending', label: 'Pendiente' },
  { id: 'paid', label: 'Pagado' },
];
const DELIVERIES: { id: UiFilters['delivery']; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'pending', label: 'Por entregar' },
  { id: 'on_the_way', label: 'En camino' },
  { id: 'delivered', label: 'Entregado' },
];

// Lo que se manda al servidor: solo los filtros elegidos, sin claves vacías.
function toQuery(f: UiFilters, now: Date): OrderFilters {
  const q: OrderFilters = {};
  if (f.day === 'from_today') {
    q.openOrFrom = limaDay(now);
  } else if (f.day !== 'all') {
    const day = limaDay(f.day === 'today' ? now : new Date(now.getTime() + DAY_MS));
    q.deliveryFrom = day;
    q.deliveryTo = day;
  }
  if (f.payment !== 'all') q.payment = f.payment;
  if (f.delivery !== 'all') q.delivery = f.delivery;
  if (f.seller !== 'all') q.createdBy = f.seller;
  const text = f.search.trim();
  if (text) q.search = text;
  return q;
}

// Filtros con los que abre la lista; la página .astro arma con ellos la lista inicial.
export function defaultOrderFilters(actor: Actor, now: Date = new Date()): OrderFilters {
  return toQuery(defaults(actor), now);
}

// Vendedores que aparecen en la lista inicial (users.list es solo del admin).
function sellersOf(orders: OrderSummary[]): { id: string; name: string }[] {
  const byId = new Map<string, string>();
  for (const o of orders) byId.set(o.createdBy, o.createdByName);
  return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  extra = false,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** En el celular va dentro de «Más filtros». */
  extra?: boolean;
}) {
  return (
    <div className={extra ? 'p-filter p-filter--extra' : 'p-filter'} role="group" aria-label={label}>
      <span className="p-filter__label" aria-hidden="true">
        {label}
      </span>
      <div className="p-chips">
        {options.map((o) => (
          <Chip key={o.id} selected={o.id === value} onToggle={() => onChange(o.id)}>
            {o.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

export function OrdersScreen({ actor, initial, api = ordersApi, now: fixedNow }: OrdersScreenProps) {
  const [store] = useState(() =>
    createOrdersStore(api, initial, (text) => toastStore.getState().push({ kind: 'error', text })),
  );
  const orders = useStore(store, (s) => s.orders);
  const status = useStore(store, (s) => s.status);
  const version = useStore(store, (s) => s.version);
  const pending = useStore(store, (s) => s.pending);
  const [filters, setFilters] = useState<UiFilters>(() => defaults(actor));
  // En el celular, pago, entrega y vendedor van plegados para que la lista se vea de entrada.
  const [more, setMore] = useState(false);
  const sellers = useMemo(() => sellersOf(initial), [initial]);
  const showSeller = actor.role !== 'logistics' && sellers.length > 1;
  const now = fixedNow ?? new Date();

  const apply = (next: UiFilters) => {
    setFilters(next);
    void store.getState().setFilters(toQuery(next, fixedNow ?? new Date()));
  };
  const pick = <K extends keyof UiFilters>(key: K) => (v: UiFilters[K]) => apply({ ...filters, [key]: v });

  // La búsqueda espera a que se deje de escribir; los demás filtros van al instante.
  const typed = useRef(false);
  const latest = useRef(filters);
  latest.current = filters;
  useEffect(() => {
    if (!typed.current) return;
    const t = setTimeout(() => {
      void store.getState().setFilters(toQuery(latest.current, fixedNow ?? new Date()));
    }, SEARCH_WAIT_MS);
    return () => clearTimeout(t);
  }, [filters.search, store, fixedNow]);

  const onSearch = (value: string) => {
    typed.current = true;
    setFilters((f) => ({ ...f, search: value }));
  };

  const filtered = JSON.stringify(filters) !== JSON.stringify(defaults(actor));
  const extraOn = [filters.payment !== 'all', filters.delivery !== 'all', filters.seller !== 'all'].filter(Boolean).length;
  const count = orders.length;
  const item = (o: OrderSummary) => ({
    order: o,
    actor,
    busy: pending.has(o.id),
    onPay: () => void store.getState().markPaid(o.id),
    onAdvance: () => void store.getState().advanceDelivery(o.id),
    now,
  });

  return (
    <div className="p-orders">
      <div className="p-head">
        <div>
          <h1 className="p-title">Pedidos</h1>
          <p className="p-sub">
            {actor.role === 'logistics'
              ? 'Los que faltan entregar y los que entregaste hoy.'
              : 'Toca el número para ver el detalle, editar o anular.'}
          </p>
        </div>
        {can(actor, 'order.create') && (
          <a className="p-btn p-btn--primary" href="/panel/pos">
            <Plus size={18} strokeWidth={2} aria-hidden="true" />
            Nuevo pedido
          </a>
        )}
      </div>

      <div className="p-filters" data-more={more ? '' : undefined}>
        <div className="p-search">
          <Search className="p-search__icon" size={18} strokeWidth={2} aria-hidden="true" />
          <Field
            label="Buscar"
            type="search"
            placeholder="Nombre o teléfono"
            value={filters.search}
            onChange={(e) => onSearch(e.currentTarget.value)}
            autoComplete="off"
          />
        </div>
        <ChipGroup label="Entrega para" options={DAYS} value={filters.day} onChange={pick('day')} />
        <button
          type="button"
          className="p-filters__more"
          aria-expanded={more}
          onClick={() => setMore((m) => !m)}
        >
          <SlidersHorizontal size={18} strokeWidth={2} aria-hidden="true" />
          {more ? 'Menos filtros' : extraOn ? `Más filtros (${extraOn})` : 'Más filtros'}
        </button>
        <ChipGroup extra label="Pago" options={PAYMENTS} value={filters.payment} onChange={pick('payment')} />
        <ChipGroup
          extra
          label="Estado de entrega"
          options={DELIVERIES}
          value={filters.delivery}
          onChange={pick('delivery')}
        />
        {showSeller && (
          <ChipGroup
            extra
            label="Vendedor"
            options={[{ id: 'all', label: 'Todos' }, ...sellers.map((s) => ({ id: s.id, label: s.name }))]}
            value={filters.seller}
            onChange={pick('seller')}
          />
        )}
      </div>

      <Refreshing busy={status === 'loading'} version={version}>
        {count === 0 ? (
          <div className="p-card p-orders__empty">
            <p className="p-empty">
              {filtered
                ? 'No hay pedidos con estos filtros.'
                : filters.day === 'from_today'
                  ? 'No hay pedidos para entregar desde hoy.'
                  : 'Todavía no hay pedidos.'}
            </p>
          </div>
        ) : (
          <>
            <p className="p-orders__count" aria-live="polite">
              {count === 1 ? '1 pedido' : `${count} pedidos`}
            </p>
            <div className="p-card p-orders__table">
              <table>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Cliente</th>
                    <th scope="col">Fecha</th>
                    <th scope="col">Total</th>
                    <th scope="col">Pago</th>
                    <th scope="col">Entrega</th>
                    <th scope="col">
                      <span className="p-sr">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <OrderRow key={o.id} {...item(o)} />
                  ))}
                </tbody>
              </table>
            </div>
            <div className="p-ocards">
              {orders.map((o) => (
                <OrderCard key={o.id} {...item(o)} />
              ))}
            </div>
          </>
        )}
      </Refreshing>
    </div>
  );
}
