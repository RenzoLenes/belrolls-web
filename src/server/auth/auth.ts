import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins';
import { getDb, type Db } from '../db/client';

export interface AuthOptions {
  secret?: string;
  baseURL?: string;
  // Header de donde sale el IP del cliente para el límite de intentos.
  ipHeader?: string;
}

type Env = Record<string, string | undefined>;

export const DEFAULT_IP_HEADER = 'x-real-ip';

// El IP del cliente se lee solo de un header que el proxy reverso sobrescribe
// (nunca de X-Forwarded-For, que el cliente puede inventar).
export function ipHeaderFrom(env: Env): string {
  return (env.AUTH_IP_HEADER?.trim() || DEFAULT_IP_HEADER).toLowerCase();
}

// Lee y valida la configuración de Better Auth del entorno.
export function readAuthEnv(env: Env): { secret: string; baseURL: string | undefined; ipHeader: string } {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error('Falta BETTER_AUTH_SECRET');
  const baseURL = env.BETTER_AUTH_URL || undefined;
  if (!baseURL && env.NODE_ENV === 'production') {
    throw new Error('Falta BETTER_AUTH_URL: es obligatoria en producción');
  }
  return { secret, baseURL, ipHeader: ipHeaderFrom(env) };
}

// Better Auth del panel: sin registro abierto, contraseñas de 10+ caracteres,
// sesión de 7 días que se renueva una vez al día con uso y límite de intentos de login.
export function createAuth(db: Db, opts: AuthOptions = {}) {
  const ipHeader = opts.ipHeader?.toLowerCase() ?? ipHeaderFrom(process.env);
  return betterAuth({
    database: drizzleAdapter(db, { provider: 'pg' }),
    secret: opts.secret ?? process.env.BETTER_AUTH_SECRET,
    baseURL: opts.baseURL ?? process.env.BETTER_AUTH_URL,
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10 },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, customRules: { '/sign-in/email': { window: 60, max: 10 } } },
    advanced: { ipAddress: { ipAddressHeaders: [ipHeader] } },
    plugins: [admin({ defaultRole: 'sales', adminRoles: ['admin'] })],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: Auth | null = null;

// Instancia perezosa: la web pública (y el build) nunca la crean.
export function getAuth(): Auth {
  if (!instance) instance = createAuth(getDb(), readAuthEnv(process.env));
  return instance;
}
