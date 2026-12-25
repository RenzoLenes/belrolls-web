import { hashPassword } from 'better-auth/crypto';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { can } from '../../domain/permissions';
import type { Actor, Role } from '../../domain/types';
import { isRole } from '../auth/session';
import type { Db } from '../db/client';
import { account, session, user } from '../db/schema';
import { DomainError } from '../errors';

// Manejo de usuarios del panel. Escribe directo en las tablas de Better Auth con Drizzle
// (mismo formato que su internalAdapter y el mismo hash scrypt de `password.hash`),
// para que la revisión de «queda al menos un admin activo» y el cambio vayan en una
// sola transacción con las filas de los admins bloqueadas.

export const MIN_PASSWORD = 10;
// Mismo máximo que Better Auth por defecto.
export const MAX_PASSWORD = 128;
const NO_ADMIN_LEFT = 'Debe quedar al menos un admin activo';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PanelUser {
  id: string;
  name: string;
  email: string;
  role: Role | null;
  active: boolean;
  createdAt: Date;
}

export interface NewUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Executor = Db | Tx;

const columns = {
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  banned: user.banned,
  createdAt: user.createdAt,
};

type Row = { id: string; name: string; email: string; role: string | null; banned: boolean | null; createdAt: Date };

function toPanelUser(r: Row): PanelUser {
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    role: isRole(r.role) ? r.role : null,
    active: r.banned !== true,
    createdAt: r.createdAt,
  };
}

function requireManager(actor: Actor) {
  if (!can(actor, 'users.manage')) throw new DomainError('FORBIDDEN', 'No tienes permiso para manejar usuarios');
}

function checkPassword(password: unknown): string {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    throw new DomainError('INVALID', `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`);
  }
  if (password.length > MAX_PASSWORD) {
    throw new DomainError('INVALID', `La contraseña puede tener como máximo ${MAX_PASSWORD} caracteres`);
  }
  return password;
}

function checkRole(role: unknown): Role {
  if (!isRole(role)) throw new DomainError('INVALID', 'Rol no válido');
  return role;
}

const activeAdmin = and(eq(user.role, 'admin'), or(isNull(user.banned), eq(user.banned, false)));

// Bloquea las filas de los admins activos y devuelve sus ids. Dos cambios a la vez
// sobre admins se esperan uno al otro, así nunca se llega a 0 admins por carrera.
async function lockActiveAdmins(tx: Tx): Promise<string[]> {
  const rows = await tx.select({ id: user.id }).from(user).where(activeAdmin).for('update');
  return rows.map((r) => r.id);
}

async function findUser(ex: Executor, userId: string): Promise<Row> {
  const [row] = await ex.select(columns).from(user).where(eq(user.id, userId));
  if (!row) throw new DomainError('NOT_FOUND', 'Usuario no encontrado');
  return row;
}

async function revokeSessions(ex: Executor, userId: string) {
  await ex.delete(session).where(eq(session.userId, userId));
}

// Si el cambio saca a `userId` de los admins activos, revisa que no sea el actor
// y que quede al menos otro admin activo.
async function assertAdminRemains(tx: Tx, actor: Actor, target: Row) {
  const admins = await lockActiveAdmins(tx);
  if (!admins.includes(target.id)) return;
  if (target.id === actor.id || admins.length <= 1) throw new DomainError('CONFLICT', NO_ADMIN_LEFT);
}

async function insertUserWithPassword(db: Db, input: NewUserInput): Promise<PanelUser> {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) throw new DomainError('INVALID', 'El nombre es obligatorio');
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email)) throw new DomainError('INVALID', 'Correo no válido');
  const password = checkPassword(input.password);
  const role = checkRole(input.role);

  const hash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [exists] = await tx.select({ id: user.id }).from(user).where(eq(sql`lower(${user.email})`, email));
    if (exists) throw new DomainError('CONFLICT', 'Ya existe un usuario con ese correo');
    const id = randomUUID();
    const now = new Date();
    const [row] = await tx
      .insert(user)
      .values({ id, name, email, emailVerified: false, role, banned: false, createdAt: now, updatedAt: now })
      .returning(columns);
    // Cuenta de correo y contraseña, como la crea Better Auth (providerId 'credential').
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: id,
      providerId: 'credential',
      userId: id,
      password: hash,
      createdAt: now,
      updatedAt: now,
    });
    return toPanelUser(row);
  });
}

export async function listUsers(db: Db, actor: Actor): Promise<PanelUser[]> {
  requireManager(actor);
  const rows = await db.select(columns).from(user).orderBy(user.createdAt, user.name);
  return rows.map(toPanelUser);
}

export async function createUser(db: Db, actor: Actor, input: NewUserInput): Promise<PanelUser> {
  requireManager(actor);
  return insertUserWithPassword(db, input);
}

export async function setRole(db: Db, actor: Actor, userId: string, role: Role): Promise<PanelUser> {
  requireManager(actor);
  const next = checkRole(role);
  return db.transaction(async (tx) => {
    const target = await findUser(tx, userId);
    if (next !== 'admin') await assertAdminRemains(tx, actor, target);
    const [row] = await tx
      .update(user)
      .set({ role: next, updatedAt: new Date() })
      .where(eq(user.id, userId))
      .returning(columns);
    return toPanelUser(row);
  });
}

// Desactivar = banear sin vencimiento y cerrar todas sus sesiones al momento.
export async function setActive(db: Db, actor: Actor, userId: string, active: boolean): Promise<PanelUser> {
  requireManager(actor);
  return db.transaction(async (tx) => {
    const target = await findUser(tx, userId);
    if (!active) await assertAdminRemains(tx, actor, target);
    const [row] = await tx
      .update(user)
      .set(
        active
          ? { banned: false, banReason: null, banExpires: null, updatedAt: new Date() }
          : { banned: true, banReason: 'Desactivado desde el panel', banExpires: null, updatedAt: new Date() },
      )
      .where(eq(user.id, userId))
      .returning(columns);
    if (!active) await revokeSessions(tx, userId);
    return toPanelUser(row);
  });
}

// Cambia la contraseña y cierra las sesiones abiertas de ese usuario
// (salvo las del propio actor si se la cambia a sí mismo).
export async function resetPassword(db: Db, actor: Actor, userId: string, password: string): Promise<void> {
  requireManager(actor);
  const valid = checkPassword(password);
  const hash = await hashPassword(valid);
  await db.transaction(async (tx) => {
    const target = await findUser(tx, userId);
    const now = new Date();
    const updated = await tx
      .update(account)
      .set({ password: hash, updatedAt: now })
      .where(and(eq(account.userId, target.id), eq(account.providerId, 'credential')))
      .returning({ id: account.id });
    if (updated.length === 0) {
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: target.id,
        providerId: 'credential',
        userId: target.id,
        password: hash,
        createdAt: now,
        updatedAt: now,
      });
    }
    if (target.id !== actor.id) await revokeSessions(tx, target.id);
  });
}

// Solo para `pnpm panel:create-admin`: crea el primer admin sin actor.
// Si el correo ya existe, no cambia nada y lanza CONFLICT.
export async function bootstrapAdmin(db: Db, input: Omit<NewUserInput, 'role'>): Promise<PanelUser> {
  return insertUserWithPassword(db, { ...input, role: 'admin' });
}
