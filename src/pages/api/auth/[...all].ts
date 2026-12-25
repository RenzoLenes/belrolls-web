import type { APIRoute } from 'astro';
import { getAuth } from '../../../server/auth/auth';

// Rutas de Better Auth (login, logout, sesión). Siempre en el servidor.
export const prerender = false;

export const GET: APIRoute = ({ request }) => getAuth().handler(request);
export const POST: APIRoute = ({ request }) => getAuth().handler(request);
