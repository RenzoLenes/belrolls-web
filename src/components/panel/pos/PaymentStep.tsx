import { useId } from 'react';
import { formatMoney } from '../../../domain/money';
import type { PanelCatalog, PaymentMethod, PaymentStatus } from '../../../domain/types';
import type { CartLine, PosCustomer } from '../stores/pos-store';
import { Button, Chip } from '../ui';
import { describeLine, formatDay } from './format';

export const METHODS: { id: PaymentMethod; label: string }[] = [
  { id: 'yape', label: 'Yape' },
  { id: 'plin', label: 'Plin' },
  { id: 'cash', label: 'Efectivo' },
  { id: 'transfer', label: 'Transferencia' },
  { id: 'rappi', label: 'Rappi' },
];

interface PaymentStepProps {
  catalog: PanelCatalog;
  lines: CartLine[];
  total: number;
  customer: PosCustomer;
  deliveryDate: string;
  deliveryAddress: string;
  comment: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  /** Al editar, el pago se cambia desde el pedido y aquí no se muestra. */
  editing: boolean;
  submitting: boolean;
  /** Sin productos no se puede registrar. */
  disabled: boolean;
  onMethod: (m: PaymentMethod) => void;
  onStatus: (s: PaymentStatus) => void;
  onSubmit: () => void;
}

export function PaymentStep(p: PaymentStepProps) {
  const ids = useId();
  return (
    <div className="p-steps-body">
      <section className="p-card p-form">
        <h2 className="p-card-title">Pago</h2>
        <div className="p-opt">
          <p className="p-opt__label" id={`${ids}-m`}>
            Método de pago
          </p>
          <div className="p-chips" role="group" aria-labelledby={`${ids}-m`}>
            {METHODS.map((m) => (
              <Chip key={m.id} selected={p.paymentMethod === m.id} onToggle={() => p.onMethod(m.id)}>
                {m.label}
              </Chip>
            ))}
          </div>
        </div>
        {!p.editing && (
          <div className="p-opt">
            <p className="p-opt__label" id={`${ids}-s`}>
              ¿Ya pagó?
            </p>
            <div className="p-chips" role="group" aria-labelledby={`${ids}-s`}>
              <Chip selected={p.paymentStatus === 'paid'} onToggle={() => p.onStatus('paid')}>
                Sí, ya pagó
              </Chip>
              <Chip selected={p.paymentStatus === 'pending'} onToggle={() => p.onStatus('pending')}>
                Todavía no
              </Chip>
            </div>
          </div>
        )}
      </section>

      <section className="p-card p-form p-summary" aria-labelledby={`${ids}-r`}>
        <h2 className="p-card-title" id={`${ids}-r`}>
          Resumen
        </h2>
        <dl className="p-summary__facts">
          <div>
            <dt>Cliente</dt>
            <dd>
              {p.customer.name} · {p.customer.phone}
            </dd>
          </div>
          <div>
            <dt>Entrega</dt>
            <dd>{formatDay(p.deliveryDate)}</dd>
          </div>
          <div>
            <dt>Dirección</dt>
            <dd>{p.deliveryAddress}</dd>
          </div>
          {p.comment.trim() && (
            <div>
              <dt>Comentario</dt>
              <dd>{p.comment}</dd>
            </div>
          )}
        </dl>
        <ul className="p-summary__lines">
          {p.lines.map((l) => {
            const { name, detail } = describeLine(l, p.catalog);
            return (
              <li key={l.key}>
                <span>
                  {l.qty} × {name}
                  {detail && <small>{detail}</small>}
                </span>
                <span className="p-num">{formatMoney(l.qty * (l.unitPrice ?? l.listUnitPrice))}</span>
              </li>
            );
          })}
        </ul>
        <div className="p-cart__total">
          <span>Total</span>
          <span className="p-num">{formatMoney(p.total)}</span>
        </div>
        <Button
          variant="primary"
          size="lg"
          className="p-block"
          loading={p.submitting}
          disabled={p.disabled}
          loadingLabel={p.editing ? 'Guardando' : 'Registrando'}
          onClick={p.onSubmit}
        >
          {p.editing ? 'Guardar cambios' : 'Registrar pedido'}
        </Button>
        {p.disabled && <p className="p-field__msg">Agrega al menos un producto para registrar el pedido.</p>}
      </section>
    </div>
  );
}
