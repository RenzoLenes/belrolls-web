import { describe, expect, it } from 'vitest';
import { isValidDni, normalizePhone } from '../../../src/domain/phone';

describe('normalizePhone', () => {
  it.each(['933 632 662', '+51 933632662', '51933632662', '933-632-662', '(933) 632662'])(
    'normaliza %s',
    (s) => expect(normalizePhone(s)).toBe('+51933632662'),
  );
  it.each(['93363266', '9336326621', 'abc', '', '+52 933632662'])('rechaza %s', (s) =>
    expect(normalizePhone(s)).toBeNull(),
  );
});

describe('isValidDni', () => {
  it('exige 8 dígitos exactos', () => {
    expect(isValidDni('45123789')).toBe(true);
    expect(isValidDni('4512378')).toBe(false);
    expect(isValidDni('4512378a')).toBe(false);
    expect(isValidDni('451237890')).toBe(false);
  });
});
