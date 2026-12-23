import { useEffect, useId, useState } from 'react';
import { formatMoney } from '../../../domain/money';
import { lineListUnitPrice } from '../../../domain/pricing';
import type { OptionKind, PanelCatalog, PanelProduct } from '../../../domain/types';
import type { CustomRollSpec } from '../stores/pos-store';
import { Button, Chip, Dialog } from '../ui';

interface CustomRollDialogProps {
  open: boolean;
  product: PanelProduct;
  catalog: PanelCatalog;
  onClose: () => void;
  onAdd: (spec: CustomRollSpec) => void;
}

const GROUPS: { kind: OptionKind; label: string }[] = [
  { kind: 'filling', label: 'Relleno' },
  { kind: 'cover', label: 'Cobertura' },
  { kind: 'topping', label: 'Topping' },
];

// Toggle con tope: si ya hay `max` elegidos, el nuevo reemplaza al más antiguo.
export function toggleCapped(list: string[], id: string, max: number): string[] {
  if (list.includes(id)) return list.filter((x) => x !== id);
  if (max <= 0) return list;
  const next = [...list, id];
  return next.length > max ? next.slice(next.length - max) : next;
}

export function CustomRollDialog({ open, product, catalog, onClose, onAdd }: CustomRollDialogProps) {
  // El primer relleno es el incluido en el precio base: sale elegido.
  const firstFilling = catalog.options.find((o) => o.kind === 'filling')?.id ?? '';
  const [fillingId, setFillingId] = useState(firstFilling);
  const [coverId, setCoverId] = useState('');
  const [toppingIds, setToppingIds] = useState<string[]>([]);
  const ids = useId();

  // Cada vez que se abre, empieza de cero.
  useEffect(() => {
    if (!open) return;
    setFillingId(firstFilling);
    setCoverId('');
    setToppingIds([]);
  }, [open, firstFilling]);

  const max = catalog.maxToppings;
  const price = lineListUnitPrice(
    { kind: 'custom_roll', productId: product.id, qty: 1, fillingId, coverId, toppingIds },
    catalog,
  );
  const ready = Boolean(fillingId && coverId);

  const selected = (kind: OptionKind, id: string) =>
    kind === 'filling' ? fillingId === id : kind === 'cover' ? coverId === id : toppingIds.includes(id);
  const choose = (kind: OptionKind, id: string) => {
    if (kind === 'filling') setFillingId(id);
    else if (kind === 'cover') setCoverId(id);
    else setToppingIds((t) => toggleCapped(t, id, max));
  };

  return (
    <Dialog
      open={open}
      title={product.name}
      subtitle={`Base ${formatMoney(product.price)} · 1 relleno, 1 cobertura y hasta ${max} topping`}
      onClose={onClose}
      footer={
        <>
          <strong className="p-num">{formatMoney(price)}</strong>
          <Button
            variant="primary"
            size="lg"
            disabled={!ready}
            onClick={() => onAdd({ productId: product.id, fillingId, coverId, toppingIds })}
          >
            Agregar al pedido
          </Button>
        </>
      }
    >
      {GROUPS.map((g) => {
        const options = catalog.options.filter((o) => o.kind === g.kind);
        if (options.length === 0) return null;
        const labelId = `${ids}-${g.kind}`;
        return (
          <div key={g.kind} className="p-opt">
            <p className="p-opt__label">
              <span id={labelId}>{g.label}</span>
              {g.kind === 'topping' && <small>Opcional · hasta {max}</small>}
              {g.kind === 'cover' && !coverId && <small>Elige una</small>}
            </p>
            <div className="p-chips" role="group" aria-labelledby={labelId}>
              {options.map((o) => (
                <Chip key={o.id} selected={selected(g.kind, o.id)} extraPrice={o.price} onToggle={() => choose(g.kind, o.id)}>
                  {o.name}
                </Chip>
              ))}
            </div>
          </div>
        );
      })}
    </Dialog>
  );
}
