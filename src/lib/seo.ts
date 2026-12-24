// SEO de la web pública: funciones puras que las páginas solo imprimen.

// Dirección oficial de una página, siempre con el dominio de `site` (sin www).
export function canonicalUrl(site: URL, pathname: string): string {
  return new URL(pathname, site).href;
}

// El panel y la API no se indexan; el sitemap lo genera @astrojs/sitemap.
export function robotsTxt(site: URL): string {
  return [
    'User-agent: *',
    'Disallow: /panel',
    'Disallow: /api',
    `Sitemap: ${new URL('/sitemap-index.xml', site).href}`,
    '',
  ].join('\n');
}
