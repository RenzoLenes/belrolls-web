import type { APIRoute } from 'astro';
import { getDb } from '../../../server/db/client';
import { handleDbHealth, healthResponse } from '../../../server/health/health-route';

export const prerender = false;

// Sin DATABASE_URL, getDb() lanza: también cuenta como base caída.
export const GET: APIRoute = async () => {
  try {
    return await handleDbHealth({ db: getDb() });
  } catch {
    return healthResponse(503, 'error');
  }
};
