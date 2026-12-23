import { defineMiddleware } from 'astro:middleware';
import { getAuth } from './server/auth/auth';
import { guardRoute, isPanelApiPath, isPanelPath, needsActor } from './server/auth/route-guard';
import { readActor } from './server/auth/session';

const FORBIDDEN_PAGE = `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Sin permiso · Belrolls</title></head>
<body style="font-family: system-ui, sans-serif; max-width: 32rem; margin: 4rem auto; padding: 0 1rem;">
<h1>No tienes permiso</h1>
<p>Tu usuario no puede ver esta página.</p>
<p><a href="/panel">Volver al panel</a></p>
</body>
</html>`;

const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  context.locals.actor = null;

  // Al prerenderizar no hay petición real: nada de headers, sesión ni base de datos.
  if (context.isPrerendered) {
    // Una página del panel prerenderizada quedaría pública sin control de sesión.
    if (isPanelPath(pathname)) {
      throw new Error(`La página del panel ${pathname} debe declarar \`export const prerender = false\``);
    }
    return next();
  }

  // La web pública y /api/auth/* (Better Auth maneja su propio login) pasan sin tocar la base.
  if (!needsActor(pathname)) return next();

  const { actor, setCookie } = await readActor(getAuth(), context.request.headers);
  context.locals.actor = actor;

  // En /_actions/* solo se resuelve el actor: cada acción lo exige por su cuenta.
  const decision = isPanelPath(pathname) ? guardRoute(pathname, actor) : ({ type: 'allow' } as const);
  const isApi = isPanelApiPath(pathname);
  let response: Response;
  if (decision.type === 'allow') {
    response = await next();
  } else if (isApi) {
    response = actor ? json(403, 'No tienes permiso') : json(401, 'No has iniciado sesión');
  } else if (decision.type === 'redirect') {
    response = context.redirect(decision.to, 302);
  } else {
    response = new Response(FORBIDDEN_PAGE, {
      status: 403,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  }

  // Las respuestas del panel no se guardan en cachés compartidas; se reenvía la cookie renovada.
  try {
    if (!response.headers.has('cache-control')) response.headers.set('cache-control', 'private, no-store');
    for (const c of setCookie) response.headers.append('set-cookie', c);
  } catch {
    // Headers inmutables (p. ej. una respuesta de redirect de plataforma): se clona.
    const headers = new Headers(response.headers);
    if (!headers.has('cache-control')) headers.set('cache-control', 'private, no-store');
    for (const c of setCookie) headers.append('set-cookie', c);
    response = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
  return response;
});
