import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import FlavorMenu from '../../src/components/FlavorMenu.astro';
import FlavorShowcase from '../../src/components/FlavorShowcase.astro';
import { catalog, type Catalog, type Flavor } from '../../src/data/catalog';

// Lo que se decide al compilar y Playwright no puede ver (R5): el catálogo entra por props.

const withFlavors = (change: (flavors: Flavor[]) => Flavor[]): Catalog => ({
  ...catalog,
  flavors: change(catalog.flavors.map((f) => ({ ...f }))),
});

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

describe('sabor no disponible', () => {
  const data = withFlavors((flavors) =>
    flavors.map((f) => (f.id === 'tres-leches' ? { ...f, available: false } : f)),
  );

  it('no aparece en el destacado', async () => {
    const html = await container.renderToString(FlavorShowcase, { props: { catalog: data } });
    expect(html).not.toContain('Tres leches');
    expect(html).not.toContain('tres-leches');
    expect(html.match(/data-slide(?=[\s>])/g)).toHaveLength(4);
  });

  it('no aparece en el menú', async () => {
    const html = await container.renderToString(FlavorMenu, { props: { catalog: data } });
    expect(html).not.toContain('Tres leches');
    expect(html).not.toContain('tres-leches');
    expect(html.match(/data-menu-item(?=[\s>])/g)).toHaveLength(catalog.flavors.length - 1);
  });
});

describe('destacado', () => {
  it('muestra hasta 5 sabores destacados', async () => {
    const extra = Array.from({ length: 3 }, (_, i) => ({ ...catalog.flavors[0], featured: true, id: `extra-${i}`, name: `Extra ${i}` }));
    const data = withFlavors((flavors) => [...flavors, ...extra]);
    const html = await container.renderToString(FlavorShowcase, { props: { catalog: data } });
    expect(html.match(/data-slide(?=[\s>])/g)).toHaveLength(5);
  });

  it('con un solo destacado no hay flechas ni miniaturas', async () => {
    const data = withFlavors((flavors) => flavors.map((f) => ({ ...f, featured: f.id === 'pistacho' })));
    const html = await container.renderToString(FlavorShowcase, { props: { catalog: data } });
    expect(html.match(/data-slide(?=[\s>])/g)).toHaveLength(1);
    expect(html).toContain('Pistacho');
    expect(html).not.toContain('Sabor anterior');
    expect(html).not.toContain('Sabor siguiente');
    expect(html).not.toContain('data-thumb');
    expect(html).toMatch(/>\s*Agregar/);
  });

  it('el menú también muestra los sabores que no son destacados', async () => {
    const data = withFlavors((flavors) => flavors.map((f) => ({ ...f, featured: f.id === 'pistacho' })));
    const html = await container.renderToString(FlavorMenu, { props: { catalog: data } });
    expect(html.match(/data-menu-item(?=[\s>])/g)).toHaveLength(catalog.flavors.length);
  });
});
