import type { Actor, Role } from '../../domain/types';
import type { Auth } from './auth';

const ROLES: readonly Role[] = ['admin', 'sales', 'logistics'];

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export interface SessionUserLike {
  id: string;
  name: string;
  role?: string | null;
  banned?: boolean | null;
}

// Un rol nulo o desconocido, o un usuario desactivado (baneado), no da actor.
export function actorFromSession(session: { user: SessionUserLike } | null | undefined): Actor | null {
  const u = session?.user;
  if (!u || u.banned === true || !isRole(u.role)) return null;
  return { id: u.id, name: u.name, role: u.role };
}

// Lee la sesión de la cookie. `setCookie` trae la cookie renovada cuando Better Auth
// extiende la sesión (una vez al día con uso), para reenviarla en la respuesta.
export async function readActor(auth: Auth, headers: Headers): Promise<{ actor: Actor | null; setCookie: string[] }> {
  const { headers: out, response } = await auth.api.getSession({ headers, returnHeaders: true });
  return { actor: actorFromSession(response), setCookie: out.getSetCookie() };
}

export async function getActor(auth: Auth, headers: Headers): Promise<Actor | null> {
  return (await readActor(auth, headers)).actor;
}
