import { describe, expect, it } from 'vitest';
import { formatMoney, parseSolesInput } from '../../../src/domain/money';

describe('formatMoney', () => {
  it('formatea céntimos como soles', () => {
    expect(formatMoney(123450)).toBe('S/ 1,234.50');
    expect(formatMoney(1600)).toBe('S/ 16.00');
    expect(formatMoney(0)).toBe('S/ 0.00');
    expect(formatMoney(5)).toBe('S/ 0.05');
  });
});

describe('parseSolesInput', () => {
  it('convierte soles escritos a céntimos enteros, con punto o coma', () => {
    expect(parseSolesInput('21.5')).toEqual({ ok: true, cents: 2150 });
    expect(parseSolesInput('21,50')).toEqual({ ok: true, cents: 2150 });
    expect(parseSolesInput('21')).toEqual({ ok: true, cents: 2100 });
    expect(parseSolesInput(' 0.05 ')).toEqual({ ok: true, cents: 5 });
    expect(parseSolesInput('S/ 16.50')).toEqual({ ok: true, cents: 1650 });
    expect(parseSolesInput('0')).toEqual({ ok: true, cents: 0 });
  });
  it('no pierde céntimos por coma flotante', () => {
    // En coma flotante 4.35 * 100 = 434.99999999999994 y 0.29 * 100 = 28.999999999999996.
    expect(parseSolesInput('21.49')).toEqual({ ok: true, cents: 2149 });
    expect(parseSolesInput('0.29')).toEqual({ ok: true, cents: 29 });
    expect(parseSolesInput('4.35')).toEqual({ ok: true, cents: 435 });
    expect(parseSolesInput('123456.78')).toEqual({ ok: true, cents: 12345678 });
  });
  it('rechaza texto, negativos y más de 2 decimales con un error en español', () => {
    expect(parseSolesInput('')).toEqual({ ok: false, error: 'Escribe el precio' });
    expect(parseSolesInput('abc')).toEqual({ ok: false, error: 'Escribe un monto válido, por ejemplo 21.50' });
    expect(parseSolesInput('1.2.3')).toEqual({ ok: false, error: 'Escribe un monto válido, por ejemplo 21.50' });
    expect(parseSolesInput('-5')).toEqual({ ok: false, error: 'El precio no puede ser negativo' });
    expect(parseSolesInput('21.555')).toEqual({ ok: false, error: 'Usa como máximo 2 decimales' });
    expect(parseSolesInput('21,555')).toEqual({ ok: false, error: 'Usa como máximo 2 decimales' });
  });
});
