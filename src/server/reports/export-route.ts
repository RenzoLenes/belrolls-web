import { reportRangeSchema } from '../../actions/schemas';
import { can } from '../../domain/permissions';
import type { Actor } from '../../domain/types';
import type { Db } from '../db/client';
import { DomainError, type DomainErrorCode } from '../errors';
import { buildWorkbook } from './export';

export const STATUS: Record<DomainErrorCode, number> = { FORBIDDEN: 403, NOT_FOUND: 404, INVALID: 400, CONFLICT: 409 };

const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

// Lógica de GET /api/panel/export, separada de Astro para poder probarla con una base real.
export async function handleExport({
  db,
  actor,
  url,
}: {
  db: Db;
  actor: Actor | null;
  url: URL;
}): Promise<Response> {
  // El middleware ya lo exige; se repite aquí por defensa.
  if (!actor) return json(401, 'No has iniciado sesión');
  if (!can(actor, 'reports.view')) return json(403, 'No tienes permiso para ver reportes');

  const parsed = reportRangeSchema.safeParse({
    from: url.searchParams.get('from') ?? '',
    to: url.searchParams.get('to') ?? '',
  });
  if (!parsed.success) return json(400, parsed.error.issues[0]?.message ?? 'El rango de fechas no es válido');
  const { from, to } = parsed.data;

  try {
    const buffer = await buildWorkbook(db, actor, { from, to });
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="belrolls-ventas-${from}-a-${to}.xlsx"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof DomainError) return json(STATUS[error.code], error.message);
    console.error(error);
    return json(500, 'Ocurrió un error, intenta de nuevo');
  }
}
