import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/data/catalog';
import { storeSettings } from '../../src/data/store-settings';

// El proyecto no trae @types/node: el módulo de Node se usa con un tipo mínimo.
const { existsSync } = (await import('node:fs' as string)) as { existsSync: (path: URL) => boolean };

const products = [...catalog.fillings, ...catalog.covers, ...catalog.toppings, ...catalog.flavors];

describe('catalog', () => {
  // Un relleno y una cobertura pueden llamarse igual (Nutella): los ids son únicos dentro de cada lista.
  it('tiene ids únicos en cada lista del catálogo', () => {
    for (const list of [catalog.fillings, catalog.covers, catalog.toppings, catalog.flavors]) {
      const ids = list.map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('todo precio es entero mayor o igual a 0', () => {
    for (const p of [...products, { price: catalog.baseRollPrice }]) {
      expect(Number.isInteger(p.price)).toBe(true);
      expect(p.price).toBeGreaterThanOrEqual(0);
    }
  });

  it('el primer relleno es el incluido: precio 0 y disponible', () => {
    expect(catalog.fillings[0].price).toBe(0);
    expect(catalog.fillings[0].available).toBe(true);
  });

  it('las imágenes de rellenos y coberturas existen en public/', () => {
    const files = [
      ...catalog.fillings.flatMap((f) => [f.layer, f.piped, f.bag].filter((src): src is string => !!src)),
      ...catalog.covers.flatMap((c) => [c.layer, c.stream]),
    ];
    for (const f of files) expect(existsSync(new URL(`../../public${f}`, import.meta.url)), f).toBe(true);
  });

  // Sin el copito o sin la manga no hay animación de manga: van los dos o ninguno.
  it('cada relleno trae imagen final y manga juntas, salvo el incluido que no lleva ninguna', () => {
    const [included, ...rest] = catalog.fillings;
    expect(included.piped).toBeUndefined();
    expect(included.bag).toBeUndefined();
    for (const f of rest) expect(!!f.piped, f.id).toBe(!!f.bag);
  });

  it('los toppings van incluidos y se eligen hasta 3', () => {
    expect(catalog.maxToppings).toBe(3);
    for (const t of catalog.toppings) expect(t.price, t.id).toBe(0);
  });

  it('las piezas de los toppings existen en public/', () => {
    for (const t of catalog.toppings) {
      for (const p of t.pieces) expect(existsSync(new URL(`../../public${p.src}`, import.meta.url)), p.src).toBe(true);
    }
  });

  it('hay al menos una cobertura disponible', () => {
    expect(catalog.covers.some((c) => c.available)).toBe(true);
  });

  it('tiene como máximo 5 sabores destacados', () => {
    expect(catalog.flavors.filter((f) => f.featured).length).toBeLessThanOrEqual(5);
  });
});

describe('storeSettings', () => {
  it('el WhatsApp cumple el formato 51 + 9 dígitos', () => {
    expect(storeSettings.whatsapp).toMatch(/^51\d{9}$/);
  });
});
