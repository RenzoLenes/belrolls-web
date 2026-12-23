import { Download } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { formatMoney } from '../../../domain/money';
import { limaDay, limaMonth, limaWeek } from '../../../domain/time';
import type { OptionKind, PaymentMethod } from '../../../domain/types';
import type { Report } from '../../../server/reports/service';
import { reportsApi } from '../api';
import { createReportsStore, type RangePreset, type ReportRange, type ReportsApi } from '../stores/reports-store';
import { toastStore } from '../stores/toast-store';
import { Button, Chip, Field, Skeleton, StatCard } from '../ui';

export interface ReportsScreenProps {
  /** El reporte del rango con que abre la página, armado en el servidor. */
  initial: Report;
  /** Rango de `initial`: «Hoy» en Lima (ver reportes.astro). */
  initialRange: ReportRange;
  api?: ReportsApi;
  now?: Date;
}

const PRESETS: { id: RangePreset; label: string }[] = [
  { id: 'today', label: 'Hoy' },
  { id: 'week', label: 'Esta semana' },
  { id: 'month', label: 'Este mes' },
  { id: 'custom', label: 'Personalizado' },
];

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  yape: 'Yape',
  plin: 'Plin',
  rappi: 'Rappi',
  cash: 'Efectivo',
  transfer: 'Transferencia',
};

const OPTION_TABLES: { kind: OptionKind; title: string }[] = [
  { kind: 'filling', title: 'Rellenos más pedidos' },
  { kind: 'cover', title: 'Coberturas más pedidas' },
  { kind: 'topping', title: 'Toppings más pedidos' },
];

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const longDay = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortDay = new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
// Mediodía UTC para que el día no se corra.
const at = (day: string) => new Date(`${day}T12:00:00Z`);

// Del '2026-12-21' al '2026-12-27' → «Del 21 de diciembre de 2026 al 27 de diciembre de 2026».
function describeRange({ from, to }: ReportRange): string {
  if (from === to) return longDay.format(at(from));
  return `Del ${longDay.format(at(from))} al ${longDay.format(at(to))}`;
}

// Rango de cada atajo, contado en Lima.
export function presetRange(preset: Exclude<RangePreset, 'custom'>, now: Date): ReportRange {
  if (preset === 'week') return limaWeek(now);
  if (preset === 'month') return limaMonth(now);
  const today = limaDay(now);
  return { from: today, to: today };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

interface Column<T> {
  label: string;
  cell: (row: T) => ReactNode;
  num?: boolean;
}

// Tabla de reporte. En el celular cada fila se vuelve una tarjeta (design system §5).
function ReportTable<T>({
  title,
  columns,
  rows,
  rowKey,
  empty,
}: {
  title: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: string;
}) {
  return (
    <section className="p-card p-rcard">
      <h2 className="p-card-title">{title}</h2>
      {rows.length === 0 ? (
        <p className="p-empty">{empty}</p>
      ) : (
        <table className="p-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.label} scope="col" className={c.num ? 'p-num' : undefined}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r)}>
                {columns.map((c, i) => (
                  <td key={c.label} data-label={i === 0 ? undefined : c.label} className={c.num ? 'p-num' : undefined}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ReportBody({ report }: { report: Report }) {
  const t = report.totals;
  return (
    <>
      <div className="p-rstats">
        <StatCard label="Vendido" value={formatMoney(t.sold)} />
        <StatCard label="Pedidos" value={String(t.orders)} />
        <StatCard label="Cerrados" value={String(t.closed)} />
        <StatCard label="Por cobrar" value={formatMoney(t.toCollect)} />
        <StatCard label="Por entregar" value={String(t.toDeliver)} />
      </div>
      <p className="p-rvoided">
        {t.voidedCount === 0
          ? 'Sin pedidos anulados en este rango.'
          : `${plural(t.voidedCount, 'pedido anulado', 'pedidos anulados')} por ${formatMoney(t.voidedAmount)}, que no suman.`}
      </p>

      <div className="p-rgrid p-rgrid--flow">
        <ReportTable
          title="Por día"
          // Solo los días con pedidos: en «Este mes» los días vacíos tapan los que importan.
          rows={report.byDay.filter((d) => d.orders > 0)}
          rowKey={(r) => r.day}
          empty="Sin pedidos en este rango."
          columns={[
            { label: 'Día', cell: (r) => <span className="p-rday">{shortDay.format(at(r.day))}</span> },
            { label: 'Pedidos', num: true, cell: (r) => r.orders },
            { label: 'Vendido', num: true, cell: (r) => formatMoney(r.total) },
          ]}
        />
        <ReportTable
          title="Por vendedor"
          rows={report.bySeller}
          rowKey={(r) => r.userId}
          empty="Nadie vendió en este rango."
          columns={[
            { label: 'Vendedor', cell: (r) => r.name },
            { label: 'Pedidos', num: true, cell: (r) => r.orders },
            { label: 'Vendido', num: true, cell: (r) => formatMoney(r.total) },
          ]}
        />
        <ReportTable
          title="Por método de pago"
          rows={report.byPayment}
          rowKey={(r) => r.method}
          empty="Sin pagos en este rango."
          columns={[
            { label: 'Método', cell: (r) => PAYMENT_LABEL[r.method] ?? r.method },
            { label: 'Pedidos', num: true, cell: (r) => r.orders },
            { label: 'Total', num: true, cell: (r) => formatMoney(r.total) },
          ]}
        />
        <ReportTable
          title="Productos más vendidos"
          rows={report.topProducts}
          rowKey={(r) => r.productId}
          empty="Sin productos vendidos en este rango."
          columns={[
            { label: 'Producto', cell: (r) => r.name },
            { label: 'Unidades', num: true, cell: (r) => r.units },
            { label: 'Vendido', num: true, cell: (r) => formatMoney(r.revenue) },
          ]}
        />
        <ReportTable
          title="Sabores en cajas"
          rows={report.boxFlavors}
          rowKey={(r) => r.productId}
          empty="Sin cajas en este rango."
          columns={[
            { label: 'Sabor', cell: (r) => r.name },
            { label: 'Minis', num: true, cell: (r) => r.minis },
          ]}
        />
        {OPTION_TABLES.map((o) => (
          <ReportTable
            key={o.kind}
            title={o.title}
            rows={report.topOptions.filter((x) => x.kind === o.kind)}
            rowKey={(r) => r.optionId}
            empty="Sin roles armados en este rango."
            columns={[
              { label: 'Opción', cell: (r) => r.name },
              { label: 'Roles', num: true, cell: (r) => r.units },
            ]}
          />
        ))}
      </div>
    </>
  );
}

// /panel/reportes: rango, 5 totales, tablas y la descarga del Excel del mismo rango.
export function ReportsScreen({ initial, initialRange, api = reportsApi, now: fixedNow }: ReportsScreenProps) {
  const [store] = useState(() =>
    createReportsStore(
      api,
      { report: initial, range: initialRange, preset: 'today' },
      (text) => toastStore.getState().push({ kind: 'error', text }),
    ),
  );
  const report = useStore(store, (s) => s.report);
  const range = useStore(store, (s) => s.range);
  const preset = useStore(store, (s) => s.preset);
  const status = useStore(store, (s) => s.status);
  const exporting = useStore(store, (s) => s.exporting);
  // Fechas escritas en «Personalizado»; se piden al servidor solo cuando forman un rango válido.
  const [custom, setCustom] = useState<ReportRange | null>(null);

  const pick = (id: RangePreset) => {
    if (id === 'custom') {
      // «Personalizado» arranca con el rango que se está viendo, sin pedir nada todavía.
      setCustom(range);
      store.setState({ preset: 'custom' });
      return;
    }
    setCustom(null);
    void store.getState().setRange(id, presetRange(id, fixedNow ?? new Date()));
  };

  const customError = custom && DAY_RE.test(custom.from) && DAY_RE.test(custom.to) && custom.from > custom.to
    ? 'La fecha inicial es posterior a la final'
    : undefined;

  const typeDate = (key: keyof ReportRange, value: string) => {
    const next = { ...(custom ?? range), [key]: value };
    setCustom(next);
    if (DAY_RE.test(next.from) && DAY_RE.test(next.to) && next.from <= next.to) {
      void store.getState().setRange('custom', next);
    }
  };

  return (
    <div className="p-reports">
      <div className="p-head">
        <div>
          <h1 className="p-title">Reportes</h1>
          <p className="p-sub">{describeRange(range)} · por fecha del pedido</p>
        </div>
        <Button
          variant="primary"
          loading={exporting}
          loadingLabel="Exportando Excel"
          disabled={status === 'loading' || Boolean(customError)}
          onClick={() => void store.getState().exportExcel()}
        >
          <Download size={18} strokeWidth={2} aria-hidden="true" />
          Exportar Excel
        </Button>
      </div>

      <div className="p-rrange">
        <div className="p-chips" role="group" aria-label="Rango">
          {PRESETS.map((p) => (
            <Chip key={p.id} selected={preset === p.id} onToggle={() => pick(p.id)}>
              {p.label}
            </Chip>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="p-rrange__dates">
            <Field
              label="Desde"
              type="date"
              value={(custom ?? range).from}
              max={(custom ?? range).to || undefined}
              error={customError}
              onChange={(e) => typeDate('from', e.currentTarget.value)}
            />
            <Field
              label="Hasta"
              type="date"
              value={(custom ?? range).to}
              min={(custom ?? range).from || undefined}
              onChange={(e) => typeDate('to', e.currentTarget.value)}
            />
          </div>
        )}
      </div>

      {status === 'loading' ? (
        <div className="p-rloading">
          <Skeleton variant="stat" count={5} />
          <Skeleton variant="row" count={4} />
        </div>
      ) : (
        <ReportBody report={report} />
      )}
    </div>
  );
}
