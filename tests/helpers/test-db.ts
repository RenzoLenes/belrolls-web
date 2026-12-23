import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { randomUUID } from 'node:crypto';
import type { Actor, Role } from '../../src/domain/types';
import type { Db } from '../../src/server/db/client';
import * as schema from '../../src/server/db/schema';

// Base en memoria con las migraciones de drizzle/ aplicadas.
export async function createTestDb(): Promise<{ db: Db; close(): Promise<void> }> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: 'drizzle' });
  return { db: db as unknown as Db, close: () => client.close() };
}

// Inserta un usuario para satisfacer las llaves foráneas.
export async function insertUser(db: Db, role: Role, name = `Usuario ${role}`): Promise<Actor> {
  const id = randomUUID();
  await db.insert(schema.user).values({ id, name, email: `${id}@belrolls.test`, role });
  return { id, name, role };
}
