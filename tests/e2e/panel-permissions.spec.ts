import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type TestInfo } from '@playwright/test';
import { actionResponse, waitForIslands } from './fixtures/islands';
import { authFile } from './fixtures/panel-users';

// El servidor rechaza lo que el rol no puede hacer aunque no haya botón (spec §3 y §7):
// se pide la página, la API o la acción directamente, sin pasar por la pantalla.

const BASE = 'http://localhost:4321';
// Mismo origen que el panel, como lo manda el navegador: así lo que se prueba es el permiso
// y no la protección de origen (CSRF).
const SAME_ORIGIN = { origin: BASE };

// POST directo a una Astro Action, como lo hace el cliente de astro:actions.
const callAction = (request: APIRequestContext, name: string, body: unknown) =>
  request.post(`/_actions/${name}`, {
    headers: { ...SAME_ORIGIN, 'content-type': 'application/json', accept: 'application/json' },
    data: JSON.stringify(body),
  });

test.describe('ventas', () => {
  test.use({ storageState: authFile('sales') });

  test('no ve reportes ni exporta el Excel', async ({ page }) => {
    const res = await page.goto('/panel/reportes');
    expect(res?.status()).toBe(403);
    await expect(page.getByRole('heading', { name: 'No tienes permiso' })).toBeVisible();

    const api = await page.request.get('/api/panel/export?from=2026-12-01&to=2026-12-31');
    expect(api.status()).toBe(403);
    expect(api.headers()['content-type']).toContain('application/json');
  });
});

test.describe('logística', () => {
  test.use({ storageState: authFile('logistics') });

  test('no puede marcar el pago llamando a la acción directo', async ({ page }) => {
    // El permiso se revisa antes de buscar el pedido: un id cualquiera basta.
    const res = await callAction(page.request, 'orders.setPayment', { orderId: randomUUID(), status: 'paid' });
    expect(res.status()).toBe(403);
    // Lo rechaza el permiso del servicio, no la protección de origen.
    expect(await res.json()).toMatchObject({ code: 'FORBIDDEN', message: 'No tienes permiso para marcar el pago' });
  });
});

test.describe('sin sesión', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('/panel/pedidos lleva al login', async ({ page }) => {
    await page.goto('/panel/pedidos');
    await expect(page).toHaveURL(/\/panel\/login$/);
  });

  test('registrar un pedido por la acción da 401', async ({ request }) => {
    // Body válido: si no pasara Zod saldría 400 y no se probaría la sesión.
    const res = await callAction(request, 'orders.create', {
      customer: { phone: '933 632 662', name: 'Sin sesión' },
      saveAddress: false,
      deliveryDate: '2027-01-15',
      deliveryAddress: 'Av. Prueba 123',
      paymentMethod: 'yape',
      paymentStatus: 'pending',
      lines: [{ kind: 'flavor', productId: 'clasico', qty: 1 }],
    });
    expect(res.status()).toBe(401);
    expect(await res.json()).toMatchObject({ code: 'UNAUTHORIZED', message: 'No has iniciado sesión' });
  });
});

// Cada proyecto (mobile, desktop) crea su propio usuario: la base es la misma en toda la corrida.
const tempUser = (testInfo: TestInfo) => {
  const tag = `${testInfo.project.name}-${Date.now()}`;
  return {
    name: `Temporal ${testInfo.project.name}`,
    email: `temporal-${tag}@belrolls.test`,
    password: `prueba-temporal-${tag}`,
  };
};

test.describe('usuario desactivado', () => {
  test.use({ storageState: authFile('admin') });

  test('su siguiente navegación va al login', async ({ page, browser, baseURL }, testInfo) => {
    const user = tempUser(testInfo);

    // El admin lo crea desde Usuarios.
    await page.goto('/panel/usuarios');
    await waitForIslands(page);
    await page.getByRole('button', { name: 'Nuevo usuario' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuevo usuario' });
    await dialog.getByLabel('Nombre').fill(user.name);
    await dialog.getByLabel('Correo').fill(user.email);
    await dialog.getByLabel('Rol').selectOption('sales');
    await dialog.getByLabel('Contraseña').fill(user.password);
    await dialog.getByRole('button', { name: 'Crear usuario' }).click();
    await expect(dialog).toBeHidden();
    const active = page.getByRole('switch', { name: `Activo: ${user.name}` });
    await expect(active).toHaveAttribute('aria-checked', 'true');

    // El usuario entra en su propio navegador, con su propio IP (límite de intentos aparte).
    const ip = testInfo.project.name === 'mobile' ? '198.51.100.11' : '198.51.100.12';
    // storageState vacío: sin él, el contexto nuevo heredaría la sesión del admin de `test.use`.
    const context = await browser.newContext({
      baseURL,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: { 'x-real-ip': ip },
    });
    const other = await context.newPage();
    await other.goto('/panel/login');
    await waitForIslands(other);
    await other.getByLabel('Correo').fill(user.email);
    await other.getByLabel('Contraseña').fill(user.password);
    await other.getByRole('button', { name: 'Entrar' }).click();
    await expect(other).toHaveURL(/\/panel$/);
    await other.goto('/panel/pedidos');
    await expect(other).toHaveURL(/\/panel\/pedidos$/);

    // El admin lo desactiva y el servidor lo confirma (al recargar sigue inactivo).
    const res = await actionResponse(page, 'users.setActive', () => active.click());
    expect(res.status(), await res.text()).toBe(200);
    await expect(active).toHaveAttribute('aria-checked', 'false');
    await page.reload();
    await expect(page.getByRole('switch', { name: `Activo: ${user.name}` })).toHaveAttribute('aria-checked', 'false');

    // Su sesión ya no vale: la siguiente navegación lo manda al login.
    await other.goto('/panel/pedidos');
    await expect(other).toHaveURL(/\/panel\/login$/);
    await context.close();
  });
});
