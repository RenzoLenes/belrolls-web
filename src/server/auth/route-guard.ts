import { can } from '../../domain/permissions';
import type { Action, Actor } from '../../domain/types';

export type RouteDecision = { type: 'allow' } | { type: 'redirect'; to: string } | { type: 'forbidden' };

export const LOGIN_PATH = '/panel/login';

// Segmentos en minúsculas, sin barras vacías: '/PANEL//Reportes/' → ['panel', 'reportes'].
// Así la barra final, las mayúsculas o las barras dobles dan la misma decisión.
function segments(pathname: string): string[] {
  return pathname.toLowerCase().split('/').filter(Boolean);
}

function isPanelSegments(s: string[]): boolean {
  return s[0] === 'panel' || (s[0] === 'api' && s[1] === 'panel');
}

// Solo /panel* y /api/panel*, comparando segmentos enteros (no '/panelx' ni '/api/panelista').
export function isPanelPath(pathname: string): boolean {
  return isPanelSegments(segments(pathname));
}

// Rutas que necesitan `locals.actor`: el panel, su API y las Astro Actions (/_actions/*).
// En las acciones no se aplica guardRoute: cada acción exige su actor (Task 9).
export function needsActor(pathname: string): boolean {
  const s = segments(pathname);
  return isPanelSegments(s) || s[0] === '_actions';
}

export function isPanelApiPath(pathname: string): boolean {
  const s = segments(pathname);
  return s[0] === 'api' && s[1] === 'panel';
}

// Sección (con todas sus subrutas) → permiso que exige. Lo demás del panel lo ven todos los roles.
const SECTION_RULES: { prefix: string[]; action: Action }[] = [
  { prefix: ['panel', 'pos'], action: 'order.create' },
  { prefix: ['panel', 'reportes'], action: 'reports.view' },
  { prefix: ['api', 'panel', 'export'], action: 'reports.view' },
  { prefix: ['panel', 'productos'], action: 'catalog.manage' },
  { prefix: ['panel', 'usuarios'], action: 'users.manage' },
];

const startsWith = (s: string[], prefix: string[]) => prefix.every((p, i) => s[i] === p);

const HOME_BY_ROLE: Record<Actor['role'], string | null> = {
  admin: '/panel/reportes',
  logistics: '/panel/pedidos',
  sales: null,
};

export function guardRoute(pathname: string, actor: Actor | null): RouteDecision {
  const s = segments(pathname);
  if (!isPanelSegments(s)) return { type: 'allow' };
  if (s.length === 2 && s[0] === 'panel' && s[1] === 'login') return { type: 'allow' };
  if (!actor) return { type: 'redirect', to: LOGIN_PATH };

  if (s.length === 1 && s[0] === 'panel') {
    const home = HOME_BY_ROLE[actor.role];
    return home ? { type: 'redirect', to: home } : { type: 'allow' };
  }

  const rule = SECTION_RULES.find((r) => startsWith(s, r.prefix));
  if (rule && !can(actor, rule.action)) return { type: 'forbidden' };
  return { type: 'allow' };
}
