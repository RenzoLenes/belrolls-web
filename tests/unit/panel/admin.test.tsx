// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Actor, PanelCatalog, PanelOption, PanelProduct } from '../../../src/domain/types';
import type { Report } from '../../../src/server/reports/service';
import type { PanelUser } from '../../../src/server/users/service';

// Las pantallas hablan con el servidor por api.ts (Astro Actions); aquí se reemplaza por props.
vi.mock('../../../src/components/panel/api', () => ({
  ordersApi: {},
  posApi: {},
  detailApi: {},
  reportsApi: {},
  catalogApi: {},
  usersApi: {},
}));

import { downloadExport } from '../../../src/components/panel/admin/export-download';
import { ProductsScreen } from '../../../src/components/panel/admin/ProductsScreen';
import { ReportsScreen } from '../../../src/components/panel/admin/ReportsScreen';
import { UsersScreen } from '../../../src/components/panel/admin/UsersScreen';
import { REFRESH_DELAY_MS } from '../../../src/components/panel/ui/Refreshing';
import type { CatalogApi } from '../../../src/components/panel/stores/catalog-store';
import type { ReportsApi } from '../../../src/components/panel/stores/reports-store';
import { toastStore } from '../../../src/components/panel/stores/toast-store';
import type { UsersApi } from '../../../src/components/panel/stores/users-store';

const admin: Actor = { id: 'u-admin', name: 'Bel Admin', role: 'admin' };
const NOW = new Date('2026-12-23T19:05:00Z'); // miércoles 14:05 en Lima
const TODAY = { from: '2026-12-23', to: '2026-12-23' };

const never = <T,>() => new Promise<T>(() => {});
const flush = () => act(() => new Promise((r) => setTimeout(r, 0)));
const toastTexts = () => toastStore.getState().toasts.map((t) => t.text);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  for (const t of toastStore.getState().toasts) toastStore.getState().dismiss(t.id);
});

function report(over: Partial<Report['totals']> = {}): Report {
  return {
    totals: { sold: 9600, orders: 3, closed: 1, toCollect: 3200, toDeliver: 2, voidedCount: 0, voidedAmount: 0, ...over },
    byDay: [{ day: '2026-12-23', orders: 3, total: 9600 }],
    bySeller: [{ userId: 'u-sales', name: 'Andrea Ventas', orders: 3, total: 9600 }],
    byPayment: [{ method: 'yape', orders: 3, total: 9600 }],
    topProducts: [{ productId: 'clasico', name: 'Clásico', units: 6, revenue: 9600 }],
    boxFlavors: [],
    topOptions: [],
  };
}

function reportsApi(over: Partial<ReportsApi> = {}): ReportsApi {
  return { get: vi.fn(async () => report()), exportXlsx: vi.fn(async () => {}), ...over };
}

const statValue = (label: string) => screen.getByText(label, { selector: '.p-stat small' }).closest('.p-stat');

describe('ReportsScreen', () => {
  it("al cambiar a 'Este mes' → lo de antes se queda atenuado con un círculo; al resolver entra 'S/ 4,812.00' con fundido", async () => {
    let resolve!: (r: Report) => void;
    const api = reportsApi({ get: vi.fn(() => new Promise<Report>((r) => (resolve = r))) });
    const { container } = render(<ReportsScreen initial={report()} initialRange={TODAY} api={api} now={NOW} />);
    expect(statValue('Vendido')).toHaveTextContent('S/ 96.00');
    expect(container.querySelector('.p-fade-in')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Este mes' }));

    expect(api.get).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-31' });
    // Al instante no se borra ni se atenúa nada: así una respuesta rápida no parpadea.
    expect(container.querySelector('[data-refreshing]')).toBeNull();
    expect(statValue('Vendido')).toHaveTextContent('S/ 96.00');

    await act(() => new Promise((r) => setTimeout(r, REFRESH_DELAY_MS + 50)));

    expect(container.querySelector('[data-refreshing]')).not.toBeNull();
    expect(screen.getByRole('status', { name: 'Actualizando' })).toBeTruthy();
    expect(statValue('Vendido')).toHaveTextContent('S/ 96.00');
    expect(container.querySelector('[data-skeleton]')).toBeNull();

    await act(async () => resolve(report({ sold: 481200 })));

    expect(container.querySelector('[data-refreshing]')).toBeNull();
    expect(screen.queryByRole('status', { name: 'Actualizando' })).toBeNull();
    expect(statValue('Vendido')).toHaveTextContent('S/ 4,812.00');
    expect(container.querySelector('.p-refresh__body.p-fade-in')).not.toBeNull();
  });

  it('si el reporte llega antes de la espera, la vista nunca se atenúa', async () => {
    const api = reportsApi({ get: vi.fn(async () => report({ sold: 481200 })) });
    const { container } = render(<ReportsScreen initial={report()} initialRange={TODAY} api={api} now={NOW} />);

    fireEvent.click(screen.getByRole('button', { name: 'Este mes' }));
    await flush();
    expect(statValue('Vendido')).toHaveTextContent('S/ 4,812.00');

    await act(() => new Promise((r) => setTimeout(r, REFRESH_DELAY_MS + 50)));
    expect(container.querySelector('[data-refreshing]')).toBeNull();
  });

  it('muestra los 5 totales, aparte los anulados, y las tablas del reporte', () => {
    render(
      <ReportsScreen
        initial={report({ voidedCount: 2, voidedAmount: 6400 })}
        initialRange={TODAY}
        api={reportsApi()}
        now={NOW}
      />,
    );
    expect(statValue('Pedidos')).toHaveTextContent('3');
    expect(statValue('Cerrados')).toHaveTextContent('1');
    expect(statValue('Por cobrar')).toHaveTextContent('S/ 32.00');
    expect(statValue('Por entregar')).toHaveTextContent('2');
    expect(screen.getByText(/2 pedidos anulados/)).toHaveTextContent('S/ 64.00');
    for (const title of ['Por día', 'Por vendedor', 'Por método de pago', 'Productos más vendidos', 'Sabores en cajas']) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    }
    expect(screen.getByRole('heading', { name: 'Rellenos más pedidos' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Coberturas más pedidas' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Toppings más pedidos' })).toBeTruthy();
    expect(screen.getAllByText('Andrea Ventas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Yape').length).toBeGreaterThan(0);
  });

  it('«Esta semana» pide de lunes a domingo; «Personalizado» con desde > hasta no pide y avisa en el campo', async () => {
    const api = reportsApi();
    render(<ReportsScreen initial={report()} initialRange={TODAY} api={api} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Esta semana' }));
    expect(api.get).toHaveBeenLastCalledWith({ from: '2026-12-21', to: '2026-12-27' });
    await flush();

    // «Personalizado» arranca con el rango que se ve y no pide nada hasta que se cambia una fecha.
    const before = vi.mocked(api.get).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Personalizado' }));
    expect(api.get).toHaveBeenCalledTimes(before);
    expect(screen.getByLabelText('Desde')).toHaveValue('2026-12-21');
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-22' } });
    expect(api.get).toHaveBeenLastCalledWith({ from: '2026-12-21', to: '2026-12-22' });
    await flush();
    const calls = vi.mocked(api.get).mock.calls.length;
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-25' } });
    expect(screen.getByText('La fecha inicial es posterior a la final')).toBeTruthy();
    expect(api.get).toHaveBeenCalledTimes(calls);

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } });
    expect(api.get).toHaveBeenLastCalledWith({ from: '2026-12-01', to: '2026-12-22' });
  });

  it('si el reporte falla, vuelve al anterior y sale un aviso', async () => {
    const api = reportsApi({ get: vi.fn(async () => Promise.reject(new Error('El rango de fechas no es válido'))) });
    render(<ReportsScreen initial={report()} initialRange={TODAY} api={api} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Este mes' }));
    await flush();
    expect(statValue('Vendido')).toHaveTextContent('S/ 96.00');
    expect(toastTexts()).toContain('El rango de fechas no es válido');
    expect(screen.getByRole('button', { name: 'Hoy' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('«Exportar Excel» muestra el spinner con «Exportando Excel» y no exporta dos veces', async () => {
    let done!: () => void;
    const api = reportsApi({ exportXlsx: vi.fn(() => new Promise<void>((r) => (done = r))) });
    render(<ReportsScreen initial={report()} initialRange={TODAY} api={api} now={NOW} />);
    fireEvent.click(screen.getByRole('button', { name: 'Exportar Excel' }));
    const busy = screen.getByRole('button', { name: 'Exportando Excel' });
    expect(busy).toBeDisabled();
    expect(busy.querySelector('[data-spinner]')).not.toBeNull();
    fireEvent.click(busy);
    expect(api.exportXlsx).toHaveBeenCalledTimes(1);
    expect(api.exportXlsx).toHaveBeenCalledWith(TODAY);
    await act(async () => done());
    expect(screen.getByRole('button', { name: 'Exportar Excel' })).not.toBeDisabled();
  });
});

describe('downloadExport', () => {
  it('descarga el blob con el nombre de Content-Disposition y libera la URL', async () => {
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const clicks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this);
    });
    const fetchImpl = vi.fn(
      async () =>
        new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'content-disposition': 'attachment; filename="belrolls-ventas-2026-12-01-a-2026-12-31.xlsx"' },
        }),
    );
    await downloadExport({ from: '2026-12-01', to: '2026-12-31' }, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledWith('/api/panel/export?from=2026-12-01&to=2026-12-31', expect.anything());
    expect(clicks).toHaveLength(1);
    expect(clicks[0].download).toBe('belrolls-ventas-2026-12-01-a-2026-12-31.xlsx');
    expect(clicks[0].href).toBe('blob:x');
    await new Promise((r) => setTimeout(r, 0));
    expect(revoke).toHaveBeenCalledWith('blob:x');
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('sin Content-Disposition usa belrolls-ventas-{from}-a-{to}.xlsx', async () => {
    Object.assign(URL, { createObjectURL: () => 'blob:y', revokeObjectURL: () => {} });
    const clicks: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(this);
    });
    await downloadExport(TODAY, async () => new Response(new Uint8Array([1]), { status: 200 }));
    expect(clicks[0].download).toBe('belrolls-ventas-2026-12-23-a-2026-12-23.xlsx');
  });

  it('si el servidor rechaza, lanza su mensaje (o uno genérico)', async () => {
    const bad = async () =>
      new Response(JSON.stringify({ error: 'La fecha inicial es posterior a la final' }), {
        status: 400,
        headers: { 'content-type': 'application/json' },
      });
    await expect(downloadExport(TODAY, bad)).rejects.toThrow('La fecha inicial es posterior a la final');
    await expect(downloadExport(TODAY, async () => new Response('boom', { status: 500 }))).rejects.toThrow(
      'No se pudo exportar el Excel',
    );
  });
});

function product(over: Partial<PanelProduct> = {}): PanelProduct {
  return { id: 'clasico', name: 'Clásico', kind: 'flavor', price: 1600, boxSize: null, image: null, visible: true, sort: 0, ...over };
}
function option(over: Partial<PanelOption> = {}): PanelOption {
  return { kind: 'filling', id: 'manjar', name: 'Manjar', price: 200, visible: true, sort: 0, ...over };
}
const catalog: PanelCatalog = {
  products: [product(), product({ id: 'caja-6', name: 'Caja x6', kind: 'box', price: 4800, boxSize: 6, sort: 1 })],
  options: [option(), option({ kind: 'cover', id: 'glase', name: 'Glaseado', price: 0 }), option({ kind: 'topping', id: 'nuez', name: 'Nuez', price: 300 })],
  maxToppings: 1,
};

function catalogApi(over: Partial<CatalogApi> = {}): CatalogApi {
  return {
    saveProduct: vi.fn(async (input) => product({ ...input, id: input.id ?? 'nuevo', boxSize: input.boxSize ?? null })),
    setProductVisible: vi.fn(async () => {}),
    saveOption: vi.fn(async (input) => option({ ...input, id: input.id ?? 'nueva' })),
    setOptionVisible: vi.fn(async () => {}),
    ...over,
  };
}

describe('ProductsScreen', () => {
  it("precio '21.5' en el campo → guarda 2150", async () => {
    const api = catalogApi();
    render(<ProductsScreen initial={catalog} api={api} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar Clásico' })[0]);
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Precio (S/)'), { target: { value: '21.5' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Guardar' }));
    expect(api.saveProduct).toHaveBeenCalledWith({ id: 'clasico', name: 'Clásico', kind: 'flavor', price: 2150, boxSize: null });
    await flush();
    expect(screen.getAllByText('S/ 21.50').length).toBeGreaterThan(0);
  });

  it('un precio con 3 decimales no se guarda y avisa en el campo', () => {
    const api = catalogApi();
    render(<ProductsScreen initial={catalog} api={api} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Editar Clásico' })[0]);
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Precio (S/)'), { target: { value: '21.555' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Guardar' }));
    expect(api.saveProduct).not.toHaveBeenCalled();
    expect(dialog.getByText('Usa como máximo 2 decimales')).toBeTruthy();
  });

  it('«Nuevo producto» de tipo caja pide el tamaño y lo manda', async () => {
    const api = catalogApi();
    render(<ProductsScreen initial={catalog} api={api} />);
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo producto' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.queryByLabelText('Tamaño de caja')).toBeNull();
    fireEvent.change(dialog.getByLabelText('Nombre'), { target: { value: 'Caja x12' } });
    fireEvent.change(dialog.getByLabelText('Tipo'), { target: { value: 'box' } });
    fireEvent.change(dialog.getByLabelText('Precio (S/)'), { target: { value: '90' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Crear producto' }));
    expect(dialog.getByText('Escribe cuántos minis lleva la caja')).toBeTruthy();
    expect(api.saveProduct).not.toHaveBeenCalled();
    fireEvent.change(dialog.getByLabelText('Tamaño de caja'), { target: { value: '12' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Crear producto' }));
    expect(api.saveProduct).toHaveBeenCalledWith({ name: 'Caja x12', kind: 'box', price: 9000, boxSize: 12 });
    await flush();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByText('Caja x12').length).toBeGreaterThan(0);
  });

  it('ocultar una opción cambia al instante; si el servidor rechaza, vuelve y avisa', async () => {
    let reject!: (e: Error) => void;
    const api = catalogApi({ setOptionVisible: vi.fn(() => new Promise<void>((_, r) => (reject = r))) });
    render(<ProductsScreen initial={catalog} api={api} />);
    const sw = screen.getAllByRole('switch', { name: 'Visible: Manjar' })[0];
    expect(sw).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(sw);
    expect(api.setOptionVisible).toHaveBeenCalledWith('filling', 'manjar', false);
    expect(screen.getAllByRole('switch', { name: 'Visible: Manjar' })[0]).toHaveAttribute('aria-checked', 'false');
    await act(async () => reject(new Error('La opción no existe')));
    expect(screen.getAllByRole('switch', { name: 'Visible: Manjar' })[0]).toHaveAttribute('aria-checked', 'true');
    expect(toastTexts()).toContain('La opción no existe');
  });

  it('agrupa las opciones en rellenos, coberturas y toppings', () => {
    render(<ProductsScreen initial={catalog} api={catalogApi()} />);
    for (const title of ['Rellenos', 'Coberturas', 'Toppings']) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    }
  });
});

function user(over: Partial<PanelUser> = {}): PanelUser {
  return {
    id: 'u-admin',
    name: 'Bel Admin',
    email: 'admin@belrolls.pe',
    role: 'admin',
    active: true,
    createdAt: new Date('2026-12-01T15:00:00Z'),
    ...over,
  };
}
const users = [user(), user({ id: 'u-sales', name: 'Andrea Ventas', email: 'andrea@belrolls.pe', role: 'sales' })];

function usersApi(over: Partial<UsersApi> = {}): UsersApi {
  return {
    create: vi.fn(async (input) => user({ id: 'u-new', name: input.name, email: input.email, role: input.role })),
    setRole: vi.fn(async (id, role) => user({ ...users.find((u) => u.id === id), role })),
    setActive: vi.fn(async (id, active) => user({ ...users.find((u) => u.id === id), active })),
    resetPassword: vi.fn(async () => {}),
    ...over,
  };
}

describe('UsersScreen', () => {
  it("setActive rechazado con 'Debe quedar al menos un admin activo' → el interruptor vuelve a 'Activo' y hay un toast de error con ese texto", async () => {
    let reject!: (e: Error) => void;
    const api = usersApi({ setActive: vi.fn(() => new Promise<PanelUser>((_, r) => (reject = r))) });
    render(<UsersScreen actor={admin} initial={users} api={api} />);
    const sw = () => screen.getAllByRole('switch', { name: 'Activo: Bel Admin' })[0];
    expect(sw()).toHaveAttribute('aria-checked', 'true');
    expect(sw()).toHaveTextContent('Activo');

    fireEvent.click(sw());
    expect(api.setActive).toHaveBeenCalledWith('u-admin', false);
    expect(sw()).toHaveAttribute('aria-checked', 'false');
    expect(sw()).toHaveTextContent('Inactivo');

    await act(async () => reject(new Error('Debe quedar al menos un admin activo')));
    expect(sw()).toHaveAttribute('aria-checked', 'true');
    expect(sw()).toHaveTextContent('Activo');
    const toast = toastStore.getState().toasts.find((t) => t.text === 'Debe quedar al menos un admin activo');
    expect(toast?.kind).toBe('error');
  });

  it('cambiar el rol es optimista y queda lo que devuelve el servidor', async () => {
    const api = usersApi();
    render(<UsersScreen actor={admin} initial={users} api={api} />);
    const select = () => screen.getAllByLabelText('Rol de Andrea Ventas')[0] as HTMLSelectElement;
    fireEvent.change(select(), { target: { value: 'logistics' } });
    expect(select().value).toBe('logistics');
    expect(api.setRole).toHaveBeenCalledWith('u-sales', 'logistics');
    await flush();
    expect(select().value).toBe('logistics');
  });

  it('«Nuevo usuario» exige contraseña de 10 caracteres y agrega al usuario', async () => {
    const api = usersApi();
    render(<UsersScreen actor={admin} initial={users} api={api} />);
    fireEvent.click(screen.getByRole('button', { name: 'Nuevo usuario' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Nombre'), { target: { value: 'Luis Reparto' } });
    fireEvent.change(dialog.getByLabelText('Correo'), { target: { value: 'luis@belrolls.pe' } });
    fireEvent.change(dialog.getByLabelText('Contraseña'), { target: { value: 'corta' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Crear usuario' }));
    expect(dialog.getByText('La contraseña debe tener al menos 10 caracteres')).toBeTruthy();
    expect(api.create).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByLabelText('Contraseña'), { target: { value: 'una-clave-larga' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Crear usuario' }));
    expect(api.create).toHaveBeenCalledWith({
      name: 'Luis Reparto',
      email: 'luis@belrolls.pe',
      role: 'sales',
      password: 'una-clave-larga',
    });
    await flush();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByText('Luis Reparto').length).toBeGreaterThan(0);
  });

  it('«Restablecer contraseña» pide la nueva contraseña y la manda', async () => {
    const api = usersApi();
    render(<UsersScreen actor={admin} initial={users} api={api} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Restablecer contraseña de Andrea Ventas' })[0]);
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Nueva contraseña'), { target: { value: 'nueva-clave-2027' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Guardar contraseña' }));
    expect(api.resetPassword).toHaveBeenCalledWith('u-sales', 'nueva-clave-2027');
    await flush();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toastTexts()).toContain('Contraseña de Andrea Ventas actualizada');
  });
});
