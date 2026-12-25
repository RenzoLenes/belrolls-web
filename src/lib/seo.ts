// SEO de la web pública: funciones puras que las páginas solo imprimen.
import type { Catalog } from '../data/catalog';
import type { StoreSettings } from '../data/store-settings';
import { formatSolesShort } from './pricing';

export const INSTAGRAM_URL = 'https://www.instagram.com/belrolls/';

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

const offer = (cents: number) => ({ '@type': 'Offer', price: (cents / 100).toFixed(2), priceCurrency: 'PEN' });

// Ficha de panadería para Google (schema.org/Bakery), armada desde la carta y los ajustes reales.
// Sin dirección, horario ni logo: el negocio no tiene local y el logo crema no se ve sobre blanco.
export function bakeryJsonLd({
  catalog,
  settings,
  site,
}: {
  catalog: Catalog;
  settings: StoreSettings;
  site: URL;
}): Record<string, unknown> {
  const flavors = catalog.flavors.filter((f) => f.available);
  const prices = [catalog.baseRollPrice, ...flavors.map((f) => f.price)];
  return {
    '@context': 'https://schema.org',
    '@type': 'Bakery',
    name: 'Belrolls',
    url: new URL('/', site).href,
    image: new URL('/og.jpg', site).href,
    telephone: `+${settings.whatsapp}`,
    sameAs: [INSTAGRAM_URL],
    areaServed: { '@type': 'City', name: 'Lima' },
    priceRange: `${formatSolesShort(Math.min(...prices))}–${formatSolesShort(Math.max(...prices))}`,
    hasMenu: {
      '@type': 'Menu',
      name: 'Carta de Belrolls',
      hasMenuSection: [
        {
          '@type': 'MenuSection',
          name: 'Roles de canela',
          hasMenuItem: [
            {
              '@type': 'MenuItem',
              name: 'Arma tu rol',
              description: 'Rol de canela con el relleno, la cobertura y el topping que elijas.',
              offers: offer(catalog.baseRollPrice),
            },
            ...flavors.map((f) => ({
              '@type': 'MenuItem',
              name: f.name,
              description: f.description,
              offers: offer(f.price),
            })),
          ],
        },
      ],
    },
  };
}

// JSON seguro dentro de <script>: un «</script>» en un texto no la cierra.
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
