import { defineConfig } from '@playwright/test';

// Base de las e2e del panel: la de pruebas del docker-compose.dev.yml (puerto 5437).
// scripts/panel-e2e-setup.ts la borra en cada corrida y se niega si no termina en `_test`.
const DATABASE_URL = process.env.DATABASE_URL ?? 'postgres://belrolls:belrolls@127.0.0.1:5437/belrolls_test';

// Se usa el Chrome instalado para no descargar navegadores.
export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4321', channel: 'chrome' },
  projects: [
    // Inicia sesión con cada rol y guarda la sesión en tests/e2e/.auth/{role}.json.
    { name: 'setup', testMatch: /panel-auth\.setup\.ts/ },
    {
      name: 'mobile',
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
      dependencies: ['setup'],
    },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } }, dependencies: ['setup'] },
  ],
  webServer: {
    command: 'pnpm e2e:setup && pnpm build && pnpm exec astro preview --ignore-lock',
    url: 'http://localhost:4321',
    reuseExistingServer: false,
    // Preparar la base y el build pueden pasar del minuto que da Playwright por defecto.
    timeout: 180_000,
    env: {
      DATABASE_URL,
      // `astro preview` sirve el build de producción: ahí BETTER_AUTH_URL es obligatoria.
      BETTER_AUTH_URL: 'http://localhost:4321',
      // Secreto fijo solo para pruebas.
      BETTER_AUTH_SECRET: 'e2e-only-secret-not-for-production-0123456789',
    },
  },
});
