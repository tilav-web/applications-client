import { describe, expect, it } from 'vitest';

import { formatLetterDate, joinParts, money, shortName, sumByCurrency } from './print-format';

describe('print-format', () => {
  it('formats the letter date in Uzbek genitive form', () => {
    expect(formatLetterDate('2026-12-04T09:30:00')).toBe('«04» dekabr 2026 yil');
    expect(formatLetterDate(null)).toBe('«___» ____________ 20___ yil');
  });

  it('builds the signature short name', () => {
    expect(shortName('Ergashev Sanjar Togaymurodovich')).toBe('S.Ergashev');
    expect(shortName('Ergashev')).toBe('Ergashev');
    expect(shortName('  ')).toBe('');
  });

  it('formats money and sums per currency', () => {
    expect(money(1250000, 'UZS')).toBe('1 250 000 UZS');
    expect(money(70000.5, null)).toBe('70 000.50 UZS');
    expect(
      sumByCurrency([
        { amount: 1000000, currency: 'UZS' },
        { amount: '250000', currency: 'uzs' },
        { amount: 100, currency: 'USD' },
        { amount: null, currency: 'UZS' },
      ]),
    ).toBe('1 250 000 UZS + 100 USD');
  });

  it('joins only non-empty parts', () => {
    expect(joinParts('Yakkabog‘ t.', null, ' ', 'Navoiy ko‘chasi')).toBe(
      'Yakkabog‘ t., Navoiy ko‘chasi',
    );
  });
});
