import type { ReactNode } from 'react';
import type { FoundCustomer } from '../../../server/orders/service';
import type { PosCustomer } from '../stores/pos-store';
import { Field, Spinner } from '../ui';

export type CustomerErrors = Partial<Record<'phone' | 'name' | 'dni' | 'address' | 'date', string>>;

// Ids fijos: PosScreen enfoca el primer campo con error.
export const FIELD_IDS: Record<keyof CustomerErrors, string> = {
  phone: 'pos-phone',
  name: 'pos-name',
  dni: 'pos-dni',
  address: 'pos-address',
  date: 'pos-date',
};

interface CustomerStepProps {
  customer: PosCustomer;
  deliveryAddress: string;
  saveAddress: boolean;
  deliveryDate: string;
  comment: string;
  minDate?: string;
  /** Cliente encontrado por teléfono (aviso «✓ nombre · N pedidos antes»). */
  found: FoundCustomer | null;
  /** DNI y nota guardados que se muestran mientras no se toquen; por defecto, los de `found`. */
  stored?: { dni: string | null; note: string | null } | null;
  /** null = aún no se buscó; false = no existe. */
  lookedUp: boolean | null;
  looking: boolean;
  errors: CustomerErrors;
  onPhone: (v: string) => void;
  onPhoneBlur: () => void;
  onCustomer: (patch: Partial<PosCustomer>) => void;
  onAddress: (v: string) => void;
  onSaveAddress: (v: boolean) => void;
  onDate: (v: string) => void;
  onComment: (v: string) => void;
}

const pedidos = (n: number) => `${n} ${n === 1 ? 'pedido' : 'pedidos'} antes`;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="p-card p-form">
      <h2 className="p-card-title">{title}</h2>
      <div className="p-form__grid">{children}</div>
    </section>
  );
}

export function CustomerStep(p: CustomerStepProps) {
  // R8: undefined = no tocado. Se muestra lo guardado del cliente, pero no se manda.
  const base = p.stored !== undefined ? p.stored : p.found;
  const dni = p.customer.dni ?? base?.dni ?? '';
  const note = p.customer.note ?? base?.note ?? '';

  return (
    <div className="p-steps-body">
      <Group title="Cliente">
        <div className="p-phone p-form__wide">
          <Field
            id={FIELD_IDS.phone}
            label="Teléfono"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="933 632 662"
            value={p.customer.phone}
            error={p.errors.phone}
            aria-busy={p.looking || undefined}
            onChange={(e) => p.onPhone(e.currentTarget.value)}
            onBlur={p.onPhoneBlur}
          />
          {p.looking && (
            <span className="p-phone__spin">
              <Spinner />
            </span>
          )}
          {p.found && (
            <p className="p-found" role="status">
              ✓ {p.found.name} · {pedidos(p.found.orderCount)}
            </p>
          )}
          {p.lookedUp === false && !p.looking && (
            <p className="p-field__msg">Cliente nuevo: se guarda al registrar el pedido.</p>
          )}
        </div>
        <Field
          id={FIELD_IDS.name}
          label="Nombre"
          autoComplete="off"
          value={p.customer.name}
          error={p.errors.name}
          onChange={(e) => p.onCustomer({ name: e.currentTarget.value })}
        />
        <Field
          id={FIELD_IDS.dni}
          label="DNI (opcional)"
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          value={dni}
          error={p.errors.dni}
          hint={p.errors.dni ? undefined : 'Solo si pide boleta con DNI.'}
          onChange={(e) => p.onCustomer({ dni: e.currentTarget.value })}
        />
        <Field
          label="Nota del cliente (opcional)"
          autoComplete="off"
          value={note}
          hint="Queda guardada para sus próximos pedidos."
          onChange={(e) => p.onCustomer({ note: e.currentTarget.value })}
        />
      </Group>

      <Group title="Entrega">
        <div className="p-form__wide">
          <Field
            id={FIELD_IDS.address}
            label="Dirección de entrega"
            autoComplete="off"
            value={p.deliveryAddress}
            error={p.errors.address}
            hint={p.found ? 'Sale la del cliente; puedes cambiarla solo para este pedido.' : undefined}
            onChange={(e) => p.onAddress(e.currentTarget.value)}
          />
          <label className="p-check">
            <input type="checkbox" checked={p.saveAddress} onChange={(e) => p.onSaveAddress(e.currentTarget.checked)} />
            <span>Usar también como dirección habitual</span>
          </label>
        </div>
        <Field
          id={FIELD_IDS.date}
          label="Fecha de entrega"
          type="date"
          min={p.minDate}
          value={p.deliveryDate}
          error={p.errors.date}
          onChange={(e) => p.onDate(e.currentTarget.value)}
        />
        <Field
          label="Comentario (opcional)"
          autoComplete="off"
          placeholder="Ej.: entregar después de las 4 p. m."
          value={p.comment}
          onChange={(e) => p.onComment(e.currentTarget.value)}
        />
      </Group>
    </div>
  );
}
