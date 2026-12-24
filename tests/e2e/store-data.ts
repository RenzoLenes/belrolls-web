import type { Page } from '@playwright/test';

// Temporada fija de las e2e: las pruebas de fechas no dependen de las fechas reales de
// src/data/store-settings.ts, que la dueña cambia cuando abre o cierra la venta.
export const TEST_SEASON = { ordersFrom: '2026-12-18', deliverFrom: '2026-12-21', deliverTo: '2026-12-31' };

export type StoreJson = { catalog: any; settings: any };

// Reemplaza los datos incrustados en #store-data antes de que la página los lea. Siempre deja la
// temporada de prueba y ningún día cerrado; `mutate` cambia lo que cada prueba necesite. Si se
// llama otra vez en la misma prueba, la ruta nueva tiene prioridad sobre la anterior.
export async function withStoreData(page: Page, mutate: (data: StoreJson) => void = () => {}) {
  await page.route((url) => url.pathname === '/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const body = html.replace(
      /(<script[^>]*id="store-data"[^>]*>)([\s\S]*?)(<\/script>)/,
      (_m, open: string, json: string, close: string) => {
        const data = JSON.parse(json) as StoreJson;
        data.settings.seasons = [TEST_SEASON];
        data.settings.closedDates = [];
        mutate(data);
        return open + JSON.stringify(data).replace(/</g, '\\u003c') + close;
      },
    );
    await route.fulfill({ response, body });
  });
}
