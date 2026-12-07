import { describe, expect, it } from 'vitest';

import {
  matchBestReferenceItem,
  parseSpokenUzbekAmount,
  parseSpokenUzbekDate,
} from '@/lib/agent/form-entity-resolver';

describe('form-entity-resolver', () => {
  it('parses spoken Uzbek amounts and currencies', () => {
    expect(parseSpokenUzbekAmount("5 million so'm")).toEqual({
      amount: '5000000',
      currency: 'UZS',
    });
    expect(parseSpokenUzbekAmount('bir yarim million')).toEqual({
      amount: '1500000',
      currency: 'UZS',
    });
    expect(parseSpokenUzbekAmount('350 ming')).toEqual({
      amount: '350000',
      currency: 'UZS',
    });
    expect(parseSpokenUzbekAmount('200 dollar')).toEqual({
      amount: '200',
      currency: 'USD',
    });
  });

  it('parses spoken Uzbek dates into YYYY-MM-DD', () => {
    const refDate = new Date(2026, 4, 15); // 2026-05-15
    expect(parseSpokenUzbekDate('bugun', refDate)).toBe('2026-05-15');
    expect(parseSpokenUzbekDate('kecha', refDate)).toBe('2026-05-14');
    expect(parseSpokenUzbekDate('1995-yil 12-mart', refDate)).toBe('1995-03-12');
    expect(parseSpokenUzbekDate('03.11.1990', refDate)).toBe('1990-11-03');
  });

  it('fuzzy matches districts, crimes, banks, and providers in Latin and Cyrillic', () => {
    const districts = [
      { id: 'd1', name: 'Qarshi shahri' },
      { id: 'd2', name: 'Shahrisabz tumani' },
    ];
    expect(matchBestReferenceItem('Qarshi', districts)?.id).toBe('d1');
    expect(matchBestReferenceItem('Шаҳрисабз', districts)?.id).toBe('d2');

    const crimes = [
      { id: 'c1', article: '168-modda (Firibgarlik)' },
      { id: 'c2', article: '169-modda (O‘g‘rilik)' },
    ];
    expect(matchBestReferenceItem('168-modda', crimes)?.id).toBe('c1');
    expect(matchBestReferenceItem('169', crimes)?.id).toBe('c2');
  });
});
