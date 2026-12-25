import { sql } from 'drizzle-orm';
import type { Db } from '../db/client';

// Chequeo de salud para Docker y Coolify: la app responde y la base contesta a tiempo.
// Nunca devuelve detalles del error ni otros datos.
export async function handleHealth({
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
