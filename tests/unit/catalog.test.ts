import { describe, expect, it } from 'vitest';
import { catalog } from '../../src/data/catalog';
import { storeSettings } from '../../src/data/store-settings';

const products = [...catalog.covers, ...catalog.toppings, ...catalog.flavors];

describe('catalog', () => {
  it('tiene ids únicos en todo el catálogo', () => {
    const ids = products.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('todo precio es entero mayor o igual a 0', () => {
    for (const p of [...products, { price: catalog.baseRollPrice }]) {
      expect(Number.isInteger(p.price)).toBe(true);
      expect(p.price).toBeGreaterThanOrEqual(0);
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
