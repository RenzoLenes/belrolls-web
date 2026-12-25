// Usuarios de prueba del panel para las e2e. Son falsos (dominio .test) y solo existen
// en la base `belrolls_test`, que scripts/panel-e2e-setup.ts borra y siembra en cada corrida.
// Nunca usar estas credenciales fuera de las pruebas.

export type PanelRole = 'admin' | 'sales' | 'logistics';

export interface PanelTestUser {
  role: PanelRole;
  name: string;
  email: string;
  password: string;
  // IP con que entra en las pruebas (header x-real-ip): imita al proxy reverso para que
  // cada rol tenga su propio contador en el límite de intentos de login de Better Auth.
  ip: string;
}

export const PANEL_USERS: Record<PanelRole, PanelTestUser> = {
  admin: {
    role: 'admin',
    name: 'Ana Admin',
    email: 'admin@belrolls.test',
    password: 'prueba-admin-2026',
    ip: '198.51.100.1',
  },
  sales: {
    role: 'sales',
    name: 'Vera Ventas',
    email: 'ventas@belrolls.test',
    password: 'prueba-ventas-2026',
    ip: '198.51.100.2',
  },
  logistics: {
    role: 'logistics',
    name: 'Leo Logística',
    email: 'logistica@belrolls.test',
    password: 'prueba-logistica-2026',
    ip: '198.51.100.3',
  },
};

// Sesión guardada de cada rol (tests/e2e/.auth está ignorado en git).
export const authFile = (role: PanelRole) => `tests/e2e/.auth/${role}.json`;

// Cabecera con el IP del rol: se pone en el contexto del navegador de ese rol.
export const ipHeaders = (role: PanelRole) => ({ 'x-real-ip': PANEL_USERS[role].ip });
