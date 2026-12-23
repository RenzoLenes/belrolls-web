import { createStore } from 'zustand/vanilla';
import type { Role } from '../../../domain/types';
// Solo tipos: nada del servidor llega al navegador.
import type { NewUserInput, PanelUser } from '../../../server/users/service';

export interface UsersApi {
  create(input: NewUserInput): Promise<PanelUser>;
  setRole(userId: string, role: Role): Promise<PanelUser>;
  setActive(userId: string, active: boolean): Promise<PanelUser>;
  resetPassword(userId: string, password: string): Promise<void>;
}

export interface UsersState {
  users: PanelUser[];
  pending: Set<string>;
  setRole: (id: string, role: Role) => Promise<void>;
  setActive: (id: string, active: boolean) => Promise<void>;
  /** Espera al servidor (crea el id y revisa el correo). true si se creó. */
  create: (input: NewUserInput) => Promise<boolean>;
  /** true si se cambió. La contraseña no se guarda en el estado. */
  resetPassword: (id: string, password: string) => Promise<boolean>;
}

// Usuarios del panel. Rol y activo cambian al instante; si el servidor rechaza
// (por ejemplo «Debe quedar al menos un admin activo»), vuelve el usuario de antes y sale un aviso.
export function createUsersStore(api: UsersApi, initial: PanelUser[], onError: (msg: string) => void) {
  return createStore<UsersState>((set, get) => {
    const setPending = (id: string, on: boolean) =>
      set((s) => {
        const pending = new Set(s.pending);
        if (on) pending.add(id);
        else pending.delete(id);
        return { pending };
      });
    const replace = (u: PanelUser) => set((s) => ({ users: s.users.map((x) => (x.id === u.id ? u : x)) }));
    const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

    async function optimistic(id: string, patch: Partial<PanelUser>, call: () => Promise<PanelUser>) {
      const prev = get().users.find((u) => u.id === id);
      if (!prev || get().pending.has(id)) return; // doble toque: se ignora
      replace({ ...prev, ...patch });
      setPending(id, true);
      try {
        replace(await call());
      } catch (e) {
        replace(prev);
        onError(message(e, 'No se pudo guardar el cambio'));
      } finally {
        setPending(id, false);
      }
    }

    return {
      users: initial,
      pending: new Set<string>(),

      setRole: (id, role) => optimistic(id, { role }, () => api.setRole(id, role)),
      setActive: (id, active) => optimistic(id, { active }, () => api.setActive(id, active)),

      create: async (input) => {
        try {
          const created = await api.create(input);
          set((s) => ({ users: [...s.users, created] }));
          return true;
        } catch (e) {
          onError(message(e, 'No se pudo crear el usuario'));
          return false;
        }
      },

      resetPassword: async (id, password) => {
        try {
          await api.resetPassword(id, password);
          return true;
        } catch (e) {
          onError(message(e, 'No se pudo cambiar la contraseña'));
          return false;
        }
      },
    };
  });
}
