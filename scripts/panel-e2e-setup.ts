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

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Nombre de la base de una URL de Postgres: 'postgres://u:p@host:5437/belrolls_test' → 'belrolls_test'.
function databaseName(url: string): string | null {
  try {
    const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
    return name || null;
  } catch {
    return null;
  }
}

const url = process.env.DATABASE_URL;
if (!url) fail('Falta DATABASE_URL');
const name = databaseName(url);
// Esta revisión va antes de abrir cualquier conexión.
if (!name || !name.endsWith('_test')) {
  fail(`La base de las e2e debe terminar en "_test" y es "${name ?? '(sin nombre)'}": no se toca.`);
}

const client = postgres(url, { max: 1, onnotice: () => {} });
let exitCode = 0;
try {
  const db = drizzle(client, { schema }) as unknown as Db;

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
