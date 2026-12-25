import { expect, test as setup } from '@playwright/test';
import { waitForIslands } from './fixtures/islands';
import { authFile, ipHeaders, PANEL_USERS, type PanelRole } from './fixtures/panel-users';

// Cada rol entra por la pantalla de login y llega a su inicio; la sesión queda guardada
// para que las pruebas del panel no vuelvan a iniciar sesión.
const HOME: Record<PanelRole, RegExp> = {
  admin: /\/panel\/reportes$/,
  sales: /\/panel$/,
  logistics: /\/panel\/pedidos$/,
};

for (const role of Object.keys(PANEL_USERS) as PanelRole[]) {
  setup(`inicia sesión como ${role}`, async ({ browser, baseURL }) => {
    const user = PANEL_USERS[role];
    // Cada rol con su propio IP, como lo pondría el proxy: no comparten el límite de intentos.
    const context = await browser.newContext({ baseURL, extraHTTPHeaders: ipHeaders(role) });
    const page = await context.newPage();
    await page.goto('/panel/login');
    await waitForIslands(page);
    await page.getByLabel('Correo').fill(user.email);
    await page.getByLabel('Contraseña').fill(user.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(HOME[role]);
    await context.storageState({ path: authFile(role) });
    await context.close();
  });
}
