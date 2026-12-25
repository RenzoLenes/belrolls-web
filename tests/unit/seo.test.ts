import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/data/catalog';
import { storeSettings } from '../../src/data/store-settings';
import { formatSolesShort } from '../../src/lib/pricing';
import { bakeryJsonLd, canonicalUrl, INSTAGRAM_URL, robotsTxt, serializeJsonLd } from '../../src/lib/seo';

const site = new URL('https://belrolls.com');

describe('canonicalUrl', () => {
  it('canonical de la portada', () => {
    expect(canonicalUrl(site, '/')).toBe('https://belrolls.com/');
  });
});

describe('robotsTxt', () => {
  it('cierra panel y api y apunta al sitemap', () => {
    expect(robotsTxt(site)).toBe(
      'User-agent: *\nDisallow: /panel\nDisallow: /api\nSitemap: https://belrolls.com/sitemap-index.xml\n',
    );
  });
});

describe('bakeryJsonLd', () => {
  // Copia del catálogo con un sabor apagado y otro cuya descripción intenta cerrar el <script>.
  const [hidden, tricky, ...rest] = catalog.flavors;
  const testCatalog = {
    ...catalog,
    flavors: [
      { ...hidden, available: false },
      { ...tricky, description: 'Rico</script><script>alert(1)</script>' },
      ...rest,
    ],
  };
  const data = bakeryJsonLd({ catalog: testCatalog, settings: storeSettings, site }) as any;
  const items = data.hasMenu.hasMenuSection[0].hasMenuItem as any[];
  const available = testCatalog.flavors.filter((f) => f.available);

  it('describe la panadería con sus datos de contacto', () => {
    expect(data['@context']).toBe('https://schema.org');
    expect(data['@type']).toBe('Bakery');
    expect(data.name).toBe('Belrolls');
    expect(data.url).toBe('https://belrolls.com/');
    expect(data.telephone).toBe('+51933632662');
    expect(data.sameAs).toEqual([INSTAGRAM_URL]);
    expect(data.areaServed).toEqual({ '@type': 'City', name: 'Lima' });
    expect(data.image).toBe('https://belrolls.com/og.jpg');
  });

  it('no inventa dirección, horario ni logo', () => {
    expect(data).not.toHaveProperty('address');
    expect(data).not.toHaveProperty('openingHours');
    expect(data).not.toHaveProperty('logo');
  });

  it('la carta trae «Arma tu rol» y cada sabor disponible con su precio en soles', () => {
    expect(items[0].name).toBe('Arma tu rol');
    expect(items[0].offers).toEqual({ '@type': 'Offer', price: '16.00', priceCurrency: 'PEN' });
    expect(items.slice(1).map((i) => i.name)).toEqual(available.map((f) => f.name));
    for (const [i, flavor] of available.entries()) {
      expect(items[i + 1]['@type']).toBe('MenuItem');
      expect(items[i + 1].offers).toEqual({
        '@type': 'Offer',
        price: (flavor.price / 100).toFixed(2),
        priceCurrency: 'PEN',
      });
    }
  });

  it('un sabor no disponible no aparece en la carta', () => {
    expect(items.map((i) => i.name)).not.toContain(hidden.name);
  });

  it('el rango de precios va de la base al sabor disponible más caro', () => {
    const prices = [testCatalog.baseRollPrice, ...available.map((f) => f.price)];
    expect(data.priceRange).toBe(`${formatSolesShort(Math.min(...prices))}–${formatSolesShort(Math.max(...prices))}`);
  });

  it('serializado, ningún texto cierra el <script> y se lee igual', () => {
    const json = serializeJsonLd(data);
    expect(json).not.toContain('</script>');
    expect(JSON.parse(json)).toEqual(data);
  });
});
