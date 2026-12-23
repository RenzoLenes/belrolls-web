import { describe, expect, it } from 'vitest';
import type { Actor } from '../../../src/domain/types';
import { guardRoute, isPanelPath, needsActor } from '../../../src/server/auth/route-guard';

const admin: Actor = { id: 'a', name: 'Admin', role: 'admin' };
const sales: Actor = { id: 's', name: 'Ana', role: 'sales' };
const logi: Actor = { id: 'l', name: 'Luis', role: 'logistics' };

const allow = { type: 'allow' } as const;
const forbidden = { type: 'forbidden' } as const;
const toLogin = { type: 'redirect', to: '/panel/login' } as const;

describe('guardRoute', () => {
  it('casos del brief', () => {
    expect(guardRoute('/panel/pos', null)).toEqual(toLogin);
    expect(guardRoute('/panel/login', null)).toEqual(allow);
    expect(guardRoute('/panel/reportes', sales)).toEqual(forbidden);
    expect(guardRoute('/api/panel/export', logi)).toEqual(forbidden);
    expect(guardRoute('/panel/pos', logi)).toEqual(forbidden);
    expect(guardRoute('/panel', admin)).toEqual({ type: 'redirect', to: '/panel/reportes' });
    expect(guardRoute('/panel', logi)).toEqual({ type: 'redirect', to: '/panel/pedidos' });
    expect(guardRoute('/panel/pedidos', logi)).toEqual(allow);
    expect(guardRoute('/', null)).toEqual(allow);
  });

  it('sin sesión, todo el panel y su API van al login', () => {
    expect(guardRoute('/panel', null)).toEqual(toLogin);
    expect(guardRoute('/panel/pedidos', null)).toEqual(toLogin);
    expect(guardRoute('/panel/usuarios', null)).toEqual(toLogin);
    expect(guardRoute('/api/panel/export', null)).toEqual(toLogin);
    expect(guardRoute('/api/panel', null)).toEqual(toLogin);
  });

  it('ventas ve el inicio, el POS y pedidos, pero no lo de admin', () => {
    expect(guardRoute('/panel', sales)).toEqual(allow);
    expect(guardRoute('/panel/pos', sales)).toEqual(allow);
    expect(guardRoute('/panel/pedidos', sales)).toEqual(allow);
    expect(guardRoute('/panel/productos', sales)).toEqual(forbidden);
    expect(guardRoute('/panel/usuarios', sales)).toEqual(forbidden);
    expect(guardRoute('/api/panel/export', sales)).toEqual(forbidden);
  });

  it('admin entra a todo', () => {
    for (const p of ['/panel/pos', '/panel/reportes', '/panel/productos', '/panel/usuarios', '/api/panel/export', '/panel/pedidos']) {
      expect(guardRoute(p, admin)).toEqual(allow);
    }
  });

  it('las subrutas heredan el permiso de su sección', () => {
    expect(guardRoute('/panel/usuarios/nuevo', sales)).toEqual(forbidden);
    expect(guardRoute('/panel/reportes/diario', logi)).toEqual(forbidden);
    expect(guardRoute('/api/panel/export/xlsx', sales)).toEqual(forbidden);
    expect(guardRoute('/panel/pos/123', logi)).toEqual(forbidden);
  });

  it('/panel/login/algo no es el login: pide sesión', () => {
    expect(guardRoute('/panel/login/x', null)).toEqual(toLogin);
  });

  it('barra final y mayúsculas dan la misma decisión', () => {
    expect(guardRoute('/panel/reportes/', sales)).toEqual(forbidden);
    expect(guardRoute('/PANEL/Reportes', sales)).toEqual(forbidden);
    expect(guardRoute('/Panel/Reportes/', null)).toEqual(toLogin);
    expect(guardRoute('/API/Panel/Export/', logi)).toEqual(forbidden);
    expect(guardRoute('/panel/pos//', logi)).toEqual(forbidden);
    expect(guardRoute('//panel//usuarios', sales)).toEqual(forbidden);
    expect(guardRoute('/panel/', admin)).toEqual({ type: 'redirect', to: '/panel/reportes' });
    expect(guardRoute('/PANEL', logi)).toEqual({ type: 'redirect', to: '/panel/pedidos' });
    expect(guardRoute('/panel/login/', null)).toEqual(allow);
    expect(guardRoute('/Panel/Login', null)).toEqual(allow);
  });

  it('se compara por segmentos, no por prefijo', () => {
    expect(guardRoute('/panelx', null)).toEqual(allow);
    expect(guardRoute('/panel-ventas', null)).toEqual(allow);
    expect(guardRoute('/api/panelista', null)).toEqual(allow);
    expect(guardRoute('/api/auth/sign-in/email', null)).toEqual(allow);
    expect(guardRoute('/sabores', null)).toEqual(allow);
    expect(guardRoute('/panel/reportesx', sales)).toEqual(allow);
  });
});

describe('isPanelPath', () => {
  it('solo /panel* y /api/panel* por segmentos', () => {
    expect(isPanelPath('/panel')).toBe(true);
    expect(isPanelPath('/panel/login')).toBe(true);
    expect(isPanelPath('/PANEL/')).toBe(true);
    expect(isPanelPath('/api/panel/export')).toBe(true);
    expect(isPanelPath('/api/panel')).toBe(true);
    expect(isPanelPath('/')).toBe(false);
    expect(isPanelPath('/panelx')).toBe(false);
    expect(isPanelPath('/api/panelista')).toBe(false);
    expect(isPanelPath('/api/auth/get-session')).toBe(false);
  });
});

describe('needsActor', () => {
  it('panel, su API y las Astro Actions; nada más', () => {
    expect(needsActor('/_actions/orders.create')).toBe(true);
    expect(needsActor('/_actions/users.setRole/')).toBe(true);
    expect(needsActor('/panel/x')).toBe(true);
    expect(needsActor('/panel/login')).toBe(true);
    expect(needsActor('/api/panel/export')).toBe(true);
    expect(needsActor('/')).toBe(false);
    expect(needsActor('/_astro/x.js')).toBe(false);
    expect(needsActor('/api/auth/sign-in/email')).toBe(false);
    expect(needsActor('/_actionsx/y')).toBe(false);
    expect(needsActor('/sabores')).toBe(false);
  });
});
