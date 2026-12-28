import { describe, expect, it } from 'vitest';

import { getNightShiftDates, isFutureDate } from './application-date';

describe('getNightShiftDates', () => {
  it('offers today and yesterday at 08:59 and nothing at 09:00', () => {
    expect(getNightShiftDates(new Date(2026, 11, 28, 8, 59))).toEqual({
      today: '2026-12-28',
      yesterday: '2026-12-27',
    });
    expect(getNightShiftDates(new Date(2026, 11, 28, 9, 0))).toBeNull();
  });

  it('crosses month and year boundaries', () => {
    expect(getNightShiftDates(new Date(2026, 2, 1, 0, 5))?.yesterday).toBe('2026-02-28');
    expect(getNightShiftDates(new Date(2027, 0, 1, 1, 0))?.yesterday).toBe('2026-12-31');
  });
});

describe('isFutureDate', () => {
  const now = new Date(2026, 11, 28, 23, 0);

  it('flags only dates after today', () => {
    expect(isFutureDate('2026-12-29', now)).toBe(true);
    expect(isFutureDate('2026-12-28', now)).toBe(false);
    expect(isFutureDate('', now)).toBe(false);
  });
});
