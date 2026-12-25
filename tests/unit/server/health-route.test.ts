import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isPanelApiPath, isPanelPath, needsActor } from '../../../src/server/auth/route-guard';
import type { Db } from '../../../src/server/db/client';
import { handleDbHealth, handleLiveness } from '../../../src/server/health/health-route';
import { createTestDb } from '../../helpers/test-db';

describe('GET /api/health (handleLiveness)', () => {
  it('responde 200 «ok» sin tocar la base y sin caché', async () => {
    const res = handleLiveness();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('GET /api/health/db (handleDbHealth)', () => {
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  afterAll(async () => close());

  it('con la base arriba responde 200 «ok» sin caché', async () => {
    const res = await handleDbHealth({ db });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('si la consulta falla responde 503 «error» sin detalles', async () => {
    const res = await handleDbHealth({ db: { execute: () => Promise.reject(new Error('caída')) } as never });
    expect(res.status).toBe(503);
    expect(await res.text()).toBe('error');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('si la base no contesta, responde 503 al vencer el límite', async () => {
    const started = Date.now();
    const res = await handleDbHealth({ db: { execute: () => new Promise(() => {}) } as never, timeoutMs: 50 });
    expect(res.status).toBe(503);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('ninguno de los dos pasa por el control de sesión del panel', () => {
    for (const path of ['/api/health', '/api/health/db']) {
      expect(isPanelPath(path)).toBe(false);
      expect(isPanelApiPath(path)).toBe(false);
      expect(needsActor(path)).toBe(false);
    }
  });
});
