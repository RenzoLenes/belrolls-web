import type { Catalog } from '../../data/catalog';
import type { Db } from '../db/client';
import { builderOptions, products } from '../db/schema';

// Cajas con los precios del Excel 2025 (S/65.00 y S/81.30); ella los confirma desde Productos.
const BOXES = [
  { id: 'caja-24-mini', name: 'Caja de 24 mini roles', boxSize: 24, price: 6500 },
  { id: 'caja-30-mini', name: 'Caja de 30 mini roles', boxSize: 30, price: 8130 },
];

// Siembra el catálogo del panel desde el de la web. Idempotente: lo que ya existe
// (incluidos los cambios del admin) no se pisa.
export async function seedCatalog(db: Db, catalog: Catalog): Promise<{ inserted: number }> {
  const productRows: (typeof products.$inferInsert)[] = [];
  catalog.flavors.forEach((f) =>
    productRows.push({
      id: f.id,
      name: f.name,
      kind: 'flavor',
      price: f.price,
      image: f.image,
      sort: productRows.length,
    }),
  );
  productRows.push({
    id: 'rol-armado',
    name: 'Rol armado',
    kind: 'custom_roll',
    price: catalog.baseRollPrice,
    sort: productRows.length,
  });
  for (const b of BOXES) {
    productRows.push({ ...b, kind: 'box', sort: productRows.length });
  }

  const optionRows: (typeof builderOptions.$inferInsert)[] = [];
  const groups = [
    ['filling', catalog.fillings],
    ['cover', catalog.covers],
    ['topping', catalog.toppings],
  ] as const;
  for (const [kind, list] of groups) {
    list.forEach((o, i) => optionRows.push({ kind, id: o.id, name: o.name, price: o.price, sort: i }));
  }

  const p = await db.insert(products).values(productRows).onConflictDoNothing().returning({ id: products.id });
  const o = await db
    .insert(builderOptions)
    .values(optionRows)
    .onConflictDoNothing()
    .returning({ id: builderOptions.id });
  return { inserted: p.length + o.length };
}
