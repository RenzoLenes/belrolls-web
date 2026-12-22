import type { Catalog } from '../data/catalog';
import type { StoreSettings } from '../data/store-settings';
import type { Cart, RollSpec } from './cart';

export function formatSoles(cents: number): string {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

// Para textos corridos: «S/ 35» si no hay céntimos, si no igual que formatSoles.
export function formatSolesShort(cents: number): string {
  return cents % 100 === 0 ? `S/ ${cents / 100}` : formatSoles(cents);
}

function find<T extends { id: string }>(list: T[], id: string, what: string): T {
  const item = list.find((x) => x.id === id);
  if (!item) throw new Error(`Producto desconocido (${what}): ${id}`);
  return item;
}

export function unitPrice(spec: RollSpec, catalog: Catalog): number {
  if (spec.kind === 'flavor') return find(catalog.flavors, spec.flavorId, 'sabor').price;
  const filling = find(catalog.fillings, spec.fillingId, 'relleno');
  const cover = find(catalog.covers, spec.coverId, 'cobertura');
  return spec.toppingIds.reduce(
    (sum, id) => sum + find(catalog.toppings, id, 'topping').price,
    catalog.baseRollPrice + filling.price + cover.price,
  );
}

export function cartTotal(cart: Cart, catalog: Catalog): number {
  return cart.reduce((sum, line) => sum + unitPrice(line.spec, catalog) * line.qty, 0);
}

export function rollCount(cart: Cart): number {
  return cart.reduce((sum, line) => sum + line.qty, 0);
}

// Céntimos que faltan para el envío gratis; 0 si ya lo tiene.
export function amountUntilFreeShipping(cart: Cart, catalog: Catalog, settings: StoreSettings): number {
  return Math.max(0, settings.freeShippingMin - cartTotal(cart, catalog));
}

export function describeRoll(spec: RollSpec, catalog: Catalog): string {
  if (spec.kind === 'flavor') return find(catalog.flavors, spec.flavorId, 'sabor').name;
  const filling = find(catalog.fillings, spec.fillingId, 'relleno');
  const cover = find(catalog.covers, spec.coverId, 'cobertura');
  // Solo el relleno incluido (el primero del catálogo) no se nombra; cualquier otro sí, cueste lo que cueste.
  const head = filling.id !== catalog.fillings[0].id ? `${cover.name}, relleno de ${filling.name.toLowerCase()}` : cover.name;
  // Orden del catálogo, sin importar el orden elegido.
  const names = catalog.toppings
    .filter((t) => spec.toppingIds.includes(t.id))
    .map((t) => t.name.toLowerCase());
  if (names.length === 0) return `Rol armado: ${head}`;
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return `Rol armado: ${head}${filling.id !== catalog.fillings[0].id ? ',' : ''} con ${list}`;
}
