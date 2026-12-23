import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins';
import type { Db } from '../db/client';

// Configuración mínima de Better Auth: el Task 8 la completa (secreto, sesión, límites).
export function createAuth(db: Db) {
  return betterAuth({
    database: drizzleAdapter(db, { provider: 'pg' }),
    plugins: [admin()],
  });
}
