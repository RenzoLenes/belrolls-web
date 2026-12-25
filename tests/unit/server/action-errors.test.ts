import { ActionError } from 'astro:actions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requireActor, run, toActionError } from '../../../src/actions/errors';
import { DomainError } from '../../../src/server/errors';

describe('toActionError', () => {
  it.each([
    ['FORBIDDEN', 'FORBIDDEN'],
    ['NOT_FOUND', 'NOT_FOUND'],
    ['INVALID', 'BAD_REQUEST'],
    ['CONFLICT', 'CONFLICT'],
  ] as const)('%s → %s conservando el mensaje', (domain, action) => {
    const e = toActionError(new DomainError(domain, 'Mensaje claro'));
    expect(e).toBeInstanceOf(ActionError);
    expect(e.code).toBe(action);
    expect(e.message).toBe('Mensaje claro');
  });

  it('un error cualquiera se vuelve genérico sin filtrar detalles', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const e = toActionError(new Error('select * from orders: connection refused'));
    expect(e.code).toBe('INTERNAL_SERVER_ERROR');
    expect(e.message).toBe('Ocurrió un error, intenta de nuevo');
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('run y requireActor', () => {
  afterEach(() => vi.restoreAllMocks());

  it('run devuelve el valor y mapea los errores', async () => {
    expect(await run(async () => 7)).toBe(7);
    await expect(run(async () => { throw new DomainError('CONFLICT', 'Anulado'); })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Anulado',
    });
  });

  it('requireActor lanza UNAUTHORIZED sin actor', () => {
    expect(() => requireActor({ locals: { actor: null } } as never)).toThrow(
      expect.objectContaining({ code: 'UNAUTHORIZED', message: 'No has iniciado sesión' }),
    );
    const actor = { id: 'u', name: 'A', role: 'admin' };
    expect(requireActor({ locals: { actor } } as never)).toBe(actor);
  });
});
