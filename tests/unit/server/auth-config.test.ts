import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ADMIN_PLUGIN_PATHS, createAuth, ipHeaderFrom, readAuthEnv } from '../../../src/server/auth/auth';
import { createUser, setActive } from '../../../src/server/users/service';
import { createTestDb, insertUser } from '../../helpers/test-db';

const SECRET = 'test-secret-0123456789-abcdefghijklmnopqrstuvwxyz';
const BASE_URL = 'http://localhost:4321';

describe('readAuthEnv', () => {
  it('exige el secreto siempre', () => {
    expect(() => readAuthEnv({})).toThrow('Falta BETTER_AUTH_SECRET');
    expect(() => readAuthEnv({ NODE_ENV: 'production', BETTER_AUTH_URL: BASE_URL })).toThrow('Falta BETTER_AUTH_SECRET');
  });

  it('en producción exige BETTER_AUTH_URL', () => {
    expect(() => readAuthEnv({ NODE_ENV: 'production', BETTER_AUTH_SECRET: SECRET })).toThrow(
      'Falta BETTER_AUTH_URL: es obligatoria en producción',
    );
    expect(() => readAuthEnv({ NODE_ENV: 'production', BETTER_AUTH_SECRET: SECRET, BETTER_AUTH_URL: '' })).toThrow(
      'Falta BETTER_AUTH_URL',
    );
    expect(readAuthEnv({ NODE_ENV: 'production', BETTER_AUTH_SECRET: SECRET, BETTER_AUTH_URL: BASE_URL })).toEqual({
      secret: SECRET,
      baseURL: BASE_URL,
      ipHeader: 'x-real-ip',
    });
  });

  it('fuera de producción la URL es opcional', () => {
    expect(readAuthEnv({ NODE_ENV: 'development', BETTER_AUTH_SECRET: SECRET })).toMatchObject({ baseURL: undefined });
  });

  it('header del IP: x-real-ip por defecto, configurable y en minúsculas', () => {
    expect(ipHeaderFrom({})).toBe('x-real-ip');
    expect(ipHeaderFrom({ AUTH_IP_HEADER: '  ' })).toBe('x-real-ip');
    expect(ipHeaderFrom({ AUTH_IP_HEADER: 'CF-Connecting-IP' })).toBe('cf-connecting-ip');
    expect(readAuthEnv({ BETTER_AUTH_SECRET: SECRET, AUTH_IP_HEADER: 'X-Client-IP' }).ipHeader).toBe('x-client-ip');
  });
});

describe('límite de intentos de login', () => {
  let close: () => Promise<void>;
  let auth: ReturnType<typeof createAuth>;

  beforeAll(async () => {
    const t = await createTestDb();
    close = t.close;
    auth = createAuth(t.db, { secret: SECRET, baseURL: BASE_URL, ipHeader: 'x-real-ip' });
  });
  afterAll(() => close());

  const attempt = (realIp: string, forwardedFor: string) =>
    auth.handler(
      new Request(`${BASE_URL}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: BASE_URL,
          'x-real-ip': realIp,
          'x-forwarded-for': forwardedFor,
        },
        body: JSON.stringify({ email: 'nadie@belrolls.test', password: 'clave-equivocada' }),
      }),
    );

  it('cambiar X-Forwarded-For no esquiva el límite: el intento 11 da 429', async () => {
    const statuses: number[] = [];
    for (let i = 1; i <= 11; i++) statuses.push((await attempt('203.0.113.7', `198.51.100.${i}`)).status);
    expect(statuses.slice(0, 10).every((s) => s !== 429)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  it('otro x-real-ip tiene su propio límite', async () => {
    const res = await attempt('203.0.113.8', '198.51.100.99');
    expect(res.status).not.toBe(429);
  });
});

// R21: los endpoints HTTP del plugin admin quedan apagados; el panel maneja usuarios con su
// propio servicio (último admin, roles). Los hooks del plugin (baneado no entra) siguen.
describe('endpoints /admin/* de Better Auth', () => {
  let close: () => Promise<void>;
  let auth: ReturnType<typeof createAuth>;
  let adminCookie: string;
  let bannedEmail: string;
  const PASS = 'canela-12345';

  const post = (path: string, body: unknown, cookie = '', ip = '203.0.113.50') =>
    auth.handler(
      new Request(`${BASE_URL}/api/auth${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: BASE_URL, 'x-real-ip': ip, cookie },
        body: JSON.stringify(body),
      }),
    );

  beforeAll(async () => {
    const t = await createTestDb();
    close = t.close;
    auth = createAuth(t.db, { secret: SECRET, baseURL: BASE_URL, ipHeader: 'x-real-ip' });
    const boss = await insertUser(t.db, 'admin', 'Jefa');
    const email = 'jefa@belrolls.test';
    await createUser(t.db, boss, { name: 'Jefa 2', email, password: PASS, role: 'admin' });
    const res = await post('/sign-in/email', { email, password: PASS });
    expect(res.status).toBe(200);
    adminCookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    bannedEmail = 'baneado@belrolls.test';
    const banned = await createUser(t.db, boss, { name: 'Baneado', email: bannedEmail, password: PASS, role: 'sales' });
    await setActive(t.db, boss, banned.id, false);
  });
  afterAll(() => close());

  it('con sesión de admin, list-users y set-role responden 404', async () => {
    const session = await auth.handler(
      new Request(`${BASE_URL}/api/auth/get-session`, { headers: { cookie: adminCookie, origin: BASE_URL } }),
    );
    expect((await session.json())?.user?.role).toBe('admin');

    const list = await auth.handler(
      new Request(`${BASE_URL}/api/auth/admin/list-users`, { headers: { cookie: adminCookie, origin: BASE_URL } }),
    );
    expect(list.status).toBe(404);
    expect((await post('/admin/set-role', { userId: 'x', role: 'admin' }, adminCookie)).status).toBe(404);
    // Con barra final tampoco se cuela.
    expect((await post('/admin/set-role/', { userId: 'x', role: 'admin' }, adminCookie)).status).toBe(404);
    expect((await post('/admin/create-user', { email: 'x@y.z', password: PASS, name: 'X' }, adminCookie)).status).toBe(404);
  });

  it('la lista apagada trae todas las rutas /admin/* del plugin', () => {
    expect(ADMIN_PLUGIN_PATHS).toEqual(expect.arrayContaining(['/admin/list-users', '/admin/set-role', '/admin/impersonate-user']));
    expect(ADMIN_PLUGIN_PATHS.length).toBeGreaterThanOrEqual(15);
  });

  it('el usuario desactivado (baneado) sigue sin poder iniciar sesión', async () => {
    const res = await post('/sign-in/email', { email: bannedEmail, password: PASS }, '', '203.0.113.51');
    expect(res.status).toBe(403);
  });
});
