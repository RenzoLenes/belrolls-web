import { KeyRound, Plus } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useStore } from 'zustand';
import type { Actor, Role } from '../../../domain/types';
import type { NewUserInput, PanelUser } from '../../../server/users/service';
import { usersApi } from '../api';
import { toastStore } from '../stores/toast-store';
import { createUsersStore, type UsersApi } from '../stores/users-store';
import { Button, Dialog, Field, Select, Switch } from '../ui';

export interface UsersScreenProps {
  /** Quien entró (admin). Su fila avisa que no puede desactivarse. */
  actor: Actor;
  initial: PanelUser[];
  api?: UsersApi;
}

// Mismos límites que el servidor (src/server/users/service.ts).
const MIN_PASSWORD = 10;
const MAX_PASSWORD = 128;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLE_LABEL: Record<Role, string> = { admin: 'Administración', sales: 'Ventas', logistics: 'Logística' };
const ROLE_OPTIONS = (Object.keys(ROLE_LABEL) as Role[]).map((r) => ({ value: r, label: ROLE_LABEL[r] }));

function passwordError(password: string): string | undefined {
  if (password.length < MIN_PASSWORD) return `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`;
  if (password.length > MAX_PASSWORD) return `La contraseña puede tener como máximo ${MAX_PASSWORD} caracteres`;
  return undefined;
}

function NewUserDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (input: NewUserInput) => Promise<boolean> }) {
  const formId = useId();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('sales');
  // La contraseña vive solo en este formulario: no pasa por el store ni se registra.
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const errors = {
    name: name.trim() ? undefined : 'Escribe el nombre',
    email: EMAIL_RE.test(email.trim()) ? undefined : 'Escribe un correo válido, por ejemplo ana@belrolls.pe',
    password: passwordError(password),
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setTried(true);
    if (errors.name || errors.email || errors.password || saving) return;
    setSaving(true);
    const ok = await onCreate({ name: name.trim(), email: email.trim(), role, password });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog
      open
      title="Nuevo usuario"
      subtitle="Entra al panel con su correo y esta contraseña."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={saving} loadingLabel="Creando usuario">
            Crear usuario
          </Button>
        </>
      }
    >
      <form id={formId} className="p-aform" onSubmit={submit} noValidate>
        <Field label="Nombre" value={name} autoComplete="off" error={tried ? errors.name : undefined} onChange={(e) => setName(e.currentTarget.value)} />
        <Field
          label="Correo"
          type="email"
          autoComplete="off"
          value={email}
          error={tried ? errors.email : undefined}
          onChange={(e) => setEmail(e.currentTarget.value)}
        />
        <Select label="Rol" value={role} options={ROLE_OPTIONS} onChange={(e) => setRole(e.currentTarget.value as Role)} />
        <Field
          label="Contraseña"
          type="password"
          autoComplete="new-password"
          hint={`Al menos ${MIN_PASSWORD} caracteres`}
          value={password}
          error={tried ? errors.password : undefined}
          onChange={(e) => setPassword(e.currentTarget.value)}
        />
      </form>
    </Dialog>
  );
}

function ResetPasswordDialog({
  user,
  onClose,
  onReset,
}: {
  user: PanelUser;
  onClose: () => void;
  onReset: (password: string) => Promise<boolean>;
}) {
  const formId = useId();
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const error = passwordError(password);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setTried(true);
    if (error || saving) return;
    setSaving(true);
    const ok = await onReset(password);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog
      open
      title="Restablecer contraseña"
      subtitle={`Para ${user.name}. Se cerrarán sus sesiones abiertas.`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={saving} loadingLabel="Guardando contraseña">
            Guardar contraseña
          </Button>
        </>
      }
    >
      <form id={formId} className="p-aform" onSubmit={submit} noValidate>
        <Field
          label="Nueva contraseña"
          type="password"
          autoComplete="new-password"
          hint={`Al menos ${MIN_PASSWORD} caracteres`}
          value={password}
          error={tried ? error : undefined}
          onChange={(e) => setPassword(e.currentTarget.value)}
        />
      </form>
    </Dialog>
  );
}

// /panel/usuarios: lista, rol, activo, alta y cambio de contraseña.
export function UsersScreen({ actor, initial, api = usersApi }: UsersScreenProps) {
  const [store] = useState(() =>
    createUsersStore(api, initial, (text) => toastStore.getState().push({ kind: 'error', text })),
  );
  const users = useStore(store, (s) => s.users);
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<PanelUser | null>(null);

  const reset = async (target: PanelUser, password: string) => {
    const ok = await store.getState().resetPassword(target.id, password);
    if (ok) toastStore.getState().push({ kind: 'ok', text: `Contraseña de ${target.name} actualizada` });
    return ok;
  };

  return (
    <div className="p-admin">
      <div className="p-head">
        <div>
          <h1 className="p-title">Usuarios</h1>
          <p className="p-sub">Quién entra al panel y con qué rol. Desactivar cierra sus sesiones al momento.</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
          Nuevo usuario
        </Button>
      </div>

      <section className="p-card p-rcard">
        <table className="p-table p-table--users">
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Correo</th>
              <th scope="col">Rol</th>
              <th scope="col">Estado</th>
              <th scope="col">
                <span className="p-sr">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const me = u.id === actor.id;
              return (
                <tr key={u.id} className={u.active ? undefined : 'is-off'}>
                  <td className="p-table__name">
                    {u.name}
                    {me && <small>Tu usuario: no puedes desactivarte ni quitarte el rol de admin.</small>}
                  </td>
                  <td data-label="Correo" className="p-table__email">
                    {u.email}
                  </td>
                  <td data-label="Rol">
                    <Select
                      ariaLabel={`Rol de ${u.name}`}
                      value={u.role ?? ''}
                      options={u.role ? ROLE_OPTIONS : [{ value: '', label: 'Sin rol', disabled: true }, ...ROLE_OPTIONS]}
                      onChange={(e) => void store.getState().setRole(u.id, e.currentTarget.value as Role)}
                    />
                  </td>
                  <td data-label="Estado">
                    <Switch
                      checked={u.active}
                      label={`Activo: ${u.name}`}
                      onText="Activo"
                      offText="Inactivo"
                      onChange={(v) => void store.getState().setActive(u.id, v)}
                    />
                  </td>
                  <td className="p-table__acts">
                    <Button variant="ghost" aria-label={`Restablecer contraseña de ${u.name}`} onClick={() => setResetting(u)}>
                      <KeyRound size={16} strokeWidth={2} aria-hidden="true" />
                      Restablecer contraseña
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {creating && <NewUserDialog onClose={() => setCreating(false)} onCreate={(input) => store.getState().create(input)} />}
      {resetting && (
        <ResetPasswordDialog
          user={resetting}
          onClose={() => setResetting(null)}
          onReset={(password) => reset(resetting, password)}
        />
      )}
    </div>
  );
}
