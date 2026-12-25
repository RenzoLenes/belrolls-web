import { Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatMoney } from '../../../domain/money';
import type { PanelCatalog, PanelProduct } from '../../../domain/types';
import { Button, Dialog } from '../ui';

interface BoxDialogProps {
  open: boolean;
  box: PanelProduct;
  catalog: PanelCatalog;
  images: Record<string, string>;
  onClose: () => void;
  onAdd: (flavors: { productId: string; qty: number }[]) => void;
}

// Reparte los roles de la caja entre los sabores. El store no revisa la suma:
// «Agregar» solo se habilita cuando da exacto el tamaño de la caja.
export function BoxDialog({ open, box, catalog, images, onClose, onAdd }: BoxDialogProps) {
  const size = box.boxSize ?? 0;
  const flavors = catalog.products.filter((p) => p.kind === 'flavor');
  const [qty, setQty] = useState<Record<string, number>>({});

  useEffect(() => {
    if (open) setQty({});
  }, [open]);

  const sum = Object.values(qty).reduce((a, b) => a + b, 0);
  const left = size - sum;
  // Nunca pasa del tamaño: lo que sobra se recorta.
  const set = (id: string, n: number) =>
    setQty((q) => {
      const others = Object.values(q).reduce((a, b) => a + b, 0) - (q[id] ?? 0);
      const clamped = Math.max(0, Math.min(Number.isFinite(n) ? Math.floor(n) : 0, size - others));
      return { ...q, [id]: clamped };
    });

  const add = () =>
    onAdd(flavors.filter((f) => (qty[f.id] ?? 0) > 0).map((f) => ({ productId: f.id, qty: qty[f.id] })));

  return (
    <Dialog
      open={open}
      title={box.name}
      subtitle={`${formatMoney(box.price)} · reparte los ${size} roles entre los sabores`}
      onClose={onClose}
      footer={
        <>
          <div className="p-box-count" aria-live="polite">
            <strong className="p-num">{`${sum} de ${size}`}</strong>
            <small>{left === 0 ? 'Caja completa' : `Faltan ${left}`}</small>
          </div>
          <Button variant="primary" size="lg" disabled={sum !== size || size === 0} onClick={add}>
            Agregar
          </Button>
        </>
      }
    >
      <div className="p-meter" aria-hidden="true">
        <span style={{ width: `${size ? (sum / size) * 100 : 0}%` }} />
      </div>
      <ul className="p-box-list">
        {flavors.map((f) => {
          const n = qty[f.id] ?? 0;
          return (
            <li key={f.id} className={n > 0 ? 'is-on' : undefined}>
              {images[f.id] ? (
                <img src={images[f.id]} alt="" className="p-box-list__img" />
              ) : (
                <span className="p-box-list__img" aria-hidden="true" />
              )}
              <span className="p-box-list__name">{f.name}</span>
              <span className="p-stepper">
                <button type="button" aria-label={`Quitar ${f.name}`} disabled={n === 0} onClick={() => set(f.id, n - 1)}>
                  <Minus size={18} strokeWidth={2} aria-hidden="true" />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={size}
                  aria-label={`Cantidad de ${f.name}`}
                  value={n}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => set(f.id, e.currentTarget.value === '' ? 0 : Number(e.currentTarget.value))}
                />
                <button type="button" aria-label={`Sumar ${f.name}`} disabled={left === 0} onClick={() => set(f.id, n + 1)}>
                  <Plus size={18} strokeWidth={2} aria-hidden="true" />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
