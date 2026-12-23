import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins';
import { getDb, type Db } from '../db/client';

export interface AuthOptions {
  secret?: string;
  baseURL?: string;
}

// Better Auth del panel: sin registro abierto, contraseñas de 10+ caracteres,
// sesión de 7 días que se renueva una vez al día con uso y límite de intentos de login.
export function createAuth(db: Db, opts: AuthOptions = {}) {
  return betterAuth({
    database: drizzleAdapter(db, { provider: 'pg' }),
    secret: opts.secret ?? process.env.BETTER_AUTH_SECRET,
    baseURL: opts.baseURL ?? process.env.BETTER_AUTH_URL,
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, customRules: { '/sign-in/email': { window: 60, max: 10 } } },
    plugins: [admin({ defaultRole: 'sales', adminRoles: ['admin'] })],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: Auth | null = null;

// Instancia perezosa: la web pública (y el build) nunca la crean.
export function getAuth(): Auth {
  if (!instance) {
    if (!process.env.BETTER_AUTH_SECRET) throw new Error('Falta BETTER_AUTH_SECRET');
    instance = createAuth(getDb());
  }
  return instance;
}
