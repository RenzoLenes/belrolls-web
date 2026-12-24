import { describe, expect, it } from 'vitest';
import { deliveryOptions, formatDeliveryDate, formatWeekdays } from '../../src/lib/delivery';
import { storeSettings } from '../../src/data/store-settings';

// Hora de Lima (UTC−5) a instante absoluto.
const lima = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(Date.UTC(y, m - 1, d, h + 5, min));

// Temporada fija de estas pruebas: no depende de las fechas reales de store-settings.ts.
const sample = {
  ...storeSettings,
  seasons: [{ ordersFrom: '2026-12-18', deliverFrom: '2026-12-21', deliverTo: '2026-12-31' }],
  closedDates: [],
};

describe('deliveryOptions', () => {
  it('11:00 del 20: 21, 23 y 25', () => {
    expect(deliveryOptions(lima(2026, 12, 20, 11), sample)).toEqual({
      dates: ['2026-12-21', '2026-12-23', '2026-12-25'],
      reopensOn: null,
    });
  });

  it('13:00 del 20: 23, 25 y 28', () => {
    expect(deliveryOptions(lima(2026, 12, 20, 13), sample).dates).toEqual([
      '2026-12-23',
      '2026-12-25',
      '2026-12-28',
    ]);
  });

  it('13:00 del 20 con el 25 cerrado: 23, 28 y 30', () => {
    const settings = { ...sample, closedDates: ['2026-12-25'] };
    expect(deliveryOptions(lima(2026, 12, 20, 13), settings).dates).toEqual([
      '2026-12-23',
      '2026-12-28',
      '2026-12-30',
    ]);
  });

  it('13:00 del 29: ninguno y sin reapertura', () => {
    expect(deliveryOptions(lima(2026, 12, 29, 13), sample)).toEqual({
      dates: [],
      reopensOn: null,
    });
  });

  it('23:30 del 17: ninguno y reabre el 18', () => {
    expect(deliveryOptions(lima(2026, 12, 17, 23, 30), sample)).toEqual({
      dates: [],
      reopensOn: '2026-12-18',
    });
  });

  it('00:10 del 18: 21, 23 y 25', () => {
    expect(deliveryOptions(lima(2026, 12, 18, 0, 10), sample).dates).toEqual([
      '2026-12-21',
      '2026-12-23',
      '2026-12-25',
    ]);
  });

  it('respeta count', () => {
    expect(deliveryOptions(lima(2026, 12, 20, 11), sample, 5).dates).toHaveLength(5);
  });

  it('junta temporadas activas sin duplicados y en orden', () => {
    const settings = {
      ...sample,
      seasons: [
        { ordersFrom: '2026-12-18', deliverFrom: '2026-12-28', deliverTo: '2027-01-04' },
        { ordersFrom: '2026-12-18', deliverFrom: '2026-12-21', deliverTo: '2026-12-30' },
        { ordersFrom: '2027-02-01', deliverFrom: '2027-02-08', deliverTo: '2027-02-12' },
      ],
    };
    expect(deliveryOptions(lima(2026, 12, 20, 11), settings, 6).dates).toEqual([
      '2026-12-21',
      '2026-12-23',
      '2026-12-25',
      '2026-12-28',
      '2026-12-30',
      '2027-01-01',
    ]);
  });
});

describe('formatDeliveryDate', () => {
  it('escribe día de semana, día y mes en español', () => {
    expect(formatDeliveryDate('2026-12-23')).toBe('miércoles 23 de diciembre');
    expect(formatDeliveryDate('2027-01-01')).toBe('viernes 1 de enero');
  });
});

describe('formatWeekdays', () => {
  it('lista los días de entrega en orden de semana, con «y» al final', () => {
    expect(formatWeekdays([5, 1, 3])).toBe('lunes, miércoles y viernes');
  });
  it('uno o dos días', () => {
    expect(formatWeekdays([6])).toBe('sábado');
    expect(formatWeekdays([2, 4])).toBe('martes y jueves');
  });
  it('el domingo va al final de la semana', () => {
    expect(formatWeekdays([0, 6])).toBe('sábado y domingo');
  });
});

describe('temporada real', () => {
  it('el 24 de diciembre la primera entrega es el lunes 28', () => {
    expect(deliveryOptions(lima(2026, 12, 24, 10), storeSettings).dates[0]).toBe('2026-12-28');
  });

  it('el 5 de enero de 2027 sigue habiendo fechas', () => {
    expect(deliveryOptions(lima(2027, 1, 5, 10), storeSettings).dates.length).toBeGreaterThan(0);
  });
});
