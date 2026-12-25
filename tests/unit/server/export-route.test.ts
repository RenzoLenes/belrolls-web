import ExcelJS from 'exceljs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { catalog } from '../../../src/data/catalog';
import type { Actor } from '../../../src/domain/types';
import { seedCatalog } from '../../../src/server/catalog/seed';
import type { Db } from '../../../src/server/db/client';
import { handleExport, STATUS } from '../../../src/server/reports/export-route';
import { createTestDb, insertUser } from '../../helpers/test-db';

describe('GET /api/panel/export (handleExport)', () => {
  let db: Db;
  let close: () => Promise<void>;
  let admin: Actor;
  let seller: Actor;
  let logistics: Actor;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    admin = await insertUser(db, 'admin', 'Admin');
    seller = await insertUser(db, 'sales', 'Ana');
    logistics = await insertUser(db, 'logistics', 'Luis');
    await seedCatalog(db, catalog);
  });
  afterAll(async () => close());

  const call = (actor: Actor | null, qs: string) =>
    handleExport({ db, actor, url: new URL(`http://localhost/api/panel/export${qs}`) });
  const valid = '?from=2026-12-01&to=2026-12-31';

  it('sin actor responde 401 JSON', async () => {
    const res = await call(null, valid);
    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ error: 'No has iniciado sesión' });
  });

  it('ventas y logística reciben 403', async () => {
    for (const actor of [seller, logistics]) {
      const res = await call(actor, valid);
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'No tienes permiso para ver reportes' });
    }
  });

  it('un rango inválido responde 400 JSON', async () => {
    for (const qs of ['', '?from=01/12/2026&to=2026-12-31', '?from=2026-12-31&to=2026-12-01']) {
      const res = await call(admin, qs);
      expect(res.status).toBe(400);
      expect(res.headers.get('content-type')).toContain('application/json');
      expect(typeof (await res.json()).error).toBe('string');
    }
  });

  it('admin con rango válido recibe el Excel', async () => {
    const res = await call(admin, valid);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="belrolls-ventas-2026-12-01-a-2026-12-31.xlsx"',
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await res.arrayBuffer()) as never);
    expect(wb.worksheets.length).toBeGreaterThan(0);
  });

  it('un error que no es de dominio responde 500 genérico y se registra', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = { select: () => { throw new Error('select * from orders: boom'); } } as unknown as Db;
    const res = await handleExport({ db: broken, actor: admin, url: new URL(`http://x/e${valid}`) });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Ocurrió un error, intenta de nuevo' });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('mapea cada código de dominio a su estado HTTP', () => {
    expect(STATUS).toEqual({ FORBIDDEN: 403, NOT_FOUND: 404, INVALID: 400, CONFLICT: 409 });
  });
});
