import { describe, expect, it } from 'vitest';
import { formatMoney } from '../../../src/domain/money';

describe('formatMoney', () => {
  it('formatea céntimos como soles', () => {
    expect(formatMoney(123450)).toBe('S/ 1,234.50');
    expect(formatMoney(1600)).toBe('S/ 16.00');
    expect(formatMoney(0)).toBe('S/ 0.00');
    expect(formatMoney(5)).toBe('S/ 0.05');
  });
});
