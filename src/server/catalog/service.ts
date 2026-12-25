import { and, asc, eq, max } from 'drizzle-orm';
import { catalog as siteCatalog } from '../../data/catalog';
import { can } from '../../domain/permissions';
import type { Actor, OptionKind, PanelCatalog, PanelOption, PanelProduct, ProductKind } from '../../domain/types';
import type { Db } from '../db/client';
import { builderOptions, products } from '../db/schema';
import { DomainError } from '../errors';

const PRODUCT_KINDS: ProductKind[] = ['flavor', 'custom_roll', 'box'];
const OPTION_KINDS: OptionKind[] = ['filling', 'cover', 'topping'];

function assertCanManage(actor: Actor): void {
  if (!can(actor, 'catalog.manage')) {
    throw new DomainError('FORBIDDEN', 'No tienes permiso para manejar productos');
  }
}

function assertName(name: string): string {
  const clean = name.trim();
  if (!clean) throw new DomainError('INVALID', 'El nombre no puede estar vacío');
  return clean;
}

function assertPrice(price: number): void {
  if (!Number.isInteger(price) || price < 0) {
    throw new DomainError('INVALID', 'El precio debe ser un monto entero en céntimos, de 0 o más');
  }
}

// «Crema de maní» → «crema-de-mani»
function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'producto';
}

export async function getPanelCatalog(db: Db, opts: { includeHidden?: boolean } = {}): Promise<PanelCatalog> {
  const [productRows, optionRows] = await Promise.all([
    db.select().from(products).orderBy(asc(products.sort), asc(products.id)),
    db.select().from(builderOptions).orderBy(asc(builderOptions.sort), asc(builderOptions.id)),
  ]);
  const show = (visible: boolean) => opts.includeHidden || visible;
  return {
    products: productRows.filter((p) => show(p.visible)).map((p) => ({ ...p, kind: p.kind as ProductKind })),
    options: optionRows.filter((o) => show(o.visible)).map((o) => ({ ...o, kind: o.kind as OptionKind })),
    // El tope de toppings es una regla del catálogo de la web, no se edita desde el panel.
    maxToppings: siteCatalog.maxToppings,
  };
}

export async function saveProduct(
  db: Db,
  actor: Actor,
  input: { id?: string; name: string; kind: ProductKind; price: number; boxSize?: number | null },
): Promise<PanelProduct> {
  assertCanManage(actor);
  const name = assertName(input.name);
  assertPrice(input.price);
  if (!PRODUCT_KINDS.includes(input.kind)) throw new DomainError('INVALID', 'Tipo de producto no válido');
  let boxSize: number | null = null;
  if (input.kind === 'box') {
    if (!Number.isInteger(input.boxSize) || (input.boxSize as number) < 1) {
      throw new DomainError('INVALID', 'La caja necesita un tamaño de 1 o más');
    }
    boxSize = input.boxSize as number;
  }

  if (input.id) {
    const [row] = await db
      .update(products)
      .set({ name, kind: input.kind, price: input.price, boxSize })
      .where(eq(products.id, input.id))
      .returning();
    if (!row) throw new DomainError('NOT_FOUND', 'El producto no existe');
    return { ...row, kind: row.kind as ProductKind };
  }

  const base = slugify(name);
  let id = base;
  for (let n = 2; ; n++) {
    const [taken] = await db.select({ id: products.id }).from(products).where(eq(products.id, id));
    if (!taken) break;
    id = `${base}-${n}`;
  }
  const [{ top }] = await db.select({ top: max(products.sort) }).from(products);
  const [row] = await db
    .insert(products)
    .values({ id, name, kind: input.kind, price: input.price, boxSize, sort: (top ?? -1) + 1 })
    .returning();
  return { ...row, kind: row.kind as ProductKind };
}

export async function setProductVisible(db: Db, actor: Actor, id: string, visible: boolean): Promise<void> {
  assertCanManage(actor);
  const rows = await db.update(products).set({ visible }).where(eq(products.id, id)).returning({ id: products.id });
  if (rows.length === 0) throw new DomainError('NOT_FOUND', 'El producto no existe');
}

export async function saveOption(
  db: Db,
  actor: Actor,
  input: { kind: OptionKind; id?: string; name: string; price: number },
): Promise<PanelOption> {
  assertCanManage(actor);
  const name = assertName(input.name);
  assertPrice(input.price);
  if (!OPTION_KINDS.includes(input.kind)) throw new DomainError('INVALID', 'Tipo de opción no válido');

  if (input.id) {
    const [row] = await db
      .update(builderOptions)
      .set({ name, price: input.price })
      .where(and(eq(builderOptions.kind, input.kind), eq(builderOptions.id, input.id)))
      .returning();
    if (!row) throw new DomainError('NOT_FOUND', 'La opción no existe');
    return { ...row, kind: row.kind as OptionKind };
  }

  const base = slugify(name);
  let id = base;
  for (let n = 2; ; n++) {
    const [taken] = await db
      .select({ id: builderOptions.id })
      .from(builderOptions)
      .where(and(eq(builderOptions.kind, input.kind), eq(builderOptions.id, id)));
    if (!taken) break;
    id = `${base}-${n}`;
  }
  const [{ top }] = await db
    .select({ top: max(builderOptions.sort) })
    .from(builderOptions)
    .where(eq(builderOptions.kind, input.kind));
  const [row] = await db
    .insert(builderOptions)
    .values({ kind: input.kind, id, name, price: input.price, sort: (top ?? -1) + 1 })
    .returning();
  return { ...row, kind: row.kind as OptionKind };
}

export async function setOptionVisible(
  db: Db,
  actor: Actor,
  kind: OptionKind,
  id: string,
  visible: boolean,
): Promise<void> {
  assertCanManage(actor);
  const rows = await db
    .update(builderOptions)
    .set({ visible })
    .where(and(eq(builderOptions.kind, kind), eq(builderOptions.id, id)))
    .returning({ id: builderOptions.id });
  if (rows.length === 0) throw new DomainError('NOT_FOUND', 'La opción no existe');
}
