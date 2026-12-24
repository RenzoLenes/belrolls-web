import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

// La web pública sigue prerenderizada; cada página del panel declara
// `export const prerender = false` y corre en el servidor de Node.
export default defineConfig({
  site: 'https://belrolls.com',
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  // El panel nunca entra al sitemap: no es para buscadores.
  integrations: [react(), sitemap({ filter: (page) => !new URL(page).pathname.startsWith('/panel') })],
  server: { port: 4321 },
});
