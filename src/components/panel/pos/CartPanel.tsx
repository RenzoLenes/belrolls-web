import { ChevronUp, Minus, Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { formatMoney } from '../../../domain/money';
import type { PanelCatalog } from '../../../domain/types';
import type { CartLine } from '../stores/pos-store';
import { Button } from '../ui';
import { describeLine, parseSoles } from './format';

interface CartPanelProps {
  catalog: PanelCatalog;
  lines: CartLine[];
  total: number;
  count: number;
  onQty: (key: string, qty: number) => void;
  onPrice: (key: string, cents: number) => void;
  /** Botón principal del paso (no hay en el paso de pago). */
  action?: { label: string; onClick: () => void; disabled?: boolean };
  /** En el paso de pago el resumen ya lista todo: en el celular la barra se oculta. */
  hideOnMobile?: boolean;
}

const units = (n: number) => `${n} ${n === 1 ? 'producto' : 'productos'}`;

// Precio cobrado por unidad: se toca para cambiarlo (descuentos, cortesías).
function PriceEditor({ line, name, onPrice }: { line: CartLine; name: string; onPrice: (cents: number) => void }) {
  const charged = line.unitPrice ?? line.listUnitPrice;
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const cents = parseSoles(text);
    if (cents !== null) onPrice(cents);
    setText(null);
  };
  if (text !== null) {
    return (
      <input
        className="p-input p-line__price-input"
        inputMode="decimal"
        aria-label={`Precio cobrado por unidad de ${name}`}
        value={text}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setText(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setText(null);
        }}
      />
    );
  }
  const changed = charged !== line.listUnitPrice;
  return (
    <button
      type="button"
      className="p-line__price"
      aria-label={`Cambiar el precio cobrado, ahora ${formatMoney(charged)} cada uno`}
      onClick={() => setText((charged / 100).toFixed(2))}
    >
      <span className="p-line__price-now">{formatMoney(charged)} c/u</span>
      {changed && <s>{formatMoney(line.listUnitPrice)}</s>}
    </button>
  );
}

export function CartPanel({ catalog, lines, total, count, onQty, onPrice, action, hideOnMobile }: CartPanelProps) {
  // En el celular el carrito es una barra fija abajo; al tocarla se despliega.
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <aside
      className={hideOnMobile ? 'p-cart p-cart--desk-only' : 'p-cart'}
      aria-label="Pedido"
      role="region"
      data-open={(open && lines.length > 0) || undefined}
    >
      <h2 className="p-cart__title p-card-title">
        Pedido <span>{units(count)}</span>
      </h2>
      {lines.length > 0 && (
        <button
          type="button"
          className="p-cart__toggle"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronUp size={20} strokeWidth={2} aria-hidden="true" />
          {open ? 'Ocultar pedido' : `Ver pedido · ${units(count)}`}
        </button>
      )}

      <div className="p-cart__lines" id={listId}>
        {lines.length === 0 && <p className="p-empty">Toca un producto para agregarlo.</p>}
        {lines.map((l) => {
          const { name, detail } = describeLine(l, catalog);
          const charged = l.unitPrice ?? l.listUnitPrice;
          return (
            <div key={l.key} className="p-line">
              <div className="p-line__top">
                <strong>{name}</strong>
                <span className="p-num">{formatMoney(l.qty * charged)}</span>
              </div>
              {detail && <small className="p-line__detail">{detail}</small>}
              <div className="p-line__bottom">
                <span className="p-stepper">
                  <button
                    type="button"
                    aria-label={l.qty === 1 ? `Quitar ${name} del pedido` : `Restar uno de ${name}`}
                    onClick={() => onQty(l.key, l.qty - 1)}
                  >
                    {l.qty === 1 ? (
                      <Trash2 size={17} strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Minus size={18} strokeWidth={2} aria-hidden="true" />
                    )}
                  </button>
                  <span className="p-stepper__n" aria-label={`${l.qty} de ${name}`}>
                    {l.qty}
                  </span>
                  <button type="button" aria-label={`Sumar uno de ${name}`} onClick={() => onQty(l.key, l.qty + 1)}>
                    <Plus size={18} strokeWidth={2} aria-hidden="true" />
                  </button>
                </span>
                <PriceEditor line={l} name={name} onPrice={(cents) => onPrice(l.key, cents)} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-cart__total">
        <span>Total</span>
        <span className="p-num">{formatMoney(total)}</span>
      </div>
      {action && (
        <Button variant="primary" size="lg" className="p-cart__go" disabled={action.disabled} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </aside>
  );
}
