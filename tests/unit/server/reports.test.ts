import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { catalog } from '../../../src/data/catalog';
import type { Actor } from '../../../src/domain/types';
import { seedCatalog } from '../../../src/server/catalog/seed';
import type { Db } from '../../../src/server/db/client';
import { createOrder, setDelivery, voidOrder, type CreateOrderInput } from '../../../src/server/orders/service';
import { buildWorkbook } from '../../../src/server/reports/export';
import { getReport, validateRange } from '../../../src/server/reports/service';
import { reportRangeSchema } from '../../../src/actions/schemas';
import { createTestDb, insertUser } from '../../helpers/test-db';

let phoneSeq = 900200000;
const base = (over: Partial<CreateOrderInput> = {}): CreateOrderInput => ({
  customer: { phone: String(phoneSeq++), name: 'Rosa', dni: null, note: null },
  saveAddress: false,
  deliveryDate: '2026-12-12',
  deliveryAddress: 'Av. Lima 123',
  comment: null,
  paymentMethod: 'yape',
  paymentStatus: 'pending',
  lines: [{ kind: 'flavor', productId: 'clasico', qty: 2 }],
  ...over,
});

describe('reportes y exportación', () => {
  let db: Db;
  let close: () => Promise<void>;
  let admin: Actor;
  let seller: Actor;
  const range = { from: '2026-12-01', to: '2026-12-31' };

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    admin = await insertUser(db, 'admin', 'Admin');
    seller = await insertUser(db, 'sales', 'Ana');
    await seedCatalog(db, catalog);

    // A: 10-dic 10:00 Lima, pagado y entregado (cerrado)
    const a = await createOrder(db, seller, base({ paymentStatus: 'paid' }), new Date('2026-12-10T15:00:00Z'));
    await setDelivery(db, seller, a.id, 'on_the_way', new Date('2026-12-10T16:00:00Z'));
    await setDelivery(db, seller, a.id, 'delivered', new Date('2026-12-10T17:00:00Z'));
    // B: caja de 24, 23:30 Lima del 10-dic (04:30Z del 11)
    await createOrder(
      db,
      seller,
      base({
        customer: { phone: String(phoneSeq++), name: '=HYPERLINK("http://x","hola")', dni: null, note: null },
        lines: [{ kind: 'box', productId: 'caja-24-mini', qty: 1, flavors: [{ productId: 'clasico', qty: 20 }, { productId: 'nutella', qty: 4 }] }],
      }),
      new Date('2026-12-11T04:30:00Z'),
    );
    // C: se anula
    const c = await createOrder(db, admin, base(), new Date('2026-12-11T15:00:00Z'));
    await voidOrder(db, admin, c.id, 'Cliente canceló', new Date('2026-12-11T16:00:00Z'));
    // D: 11-dic, sin pagar
    await createOrder(db, admin, base({ paymentMethod: 'cash' }), new Date('2026-12-11T18:00:00Z'));
  });
  afterAll(() => close());

  it('totales, días de Lima y sabores de caja', async () => {
    const r = await getReport(db, admin, range);
    expect(r.totals.orders).toBe(3);
    expect(r.totals.voidedCount).toBe(1);
    expect(r.totals.closed).toBe(1);
    expect(r.totals.toDeliver).toBe(2);
    expect(r.totals.toCollect).toBeGreaterThan(0);
    expect(r.totals.toCollect).toBeLessThan(r.totals.sold);
    expect(r.totals.sold).toBe(r.byPayment.reduce((s, p) => s + p.total, 0));
    expect(r.byDay.find((d) => d.day === '2026-12-10')!.orders).toBe(2);
    expect(r.byDay).toHaveLength(31);
    expect(r.byDay.find((d) => d.day === '2026-12-05')).toMatchObject({ orders: 0, total: 0 });
    expect(r.boxFlavors.reduce((s, f) => s + f.minis, 0)).toBe(24);
    expect(r.bySeller.map((s) => s.name).sort()).toEqual(['Admin', 'Ana']);
  });

  it('rechaza un rango de más de 2 años, con mensaje en español', async () => {
    const tooLong = 'El rango no puede pasar de 2 años';
    await expect(getReport(db, admin, { from: '2024-01-01', to: '2026-01-02' })).rejects.toMatchObject({ code: 'INVALID', message: tooLong });
    expect(validateRange({ from: '2024-01-01', to: '2026-01-01' })).toBeUndefined();
    expect(() => validateRange({ from: '2024-02-29', to: '2026-03-01' })).toThrow(tooLong);
    const schema = reportRangeSchema.safeParse({ from: '2024-01-01', to: '2026-01-02' });
    expect(schema.success).toBe(false);
    expect(schema.error!.issues.map((i) => i.message)).toContain(tooLong);
    expect(reportRangeSchema.safeParse({ from: '2024-01-01', to: '2026-01-01' }).success).toBe(true);
  });

  it('rechaza roles sin permiso y rangos inválidos', async () => {
    await expect(getReport(db, seller, range)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(buildWorkbook(db, seller, range)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(getReport(db, admin, { from: '2026-12-31', to: '2026-12-01' })).rejects.toMatchObject({ code: 'INVALID' });
    await expect(getReport(db, admin, { from: "x'; drop", to: '2026-12-01' })).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('exporta dos hojas con fórmulas, anulados y texto literal', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildWorkbook(db, admin, range)) as unknown as ExcelJS.Buffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Pedidos', 'Detalle']);
    const ped = wb.getWorksheet('Pedidos')!;
    expect(ped.getRow(1).values).toContain('Sin IGV');
    expect(ped.rowCount).toBe(5);
    const row2 = ped.getRow(2);
    expect((row2.getCell(12).value as ExcelJS.CellFormulaValue).formula).toBe('K2/1.18');
    expect((row2.getCell(13).value as ExcelJS.CellFormulaValue).formula).toBe('K2-L2');
    // Resultado guardado junto a la fórmula: los visores del celular muestran el número sin recalcular.
    const total2 = row2.getCell(11).value as number;
    expect((row2.getCell(12).value as ExcelJS.CellFormulaValue).result).toBeCloseTo(total2 / 1.18, 10);
    expect((row2.getCell(13).value as ExcelJS.CellFormulaValue).result).toBeCloseTo(total2 - total2 / 1.18, 10);
    const det2 = wb.getWorksheet('Detalle')!.getRow(2);
    expect((det2.getCell(9).value as ExcelJS.CellFormulaValue).formula).toBe('F2*H2');
    expect((det2.getCell(9).value as ExcelJS.CellFormulaValue).result).toBeCloseTo(
      (det2.getCell(6).value as number) * (det2.getCell(8).value as number),
      10,
    );
    expect(row2.getCell(11).numFmt).toBe('"S/ "#,##0.00');
    expect(row2.getCell(3).value).toBeInstanceOf(Date);
    // el pedido A se creó 10:00 Lima: Excel muestra esa hora de pared
    expect((row2.getCell(2).value as Date).toISOString()).toBe('2026-12-10T10:00:00.000Z');
    const clientes = [2, 3, 4, 5].map((n) => ped.getRow(n).getCell(4).value);
    expect(clientes).toContain('=HYPERLINK("http://x","hola")');
    const anulados = [2, 3, 4, 5].filter((n) => ped.getRow(n).getCell(17).value === 'Sí');
    expect(anulados).toHaveLength(1);
    expect(wb.getWorksheet('Detalle')!.rowCount).toBe(5);
  });
});
