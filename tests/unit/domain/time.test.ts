import { describe, expect, it } from 'vitest';
import { limaDay, limaDayStart, limaRange } from '../../../src/domain/time';

describe('tiempo de Lima', () => {
  it('limaDay corta el día a las 05:00 UTC', () => {
    expect(limaDay(new Date('2026-12-24T04:59:00Z'))).toBe('2026-12-23');
    expect(limaDay(new Date('2026-12-24T05:00:00Z'))).toBe('2026-12-24');
  });
  it('limaDayStart devuelve el inicio del día en UTC', () => {
    expect(limaDayStart('2026-12-23')).toEqual(new Date('2026-12-23T05:00:00Z'));
  });
  it('limaRange tiene fin exclusivo', () => {
    expect(limaRange('2026-12-01', '2026-12-31')).toEqual({
      start: new Date('2026-12-01T05:00:00Z'),
      end: new Date('2027-01-01T05:00:00Z'),
    });
  });
});
