import { describe, expect, it } from 'vitest';

import {
  formatDateBadge,
  formatLocalDateISO,
  getMonthDateRange,
  getYearDateRange,
  resolveCalendarPeriodParams,
  toLocalDateInputValue,
} from './date';
import { getErrorMessage } from './error';

describe('date utils', () => {
  it('formats local calendar date without shifting backward around midnight', () => {
    const localMidnight = new Date(2026, 10, 28, 0, 15, 0); // 2026-11-28 00:15 local
    expect(formatLocalDateISO(localMidnight)).toBe('2026-11-28');
  });

  it('preserves plain YYYY-MM-DD strings and safely returns empty string for invalid dates', () => {
    expect(toLocalDateInputValue(' 2026-05-09 ')).toBe('2026-05-09');
    expect(toLocalDateInputValue('not-a-valid-date')).toBe('');
    expect(toLocalDateInputValue(null)).toBe('');
    expect(toLocalDateInputValue(undefined)).toBe('');
  });

  it('computes exact calendar month and year boundaries including leap years', () => {
    expect(getMonthDateRange(2026, 11)).toEqual({
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
    expect(getMonthDateRange(2024, 1)).toEqual({
      startDate: '2024-02-01',
      endDate: '2024-02-29',
    });
    expect(getYearDateRange(2025)).toEqual({
      startDate: '2025-01-01',
      endDate: '2025-12-31',
    });
    expect(formatDateBadge('2026-12-31T23:59:59.999Z')).toBe('2026-12-31');
  });

  it('resolves calendar month and year period selections to custom date ranges', () => {
    expect(
      resolveCalendarPeriodParams({
        period: 'month',
        selectedYear: 2026,
        selectedMonth: 0,
      }),
    ).toEqual({
      period: 'custom',
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    });
    expect(
      resolveCalendarPeriodParams({
        period: 'year',
        selectedYear: 2025,
        selectedMonth: 11,
      }),
    ).toEqual({
      period: 'custom',
      startDate: '2025-01-01',
      endDate: '2025-12-31',
    });
    expect(
      resolveCalendarPeriodParams({
        period: 'today',
        selectedYear: 2026,
        selectedMonth: 11,
      }),
    ).toEqual({
      period: 'today',
      startDate: undefined,
      endDate: undefined,
    });
  });
});

describe('getErrorMessage', () => {
  it('extracts string and array NestJS validation messages', () => {
    expect(getErrorMessage({ response: { data: { message: 'Ruxsat yo‘q' } } })).toBe('Ruxsat yo‘q');
    expect(
      getErrorMessage({
        response: { data: { message: ['Karta raqami noto‘g‘ri', '', 'Summa manfiy'] } },
      }),
    ).toBe('Karta raqami noto‘g‘ri, Summa manfiy');
  });

  it('falls back to defaultMessage when response message or Error message is blank/empty', () => {
    expect(getErrorMessage({ response: { data: { message: [] } } }, 'Standart xato')).toBe(
      'Standart xato',
    );
    expect(getErrorMessage({ response: { data: { message: '   ' } } }, 'Standart xato')).toBe(
      'Standart xato',
    );
    expect(getErrorMessage(new Error('   '), 'Standart xato')).toBe('Standart xato');
    expect(getErrorMessage(new Error('Network Error'))).toBe('Network Error');
    expect(getErrorMessage(null, 'Fallback')).toBe('Fallback');
  });
});
