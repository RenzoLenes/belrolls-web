// Prepara la base de las e2e del panel: borra todo, migra, siembra el catálogo y crea
// los 3 usuarios de prueba de tests/e2e/fixtures/panel-users.ts.
// Se niega a correr si el nombre de la base no termina en `_test`: así nunca toca la de desarrollo.
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { catalog } from '../src/data/catalog';
import { seedCatalog } from '../src/server/catalog/seed';
import type { Db } from '../src/server/db/client';
import * as schema from '../src/server/db/schema';
import { bootstrapAdmin, createUser } from '../src/server/users/service';
import { PANEL_USERS } from '../tests/e2e/fixtures/panel-users';
import { checkTestDatabaseUrl, isTestDatabaseName } from './e2e-database-guard';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Primera capa, antes de abrir cualquier conexión: la URL nombra una base `_test` y nada
// más (sin `?dbname=` ni otros parámetros que postgres.js usaría en su lugar).
const guard = checkTestDatabaseUrl(process.env.DATABASE_URL);
if (!guard.ok) fail(guard.error);
const url = process.env.DATABASE_URL!;
const name = guard.database;

// `database` explícito: postgres.js lo prefiere a todo lo demás, así que se conecta a la base revisada.
const client = postgres(url, { max: 1, database: name, onnotice: () => {} });
let exitCode = 0;
try {
  const db = drizzle(client, { schema }) as unknown as Db;

  // Segunda capa, antes del primer DROP: la base a la que de verdad se conectó.
  const [{ current }] = await client<{ current: string }[]>`select current_database() as current`;
  if (!isTestDatabaseName(current)) {
    throw new Error(`Conectado a "${current}", que no termina en "_test": no se toca.`);
  }

  // Esquema desde cero: las tablas en `public` y el registro de migraciones en `drizzle`.
  await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
  await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
  await db.execute(sql`CREATE SCHEMA public`);
  await migrate(drizzle(client), { migrationsFolder: 'drizzle' });

  const { inserted } = await seedCatalog(db, catalog);

  const { admin, sales, logistics } = PANEL_USERS;
  const created = await bootstrapAdmin(db, { name: admin.name, email: admin.email, password: admin.password });
  const actor = { id: created.id, name: created.name, role: 'admin' as const };
  for (const u of [sales, logistics]) {
    await createUser(db, actor, { name: u.name, email: u.email, password: u.password, role: u.role });
  }

  // Sin contraseñas en la salida: solo la base y los correos.
  console.log(`Base ${name} lista: ${inserted} filas de catálogo y usuarios ${[admin, sales, logistics].map((u) => u.email).join(', ')}`);
} catch (err) {
  exitCode = 1;
  console.error(err);
} finally {
  await client.end();
}
process.exit(exitCode);
