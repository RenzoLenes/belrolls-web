import { sql } from 'drizzle-orm';
import type { Db } from '../db/client';

// Chequeos de salud. Nunca devuelven detalles del error ni otros datos.

// /api/health: la app responde. Es el que usan Docker y Coolify, y no toca la base a propósito:
// si la base se cae, la web pública (prerenderizada) sigue en línea y solo falla el panel. Un
// despliegue nuevo igual queda protegido: si al arrancar no logra migrar la base, nunca escucha.
export function handleLiveness(): Response {
  return healthResponse(200, 'ok');
}

// /api/health/db: además, la base contesta a tiempo. Para revisarla a mano o con un monitor.
export async function handleDbHealth({
  db,
  timeoutMs = 2000,
}: {
  db: Pick<Db, 'execute'>;
  timeoutMs?: number;
}): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
  });
  try {
    await Promise.race([db.execute(sql`select 1`), timeout]);
    return healthResponse(200, 'ok');
  } catch {
    return healthResponse(503, 'error');
  } finally {
    clearTimeout(timer);
  }
}

export function healthResponse(status: 200 | 503, body: 'ok' | 'error'): Response {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
