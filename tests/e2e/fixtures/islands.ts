import type { Page } from '@playwright/test';

// Espera a que todas las islas de React de la página estén hidratadas: Astro quita el
// atributo `ssr` de cada <astro-island> al hidratarla. Antes de eso, escribir en un campo
// controlado o tocar un botón se pierde.
export async function waitForIslands(page: Page) {
  await page.waitForFunction(() => document.querySelector('astro-island[ssr]') === null);
}

// El cliente de astro:actions llama a /_actions/{name}/ (con barra final); se aceptan ambas.
export function isActionPath(url: string, name: string): boolean {
  return new URL(url).pathname.replace(/\/$/, '') === `/_actions/${name}`;
}

// Espera la respuesta de una Astro Action (POST a /_actions/{name}) que dispara `trigger`.
// Sirve para no recargar la página antes de que el servidor confirme un cambio optimista.
export async function actionResponse(page: Page, name: string, trigger: () => Promise<void>) {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && isActionPath(r.url(), name)),
    trigger(),
  ]);
  return res;
}
