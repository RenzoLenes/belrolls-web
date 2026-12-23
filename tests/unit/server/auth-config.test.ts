import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuth, ipHeaderFrom, readAuthEnv } from '../../../src/server/auth/auth';
import { createTestDb } from '../../helpers/test-db';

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
