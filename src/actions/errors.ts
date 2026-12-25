import { ActionError, type ActionAPIContext } from 'astro:actions';
import type { Actor } from '../domain/types';
import { DomainError, type DomainErrorCode } from '../server/errors';

type MappedCode = 'FORBIDDEN' | 'NOT_FOUND' | 'BAD_REQUEST' | 'CONFLICT';

const CODES: Record<DomainErrorCode, MappedCode> = {
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  INVALID: 'BAD_REQUEST',
  CONFLICT: 'CONFLICT',
};

// DomainError → ActionError conservando el mensaje en español.
// Cualquier otro error se registra y sale genérico: ni stack ni SQL llegan al cliente.
export function toActionError(error: unknown): ActionError {
  if (error instanceof ActionError) return error;
  if (error instanceof DomainError) return new ActionError({ code: CODES[error.code], message: error.message });
  console.error(error);
  return new ActionError({ code: 'INTERNAL_SERVER_ERROR', message: 'Ocurrió un error, intenta de nuevo' });
}

// Cada acción empieza por aquí: el middleware solo resuelve el actor en /_actions/*.
export function requireActor(context: Pick<ActionAPIContext, 'locals'>): Actor {
  const actor = context.locals.actor;
  if (!actor) throw new ActionError({ code: 'UNAUTHORIZED', message: 'No has iniciado sesión' });
  return actor;
}

export async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw toActionError(error);
  }
}
