import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Actor } from '../../../src/domain/types';
import { createAuth } from '../../../src/server/auth/auth';
import { actorFromSession, getActor } from '../../../src/server/auth/session';
import type { Db } from '../../../src/server/db/client';
import { user } from '../../../src/server/db/schema';
import {
  bootstrapAdmin,
  createUser,
  listUsers,
  resetPassword,
  setActive,
  setRole,
} from '../../../src/server/users/service';
import { createTestDb, insertUser } from '../../helpers/test-db';

const SECRET = 'test-secret-0123456789-abcdefghijklmnopqrstuvwxyz';
const BASE_URL = 'http://localhost:4321';
const PASS = 'canela-12345';
const NO_ADMIN = 'Debe quedar al menos un admin activo';

type Auth = ReturnType<typeof createAuth>;

let emailSeq = 0;
const nextEmail = () => `persona${++emailSeq}@belrolls.test`;

// Inicia sesión y devuelve los headers con la cookie, como los mandaría el navegador.
async function signIn(auth: Auth, email: string, password: string): Promise<Headers> {
  const { headers } = await auth.api.signInEmail({ body: { email, password }, returnHeaders: true });
  const cookie = headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  return new Headers({ cookie });
}

async function expectDomainError(p: Promise<unknown>, code: string, message?: string) {
  await expect(p).rejects.toMatchObject({ name: 'DomainError', code, ...(message ? { message } : {}) });
}

describe('servicio de usuarios', () => {
  let db: Db;
  let close: () => Promise<void>;
  let auth: Auth;
  let admin: Actor;
  let seller: Actor;
  let logi: Actor;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    auth = createAuth(db, { secret: SECRET, baseURL: BASE_URL });
    admin = await insertUser(db, 'admin', 'Admin');
    seller = await insertUser(db, 'sales', 'Ana');
    logi = await insertUser(db, 'logistics', 'Luis');
  });
  afterAll(() => close());

  it('un usuario creado por el admin puede iniciar sesión con su contraseña', async () => {
    const email = nextEmail();
    const created = await createUser(db, admin, { name: 'Rosa', email, password: PASS, role: 'sales' });
    expect(created).toMatchObject({ name: 'Rosa', email, role: 'sales', active: true });

    const headers = await signIn(auth, email, PASS);
    const session = await auth.api.getSession({ headers });
    expect(session?.user.id).toBe(created.id);
    expect(await getActor(auth, headers)).toEqual({ id: created.id, name: 'Rosa', role: 'sales' });

    const users = await listUsers(db, admin);
    expect(users.find((u) => u.id === created.id)).toMatchObject({ email, role: 'sales', active: true });
  });

  it('el correo se guarda en minúsculas y sin espacios, y no se repite', async () => {
    const created = await createUser(db, admin, { name: 'Mari', email: '  Mari@Belrolls.TEST ', password: PASS, role: 'logistics' });
    expect(created.email).toBe('mari@belrolls.test');
    await signIn(auth, 'mari@belrolls.test', PASS);
    await expectDomainError(
      createUser(db, admin, { name: 'Otra', email: 'MARI@belrolls.test', password: PASS, role: 'sales' }),
      'CONFLICT',
    );
  });

  it('solo el admin maneja usuarios', async () => {
    const input = { name: 'X', email: nextEmail(), password: PASS, role: 'sales' as const };
    await expectDomainError(createUser(db, seller, input), 'FORBIDDEN');
    await expectDomainError(createUser(db, logi, input), 'FORBIDDEN');
    await expectDomainError(listUsers(db, seller), 'FORBIDDEN');
    await expectDomainError(setRole(db, seller, seller.id, 'admin'), 'FORBIDDEN');
    await expectDomainError(setActive(db, logi, seller.id, false), 'FORBIDDEN');
    await expectDomainError(resetPassword(db, seller, seller.id, PASS), 'FORBIDDEN');
  });

  it('valida contraseña, rol, nombre y correo', async () => {
    const ok = { name: 'X', email: nextEmail(), password: PASS, role: 'sales' as const };
    await expectDomainError(createUser(db, admin, { ...ok, password: '123456789' }), 'INVALID');
    await expectDomainError(createUser(db, admin, { ...ok, password: 'x'.repeat(129) }), 'INVALID');
    await expectDomainError(createUser(db, admin, { ...ok, role: 'superuser' as never }), 'INVALID');
    await expectDomainError(createUser(db, admin, { ...ok, name: '   ' }), 'INVALID');
    await expectDomainError(createUser(db, admin, { ...ok, email: 'no-es-correo' }), 'INVALID');
    // Nada se creó con ese correo
    expect((await listUsers(db, admin)).some((u) => u.email === ok.email)).toBe(false);
  });

  it('desactivar revoca la sesión al momento; reactivar deja entrar de nuevo', async () => {
    const email = nextEmail();
    const target = await createUser(db, admin, { name: 'Pepe', email, password: PASS, role: 'sales' });
    const headers = await signIn(auth, email, PASS);
    expect((await auth.api.getSession({ headers }))?.user.id).toBe(target.id);

    const off = await setActive(db, admin, target.id, false);
    expect(off.active).toBe(false);
    expect(await auth.api.getSession({ headers })).toBeNull();
    expect(await getActor(auth, headers)).toBeNull();
    await expect(signIn(auth, email, PASS)).rejects.toThrow();

    const on = await setActive(db, admin, target.id, true);
    expect(on.active).toBe(true);
    const again = await signIn(auth, email, PASS);
    expect(await getActor(auth, again)).toEqual({ id: target.id, name: 'Pepe', role: 'sales' });
  });

  it('una sesión de un usuario baneado no da actor aunque siga en la base', async () => {
    const email = nextEmail();
    const target = await createUser(db, admin, { name: 'Lucho', email, password: PASS, role: 'sales' });
    const headers = await signIn(auth, email, PASS);
    // Se banea por fuera del servicio, sin borrar sesiones
    await db.update(user).set({ banned: true }).where(eq(user.id, target.id));
    expect((await auth.api.getSession({ headers }))?.user.id).toBe(target.id);
    expect(await getActor(auth, headers)).toBeNull();
  });

  it('el admin no puede desactivarse a sí mismo', async () => {
    await expectDomainError(setActive(db, admin, admin.id, false), 'CONFLICT', NO_ADMIN);
  });

  it('el único admin no puede quitarse el rol', async () => {
    await expectDomainError(setRole(db, admin, admin.id, 'sales'), 'CONFLICT', NO_ADMIN);
    expect((await listUsers(db, admin)).find((u) => u.id === admin.id)?.role).toBe('admin');
  });

  it('setRole valida el rol y cambia el rol de otro usuario', async () => {
    await expectDomainError(setRole(db, admin, seller.id, 'superuser' as never), 'INVALID');
    const changed = await setRole(db, admin, seller.id, 'logistics');
    expect(changed.role).toBe('logistics');
    await setRole(db, admin, seller.id, 'sales');
  });

  it('usuario inexistente da NOT_FOUND', async () => {
    await expectDomainError(setRole(db, admin, 'no-existe', 'sales'), 'NOT_FOUND');
    await expectDomainError(setActive(db, admin, 'no-existe', false), 'NOT_FOUND');
    await expectDomainError(resetPassword(db, admin, 'no-existe', PASS), 'NOT_FOUND');
  });

  it('cambiar la contraseña invalida la anterior y cierra sus sesiones', async () => {
    const email = nextEmail();
    const target = await createUser(db, admin, { name: 'Caro', email, password: PASS, role: 'sales' });
    const headers = await signIn(auth, email, PASS);
    await expectDomainError(resetPassword(db, admin, target.id, '123456789'), 'INVALID');
    await resetPassword(db, admin, target.id, 'nueva-clave-99');
    expect(await auth.api.getSession({ headers })).toBeNull();
    await expect(signIn(auth, email, PASS)).rejects.toThrow();
    await signIn(auth, email, 'nueva-clave-99');
  });
});

describe('regla de no quedar sin admin con dos admins', () => {
  let db: Db;
  let close: () => Promise<void>;
  let a: Actor;
  let b: Actor;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    a = await insertUser(db, 'admin', 'Admin A');
    b = await insertUser(db, 'admin', 'Admin B');
  });
  afterAll(() => close());

  it('se puede bajar de rol al otro admin mientras quede uno', async () => {
    const changed = await setRole(db, a, b.id, 'sales');
    expect(changed.role).toBe('sales');
    // Ahora A es el único admin activo
    await expectDomainError(setRole(db, a, a.id, 'logistics'), 'CONFLICT', NO_ADMIN);
    await setRole(db, a, b.id, 'admin');
  });

  it('se puede desactivar al otro admin mientras quede uno', async () => {
    const off = await setActive(db, a, b.id, false);
    expect(off.active).toBe(false);
    await expectDomainError(setActive(db, a, a.id, false), 'CONFLICT', NO_ADMIN);
    await setActive(db, a, b.id, true);
  });

  it('nunca deja 0 admins activos, aunque el actor ya no sea admin activo en la base', async () => {
    // B desactiva a A; un pedido rezagado de A intenta desactivar a B.
    await setActive(db, b, a.id, false);
    await expectDomainError(setActive(db, a, b.id, false), 'CONFLICT', NO_ADMIN);
    await expectDomainError(setRole(db, a, b.id, 'sales'), 'CONFLICT', NO_ADMIN);
    const users = await listUsers(db, b);
    expect(users.filter((u) => u.role === 'admin' && u.active)).toHaveLength(1);
    await setActive(db, b, a.id, true);
  });

  it('reactivar o promover no choca con la regla', async () => {
    await setRole(db, a, b.id, 'sales');
    const promoted = await setRole(db, a, b.id, 'admin');
    expect(promoted.role).toBe('admin');
  });
});

describe('primer admin por la terminal', () => {
  let db: Db;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  afterAll(() => close());

  it('crea un admin que puede iniciar sesión; si el correo existe, no cambia nada', async () => {
    const auth = createAuth(db, { secret: SECRET, baseURL: BASE_URL });
    const created = await bootstrapAdmin(db, { name: 'Dueña', email: 'duena@belrolls.test', password: PASS });
    expect(created).toMatchObject({ role: 'admin', active: true });
    const headers = await signIn(auth, 'duena@belrolls.test', PASS);
    expect(await getActor(auth, headers)).toEqual({ id: created.id, name: 'Dueña', role: 'admin' });

    await expectDomainError(
      bootstrapAdmin(db, { name: 'Otra', email: 'DUENA@belrolls.test', password: 'otra-clave-123' }),
      'CONFLICT',
    );
    // La contraseña original sigue valiendo
    await signIn(auth, 'duena@belrolls.test', PASS);
    await expectDomainError(bootstrapAdmin(db, { name: 'X', email: 'x@belrolls.test', password: 'corta' }), 'INVALID');
  });
});

describe('actorFromSession', () => {
  const u = { id: 'u1', name: 'Ana', role: 'sales', banned: false };
  it('arma el actor solo con rol válido y usuario activo', () => {
    expect(actorFromSession({ user: u })).toEqual({ id: 'u1', name: 'Ana', role: 'sales' });
    expect(actorFromSession({ user: { ...u, role: 'admin', banned: null } })).toEqual({ id: 'u1', name: 'Ana', role: 'admin' });
    expect(actorFromSession(null)).toBeNull();
    expect(actorFromSession({ user: { ...u, banned: true } })).toBeNull();
    expect(actorFromSession({ user: { ...u, role: null } })).toBeNull();
    expect(actorFromSession({ user: { ...u, role: 'user' } })).toBeNull();
    expect(actorFromSession({ user: { ...u, role: 'admin,sales' } })).toBeNull();
  });
});
