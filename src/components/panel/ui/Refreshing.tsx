import { useEffect, useState, type ReactNode } from 'react';
import { Spinner } from './Spinner';

/** Espera antes de atenuar: si la respuesta llega antes, la vista no parpadea. */
export const REFRESH_DELAY_MS = 150;

// Devuelve `true` solo si `active` sigue encendido después de `delayMs`.
export function useDelayedFlag(active: boolean, delayMs = REFRESH_DELAY_MS): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!active) {
      setOn(false);
      return;
    }
    const t = setTimeout(() => setOn(true), delayMs);
    return () => clearTimeout(t);
  }, [active, delayMs]);
  return on;
}

interface RefreshingProps {
  /** Se está pidiendo otra vez lo que ya se ve (por ejemplo, al cambiar un filtro). */
  busy: boolean;
  /** Cambia cada vez que llegan datos nuevos: el contenido entra con un fundido. */
  version: number;
  children: ReactNode;
}

// Al actualizar una vista que ya tiene datos, no se borra: queda atenuada con un círculo
// girando, y lo nuevo entra con un fundido suave. El esqueleto es solo para la primera carga.
export function Refreshing({ busy, version, children }: RefreshingProps) {
  const dim = useDelayedFlag(busy);
  return (
    <div className="p-refresh" data-refreshing={dim ? '' : undefined} aria-busy={busy || undefined}>
      <div key={version} className={version > 0 ? 'p-refresh__body p-fade-in' : 'p-refresh__body'}>
        {children}
      </div>
      {dim && (
        <span className="p-refresh__spin" aria-label="Actualizando" role="status">
          <Spinner size="lg" />
        </span>
      )}
    </div>
  );
}
