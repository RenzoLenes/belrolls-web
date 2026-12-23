import { describe, expect, it } from 'vitest';
import { checkTestDatabaseUrl, isTestDatabaseName } from '../../scripts/e2e-database-guard';

// El script de las e2e borra la base: solo puede aceptar una cuyo nombre termine en `_test`,
// y ese nombre tiene que ser el mismo con que se conecta postgres.js.
const BASE = 'postgres://belrolls:belrolls@127.0.0.1:5437';

describe('checkTestDatabaseUrl', () => {
  it('acepta una base que termina en _test y devuelve su nombre', () => {
    expect(checkTestDatabaseUrl(`${BASE}/belrolls_test`)).toEqual({ ok: true, database: 'belrolls_test' });
    expect(checkTestDatabaseUrl(`postgresql://u:p@db:5432/otra_test`)).toEqual({ ok: true, database: 'otra_test' });
  });

  it('rechaza una base que no termina en _test', () => {
    for (const name of ['belrolls', 'belrolls_testing', 'test', '_test_x']) {
      expect(checkTestDatabaseUrl(`${BASE}/${name}`).ok).toBe(false);
    }
  });

  it('rechaza ?dbname= y ?db=, con los que postgres.js se conectaría a otra base', () => {
    expect(checkTestDatabaseUrl(`${BASE}/belrolls_test?dbname=belrolls`).ok).toBe(false);
    expect(checkTestDatabaseUrl(`${BASE}/belrolls_test?db=belrolls`).ok).toBe(false);
    expect(checkTestDatabaseUrl(`${BASE}/belrolls_test?sslmode=disable`).ok).toBe(false);
    expect(checkTestDatabaseUrl(`${BASE}/belrolls_test?`).ok).toBe(false);
    expect(checkTestDatabaseUrl(`${BASE}/belrolls_test#x`).ok).toBe(false);
  });

  it('rechaza la barra final y nombres con barra', () => {
    expect(checkTestDatabaseUrl(`${BASE}/belrolls_test/`).ok).toBe(false);
    expect(checkTestDatabaseUrl(`${BASE}/belrolls/x_test`).ok).toBe(false);
    expect(checkTestDatabaseUrl(`${BASE}/belrolls%2Fx_test`).ok).toBe(false);
  });

  it('decodifica el nombre y conecta con el decodificado', () => {
    expect(checkTestDatabaseUrl(`${BASE}/belrolls%5Ftest`)).toEqual({ ok: true, database: 'belrolls_test' });
    expect(checkTestDatabaseUrl(`${BASE}/belrolls%5Fx`).ok).toBe(false);
    expect(checkTestDatabaseUrl(`${BASE}/belrolls%E0_test`).ok).toBe(false);
  });

  it('rechaza lo que no es una URL de Postgres con nombre de base', () => {
    for (const url of [undefined, '', 'no es una url', `${BASE}`, `${BASE}/`, 'mysql://u:p@h/belrolls_test']) {
      expect(checkTestDatabaseUrl(url).ok).toBe(false);
    }
  });
});

describe('isTestDatabaseName', () => {
  it('solo acepta nombres que terminan en _test', () => {
    expect(isTestDatabaseName('belrolls_test')).toBe(true);
    expect(isTestDatabaseName('belrolls')).toBe(false);
    expect(isTestDatabaseName('_test')).toBe(false);
    expect(isTestDatabaseName(null)).toBe(false);
  });
});
