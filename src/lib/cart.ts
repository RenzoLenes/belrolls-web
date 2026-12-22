import type { Catalog } from '../data/catalog';

export type RollSpec =
  | { kind: 'custom'; fillingId: string; coverId: string; toppingIds: string[] }
  | { kind: 'flavor'; flavorId: string };
export type CartLine = { key: string; qty: number; spec: RollSpec };
export type Cart = CartLine[];

const MAX_QTY = 24;

const clampQty = (qty: number): number => Math.min(MAX_QTY, Math.max(0, Math.floor(qty)));

// Clave estable: los toppings se ordenan para que el orden de elección no importe.
export function lineKey(spec: RollSpec): string {
  if (spec.kind === 'flavor') return `flavor:${spec.flavorId}`;
  return `custom:${spec.fillingId}:${spec.coverId}:${[...spec.toppingIds].sort().join(',')}`;
}

export function addRoll(cart: Cart, spec: RollSpec): Cart {
  const key = lineKey(spec);
  if (cart.some((line) => line.key === key)) {
    return cart.map((line) => (line.key === key ? { ...line, qty: clampQty(line.qty + 1) } : line));
  }
  return [...cart, { key, qty: 1, spec }];
}

// 0 elimina la línea; el máximo es 24.
export function setQty(cart: Cart, key: string, qty: number): Cart {
  const next = clampQty(Number.isFinite(qty) ? qty : 0);
  if (next === 0) return cart.filter((line) => line.key !== key);
  return cart.map((line) => (line.key === key ? { ...line, qty: next } : line));
}

export function serializeCart(cart: Cart): string {
  return JSON.stringify(cart);
}

const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

// Un rol guardado sin relleno (pedidos anteriores al paso Relleno) se toma como el relleno incluido.
function parseSpec(v: unknown, catalog: Catalog): RollSpec | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Record<string, unknown>;
  if (s.kind === 'flavor' && typeof s.flavorId === 'string') return { kind: 'flavor', flavorId: s.flavorId };
  if (s.kind === 'custom' && typeof s.coverId === 'string' && isStringArray(s.toppingIds)) {
    // Sin repetidos: un topping cuenta una sola vez.
    const fillingId = typeof s.fillingId === 'string' ? s.fillingId : (catalog.fillings[0]?.id ?? '');
    return { kind: 'custom', fillingId, coverId: s.coverId, toppingIds: [...new Set(s.toppingIds)] };
  }
  return null;
}

// Devuelve el nombre del primer producto no disponible, o null si el rol sigue vigente.
function unavailableName(spec: RollSpec, catalog: Catalog): string | null {
  if (spec.kind === 'flavor') {
    const flavor = catalog.flavors.find((f) => f.id === spec.flavorId);
    return !flavor ? 'un producto' : flavor.available ? null : flavor.name;
  }
  const filling = catalog.fillings.find((f) => f.id === spec.fillingId);
  if (!filling) return 'un producto';
  if (!filling.available) return filling.name;
  const cover = catalog.covers.find((c) => c.id === spec.coverId);
  if (!cover) return 'un producto';
  if (!cover.available) return cover.name;
  for (const id of spec.toppingIds) {
    const topping = catalog.toppings.find((t) => t.id === id);
    if (!topping) return 'un producto';
    if (!topping.available) return topping.name;
  }
  return null;
}

// Valida lo guardado: ignora basura y retira líneas con productos ausentes o deshabilitados.
export function restoreCart(raw: string | null, catalog: Catalog): { cart: Cart; removed: string[] } {
  const empty = { cart: [] as Cart, removed: [] as string[] };
  if (!raw) return empty;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (!Array.isArray(data)) return empty;

  let cart: Cart = [];
  const removed: string[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const spec = parseSpec((item as Record<string, unknown>).spec, catalog);
    if (!spec) continue;
    if (spec.kind === 'custom' && spec.toppingIds.length > catalog.maxToppings) continue;
    const bad = unavailableName(spec, catalog);
    if (bad) {
      if (!removed.includes(bad)) removed.push(bad);
      continue;
    }
    const qty = Number((item as Record<string, unknown>).qty);
    if (!Number.isFinite(qty)) continue;
    const q = Math.min(MAX_QTY, Math.max(1, Math.floor(qty)));
    const key = lineKey(spec);
    const existing = cart.find((line) => line.key === key);
    if (existing) cart = cart.map((line) => (line.key === key ? { ...line, qty: Math.min(MAX_QTY, line.qty + q) } : line));
    else cart.push({ key, qty: q, spec });
  }
  return { cart, removed };
}
