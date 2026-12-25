// Revisión de la base que borra scripts/panel-e2e-setup.ts. Funciones puras, sin conexión.
//
// postgres.js elige la base así: opción `database` > opción `db` > `?dbname=` > ruta de la URL.
// Por eso no basta con mirar la ruta: `…/belrolls_test?dbname=belrolls` conectaría a `belrolls`.
// Se rechaza cualquier query string y el script conecta pasando `database` explícito,
// para que el nombre revisado aquí sea el que se usa.

export type GuardResult = { ok: true; database: string } | { ok: false; error: string };

// Termina en `_test` y tiene algo antes: `belrolls_test` sí; `belrolls`, `_test` no.
export function isTestDatabaseName(name: string | null | undefined): boolean {
  return typeof name === 'string' && name.length > '_test'.length && name.endsWith('_test');
}

export function checkTestDatabaseUrl(url: string | undefined): GuardResult {
  if (!url) return { ok: false, error: 'Falta DATABASE_URL' };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: 'DATABASE_URL no es una URL válida' };
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    return { ok: false, error: 'DATABASE_URL debe empezar con postgres:// o postgresql://' };
  }
  // Ni `?dbname=` ni `?db=` ni ningún otro parámetro: las e2e no necesitan ninguno.
  if (url.includes('?') || url.includes('#')) {
    return { ok: false, error: 'DATABASE_URL de las e2e no puede llevar parámetros (?…) ni #' };
  }

  let name: string;
  try {
    name = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  } catch {
    return { ok: false, error: 'El nombre de la base en DATABASE_URL está mal codificado' };
  }
  if (!name) return { ok: false, error: 'DATABASE_URL no dice el nombre de la base' };
  if (name.includes('/')) return { ok: false, error: `El nombre de la base no puede llevar "/": "${name}"` };
  if (!isTestDatabaseName(name)) {
    return { ok: false, error: `La base de las e2e debe terminar en "_test" y es "${name}": no se toca.` };
  }
  return { ok: true, database: name };
}
