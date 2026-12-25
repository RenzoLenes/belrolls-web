import type { LineInput, PanelCatalog, PanelOption, OptionKind } from './types';

function visibleOption(cat: PanelCatalog, kind: OptionKind, id: string): PanelOption | undefined {
  return cat.options.find((o) => o.kind === kind && o.id === id && o.visible);
}

// Precio de lista de una unidad. No valida: úsalo después de validateLine.
export function lineListUnitPrice(line: LineInput, catalog: PanelCatalog): number {
  const base = catalog.products.find((p) => p.id === line.productId)?.price ?? 0;
  if (line.kind !== 'custom_roll') return base;
  const extra = (kind: OptionKind, id: string) =>
    catalog.options.find((o) => o.kind === kind && o.id === id)?.price ?? 0;
  return (
    base +
    extra('filling', line.fillingId) +
    extra('cover', line.coverId) +
    line.toppingIds.reduce((sum, id) => sum + extra('topping', id), 0)
  );
}

// Devuelve el mensaje de error en español, o null si la línea es válida.
export function validateLine(line: LineInput, catalog: PanelCatalog): string | null {
  if (!Number.isInteger(line.qty) || line.qty < 1) return 'La cantidad debe ser al menos 1';
  if (line.unitPrice !== undefined && (!Number.isInteger(line.unitPrice) || line.unitPrice < 0)) {
    return 'El precio no puede ser negativo';
  }
  const product = catalog.products.find((p) => p.id === line.productId);
  if (!product || !product.visible || product.kind !== line.kind) return 'Producto desconocido';

  if (line.kind === 'custom_roll') {
    if (!visibleOption(catalog, 'filling', line.fillingId)) return 'Opción desconocida';
    if (!visibleOption(catalog, 'cover', line.coverId)) return 'Opción desconocida';
    if (line.toppingIds.length > catalog.maxToppings) return `Máximo ${catalog.maxToppings} topping`;
    if (line.toppingIds.some((id) => !visibleOption(catalog, 'topping', id))) return 'Opción desconocida';
  }

  if (line.kind === 'box') {
    let total = 0;
    for (const f of line.flavors) {
      const flavor = catalog.products.find((p) => p.id === f.productId);
      if (!flavor || !flavor.visible || flavor.kind !== 'flavor') return 'Producto desconocido';
      if (!Number.isInteger(f.qty) || f.qty < 1) return 'La cantidad debe ser al menos 1';
      total += f.qty;
    }
    const size = product.boxSize ?? 0;
    if (total !== size) return `La caja lleva ${size} roles y elegiste ${total}`;
  }
  return null;
}

export function orderTotal(lines: { qty: number; unitPrice: number }[]): number {
  return lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
}
