import type { APIRoute } from 'astro';
import { reportRangeSchema } from '../../../actions/schemas';
import { can } from '../../../domain/permissions';
import { getDb } from '../../../server/db/client';
import { DomainError } from '../../../server/errors';
import { buildWorkbook } from '../../../server/reports/export';

export const prerender = false;

const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

export const GET: APIRoute = async ({ locals, url }) => {
  // El middleware ya lo exige; se repite aquí por defensa.
  const actor = locals.actor;
  if (!actor) return json(401, 'No has iniciado sesión');
  if (!can(actor, 'reports.view')) return json(403, 'No tienes permiso para ver reportes');

  const parsed = reportRangeSchema.safeParse({
    from: url.searchParams.get('from') ?? '',
    to: url.searchParams.get('to') ?? '',
  });
  if (!parsed.success) return json(400, parsed.error.issues[0]?.message ?? 'El rango de fechas no es válido');
  const { from, to } = parsed.data;

  try {
    const buffer = await buildWorkbook(getDb(), actor, { from, to });
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="belrolls-ventas-${from}-a-${to}.xlsx"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof DomainError) {
      const status = error.code === 'FORBIDDEN' ? 403 : error.code === 'INVALID' ? 400 : 409;
      return json(status, error.message);
    }
    console.error(error);
    return json(500, 'Ocurrió un error, intenta de nuevo');
  }
};
