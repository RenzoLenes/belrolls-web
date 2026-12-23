import { drizzle } from 'drizzle-orm/postgres-js';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import postgres from 'postgres';
import * as schema from './schema';

// Sirve tanto para postgres.js (producción) como para PGlite (pruebas).
export type Db = PgDatabase<any, typeof schema>;

let instance: Db | null = null;

// Conexión perezosa: la web pública nunca la llama.
export function getDb(): Db {
  if (!instance) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('Falta DATABASE_URL');
    instance = drizzle(postgres(url), { schema });
  }
  return instance;
}
