import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '../../../src/domain/types';
import { catalog } from '../../../src/data/catalog';
import { seedCatalog } from '../../../src/server/catalog/seed';
import {
  getPanelCatalog,
  saveOption,
  saveProduct,
  setOptionVisible,
  setProductVisible,
} from '../../../src/server/catalog/service';
import type { Db } from '../../../src/server/db/client';
import { createTestDb, insertUser } from '../../helpers/test-db';

describe('catálogo del panel', () => {
  let db: Db;
  let close: () => Promise<void>;
  let admin: Actor;
  let seller: Actor;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    admin = await insertUser(db, 'admin');
    seller = await insertUser(db, 'sales');
  });
  afterAll(() => close());

  it('siembra desde el catálogo de la web', async () => {
    const r = await seedCatalog(db, catalog);
    expect(r.inserted).toBeGreaterThan(0);
    const c = await getPanelCatalog(db);
    expect(c.products.filter((p) => p.kind === 'flavor').map((p) => p.id)).toEqual(catalog.flavors.map((f) => f.id));
    expect(c.products.find((p) => p.id === 'nutella')!.price).toBe(2100);
    expect(c.products.find((p) => p.id === 'rol-armado')).toMatchObject({ kind: 'custom_roll', price: catalog.baseRollPrice });
    expect(c.products.find((p) => p.id === 'caja-24-mini')).toMatchObject({ kind: 'box', boxSize: 24, price: 6500 });
    expect(c.products.find((p) => p.id === 'caja-30-mini')).toMatchObject({ kind: 'box', boxSize: 30, price: 8130 });
    expect(c.options.filter((o) => o.kind === 'filling').length).toBe(catalog.fillings.length);
    expect(c.options.filter((o) => o.kind === 'cover').length).toBe(catalog.covers.length);
    expect(c.options.filter((o) => o.kind === 'topping').length).toBe(catalog.toppings.length);
    expect(c.maxToppings).toBe(1);
  });

  it('volver a sembrar no pisa cambios del admin', async () => {
    await saveProduct(db, admin, { id: 'nutella', name: 'Nutella', kind: 'flavor', price: 2300 });
    const r = await seedCatalog(db, catalog);
    expect(r.inserted).toBe(0);
    expect((await getPanelCatalog(db)).products.find((p) => p.id === 'nutella')!.price).toBe(2300);
  });

  it('oculta productos y opciones salvo includeHidden', async () => {
    await setProductVisible(db, admin, 'pistacho', false);
    expect((await getPanelCatalog(db)).products.some((p) => p.id === 'pistacho')).toBe(false);
    expect((await getPanelCatalog(db, { includeHidden: true })).products.some((p) => p.id === 'pistacho')).toBe(true);

    const first = catalog.fillings[0];
    await setOptionVisible(db, admin, 'filling', first.id, false);
    const visible = await getPanelCatalog(db);
    expect(visible.options.some((o) => o.kind === 'filling' && o.id === first.id)).toBe(false);
    // el mismo id en otro tipo no se ve afectado
    expect(visible.options.length).toBe(
      catalog.fillings.length + catalog.covers.length + catalog.toppings.length - 1,
    );
  });

  it('crea productos con slug y sufijo si ya existe', async () => {
    const a = await saveProduct(db, admin, { name: 'Crema de maní', kind: 'flavor', price: 1900 });
    expect(a.id).toBe('crema-de-mani');
    const b = await saveProduct(db, admin, { name: 'Crema de maní', kind: 'flavor', price: 1900 });
    expect(b.id).toBe('crema-de-mani-2');
    const box = await saveProduct(db, admin, { name: 'Caja de 12', kind: 'box', price: 3500, boxSize: 12 });
    expect(box).toMatchObject({ kind: 'box', boxSize: 12 });
    const opt = await saveOption(db, admin, { kind: 'topping', name: 'Coco rallado', price: 100 });
    expect(opt).toMatchObject({ kind: 'topping', id: 'coco-rallado', price: 100 });
  });

  it('valida la entrada', async () => {
    await expect(saveProduct(db, admin, { name: '  ', kind: 'flavor', price: 100 })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(saveProduct(db, admin, { name: 'X', kind: 'flavor', price: 10.5 })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(saveProduct(db, admin, { name: 'X', kind: 'flavor', price: -1 })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(saveProduct(db, admin, { name: 'X', kind: 'box', price: 100 })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(saveProduct(db, admin, { name: 'X', kind: 'box', price: 100, boxSize: 0 })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(saveOption(db, admin, { kind: 'cover', name: '', price: 0 })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(saveProduct(db, admin, { id: 'no-existe', name: 'X', kind: 'flavor', price: 1 })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('solo el admin maneja el catálogo', async () => {
    await expect(saveProduct(db, seller, { name: 'X', kind: 'flavor', price: 100 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(setProductVisible(db, seller, 'nutella', false)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(saveOption(db, seller, { kind: 'cover', name: 'X', price: 0 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(setOptionVisible(db, seller, 'cover', 'x', true)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
