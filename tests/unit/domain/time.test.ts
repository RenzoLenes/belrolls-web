import { describe, expect, it } from 'vitest';
import { addDays, limaDay, limaDayStart, limaMonth, limaRange, limaWeek } from '../../../src/domain/time';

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

describe('rangos de reportes en Lima', () => {
  it('addDays cruza meses y años', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('«Esta semana» va de lunes a domingo', () => {
    // Miércoles 23 de diciembre de 2026, 14:05 en Lima.
    expect(limaWeek(new Date('2026-12-23T19:05:00Z'))).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    // Lunes 00:10 en Lima: empieza la semana nueva.
    expect(limaWeek(new Date('2026-12-28T05:10:00Z'))).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });
  it('domingo 23:30 en Lima (ya lunes en UTC) sigue en la semana que termina ese domingo', () => {
    const sundayNight = new Date('2026-12-28T04:30:00Z');
    expect(sundayNight.getUTCDay()).toBe(1); // lunes en UTC
    expect(limaWeek(sundayNight)).toEqual({ from: '2026-12-21', to: '2026-12-27' });
  });
  it('«Este mes» va del 1 al último día, contado en Lima', () => {
    expect(limaMonth(new Date('2026-12-23T19:05:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(limaMonth(new Date('2028-02-10T12:00:00Z'))).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    // 31 de diciembre 23:30 en Lima ya es 1 de enero en UTC.
    expect(limaMonth(new Date('2027-01-01T04:30:00Z'))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });
});
