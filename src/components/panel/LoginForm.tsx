import { useState } from 'react';
import { authClient } from '../../lib/auth-client';
import { Button, Field } from './ui';

const WRONG = 'Correo o contraseña incorrectos';
const TOO_MANY = 'Demasiados intentos, espera un minuto';

// Entrar al panel con correo y contraseña. Si sale bien, va a /panel.
export function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: { preventDefault: () => void }) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: failed } = await authClient.signIn.email({ email: email.trim(), password });
      if (failed) {
        // 429: el límite de intentos de Better Auth (10 por minuto).
        setError(failed.status === 429 ? TOO_MANY : WRONG);
        setBusy(false);
        return;
      }
      window.location.assign('/panel');
    } catch {
      setError(WRONG);
      setBusy(false);
    }
  }

  return (
    // method="post": si alguien envía antes de que cargue el JS, la clave nunca queda en la URL.
    <form className="p-login__form" method="post" onSubmit={submit} noValidate>
      <Field
        label="Correo"
        type="email"
        name="email"
        autoComplete="username"
        inputMode="email"
        required
        value={email}
        onChange={(e) => setEmail(e.currentTarget.value)}
      />
      <Field
        label="Contraseña"
        type="password"
        name="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.currentTarget.value)}
      />
      {error && (
        <p className="p-alert" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" size="lg" className="p-block" loading={busy} loadingLabel="Entrando">
        Entrar
      </Button>
    </form>
  );
}
