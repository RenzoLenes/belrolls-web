import { defineConfig } from '@playwright/test';

// Se usa el Chrome instalado para no descargar navegadores.
export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:4321', channel: 'chrome' },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'pnpm build && pnpm exec astro preview --ignore-lock',
    url: 'http://localhost:4321',
    reuseExistingServer: false,
  },
});
