// Crea el primer admin del panel: pnpm panel:create-admin --email x --name y
// La contraseña se pide por la terminal dos veces, sin mostrarla.
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import type { Db } from '../src/server/db/client';
import * as schema from '../src/server/db/schema';
import { DomainError } from '../src/server/errors';
import { bootstrapAdmin, MIN_PASSWORD } from '../src/server/users/service';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Lee `--clave valor` o `--clave=valor` de los argumentos.
function arg(key: string): string | undefined {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === `--${key}`) return argv[i + 1];
    if (a.startsWith(`--${key}=`)) return a.slice(key.length + 3);
  }
  return undefined;
}

const email = arg('email')?.trim();
const name = arg('name')?.trim();
if (!email || !name) fail('Uso: pnpm panel:create-admin --email correo@ejemplo.com --name "Nombre"');

const url = process.env.DATABASE_URL;
if (!url) fail('Falta DATABASE_URL');

// Salida que se puede silenciar: mientras se escribe la contraseña no se muestra nada.
let muted = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!muted) process.stdout.write(chunk);
    callback();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });

// Cola de líneas: si la entrada llega por tubería, las dos líneas pueden llegar juntas.
const lines: string[] = [];
let waiting: ((line: string | null) => void) | null = null;
let closed = false;
rl.on('line', (line) => {
  if (waiting) {
    const w = waiting;
    waiting = null;
    w(line);
  } else lines.push(line);
});
rl.on('close', () => {
  closed = true;
  waiting?.(null);
});

async function askHidden(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  muted = true;
  try {
    const line = lines.length > 0 ? lines.shift()! : closed ? null : await new Promise<string | null>((r) => (waiting = r));
    if (line === null) fail('\nNo se recibió la contraseña');
    return line;
  } finally {
    muted = false;
    process.stdout.write('\n');
  }
}

let password: string;
try {
  password = await askHidden(`Contraseña (mínimo ${MIN_PASSWORD} caracteres): `);
  const again = await askHidden('Repite la contraseña: ');
  if (password.length < MIN_PASSWORD) fail(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`);
  if (password !== again) fail('Las contraseñas no coinciden');
} finally {
  rl.close();
}

const client = postgres(url, { max: 1 });
let exitCode = 0;
try {
  const db = drizzle(client, { schema }) as unknown as Db;
  const created = await bootstrapAdmin(db, { name, email, password });
  console.log(`Admin creado: ${created.name} <${created.email}>`);
} catch (err) {
  exitCode = 1;
  if (err instanceof DomainError) console.error(err.message);
  else console.error(err);
} finally {
  await client.end();
}
process.exit(exitCode);
