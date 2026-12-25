import type { APIRoute } from 'astro';
import { getDb } from '../../../server/db/client';
import { handleExport } from '../../../server/reports/export-route';

export const prerender = false;

export const GET: APIRoute = ({ locals, url }) => handleExport({ db: getDb(), actor: locals.actor, url });
