import { useState } from 'react';
import type { PanelCatalog, PanelProduct, ProductKind } from '../../../domain/types';
import type { CartLine, CustomRollSpec } from '../stores/pos-store';
import { ProductTile, Tabs } from '../ui';
import { BoxDialog } from './BoxDialog';
import { CustomRollDialog } from './CustomRollDialog';

interface ProductsStepProps {
  catalog: PanelCatalog;
  images: Record<string, string>;
  lines: CartLine[];
  onAddFlavor: (productId: string) => void;
  onAddCustomRoll: (spec: CustomRollSpec) => void;
  onAddBox: (productId: string, flavors: { productId: string; qty: number }[]) => void;
}

const TABS: { id: ProductKind; label: string; hint: string }[] = [
  { id: 'flavor', label: 'Sabores', hint: 'Cada toque suma uno al pedido.' },
  { id: 'custom_roll', label: 'Rol armado', hint: 'Tócalo para elegir relleno, cobertura y topping.' },
  { id: 'box', label: 'Cajas', hint: 'Tócala para repartir los sabores.' },
];

export function ProductsStep({ catalog, images, lines, onAddFlavor, onAddCustomRoll, onAddBox }: ProductsStepProps) {
  const [tab, setTab] = useState<ProductKind>('flavor');
  const [rollFor, setRollFor] = useState<PanelProduct | null>(null);
  const [boxFor, setBoxFor] = useState<PanelProduct | null>(null);

  const list = catalog.products.filter((p) => p.kind === tab);
  // «Exclusivo»: los sabores que cuestan más que el sabor más barato (S/ 21 frente a S/ 16).
  const flavorPrices = catalog.products.filter((p) => p.kind === 'flavor').map((p) => p.price);
  const basePrice = flavorPrices.length ? Math.min(...flavorPrices) : 0;
  const countOf = (p: PanelProduct) =>
    lines.filter((l) => l.productId === p.id && l.kind === p.kind).reduce((n, l) => n + l.qty, 0);
  const current = TABS.find((t) => t.id === tab)!;

  const tap = (p: PanelProduct) => {
    if (p.kind === 'flavor') onAddFlavor(p.id);
    else if (p.kind === 'custom_roll') setRollFor(p);
    else setBoxFor(p);
  };

  return (
    <section aria-label="Productos">
      <Tabs tabs={TABS} value={tab} onChange={(id) => setTab(id as ProductKind)} />
      <p className="p-hint">{current.hint}</p>
      <div className="p-grid" role="tabpanel" aria-label={current.label}>
        {list.map((p) => (
          <ProductTile
            key={p.id}
            name={p.name}
            price={p.price}
            image={images[p.id]}
            placeholder={p.kind === 'box' && p.boxSize ? String(p.boxSize) : undefined}
            exclusive={p.kind === 'flavor' && p.price > basePrice}
            count={countOf(p)}
            onAdd={() => tap(p)}
          />
        ))}
        {list.length === 0 && <p className="p-empty">No hay productos a la venta en esta pestaña.</p>}
      </div>

      {rollFor && (
        <CustomRollDialog
          open
          product={rollFor}
          catalog={catalog}
          onClose={() => setRollFor(null)}
          onAdd={(spec) => {
            onAddCustomRoll(spec);
            setRollFor(null);
          }}
        />
      )}
      {boxFor && (
        <BoxDialog
          open
          box={boxFor}
          catalog={catalog}
          images={images}
          onClose={() => setBoxFor(null)}
          onAdd={(flavors) => {
            onAddBox(boxFor.id, flavors);
            setBoxFor(null);
          }}
        />
      )}
    </section>
  );
}
