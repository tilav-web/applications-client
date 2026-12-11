import { describe, expect, it } from 'vitest';

import {
  applyWeekDayClick,
  createDefaultWeekSelection,
  formatWeekSelectionLabel,
  getWeekDayDates,
  getWeekSelectionRange,
  getWeekStartISO,
  resolveCalendarPeriodParams,
  shiftWeekISO,
  type WeekSelection,
} from './date';

const WEEK = '2026-12-07'; // dushanba
const full: WeekSelection = { weekStart: WEEK, fromDay: 0, toDay: 6 };

describe('hafta filtri', () => {
  it('haftaning boshi — dushanba', () => {
    expect(getWeekStartISO(new Date(2026, 11, 11))).toBe(WEEK); // juma
    expect(getWeekStartISO(new Date(2026, 11, 13))).toBe(WEEK); // yakshanba
    expect(getWeekStartISO(new Date(2026, 11, 7))).toBe(WEEK);
  });

  it('kunlar va oraliq', () => {
    expect(getWeekDayDates(WEEK)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
    expect(getWeekSelectionRange({ weekStart: WEEK, fromDay: 0, toDay: 1 })).toEqual({
      startDate: '2026-12-07',
      endDate: '2026-12-08',
    });
    expect(shiftWeekISO(WEEK, -1)).toBe('2026-11-30');
  });

  it('standart holatda butun joriy hafta', () => {
    expect(createDefaultWeekSelection(new Date(2026, 11, 11))).toEqual(full);
  });

  it('kun bosish qoidalari', () => {
    const mon = applyWeekDayClick(full, 0);
    expect(mon).toMatchObject({ fromDay: 0, toDay: 0 });
    const monTue = applyWeekDayClick(mon, 1);
    expect(monTue).toMatchObject({ fromDay: 0, toDay: 1 });
    expect(applyWeekDayClick(monTue, 1)).toMatchObject({ fromDay: 0, toDay: 0 });
    expect(applyWeekDayClick(mon, 0)).toMatchObject({ fromDay: 0, toDay: 6 });
    const monFri = applyWeekDayClick(mon, 4);
    expect(monFri).toMatchObject({ fromDay: 0, toDay: 4 });
    expect(applyWeekDayClick(monFri, 2)).toMatchObject({ fromDay: 2, toDay: 2 });
  });

  it('yozuvlar', () => {
    expect(formatWeekSelectionLabel(full, WEEK)).toBe('Hafta');
    expect(formatWeekSelectionLabel({ weekStart: WEEK, fromDay: 0, toDay: 1 }, WEEK)).toBe('Du–Se');
    expect(formatWeekSelectionLabel({ weekStart: WEEK, fromDay: 4, toDay: 4 }, WEEK)).toBe('Ju');
    expect(formatWeekSelectionLabel(full, '2026-12-14')).toBe('07.12–13.12');
  });

  it('API ga sana oralig‘i sifatida ketadi', () => {
    expect(
      resolveCalendarPeriodParams({
        period: 'week',
        selectedYear: 2026,
        selectedMonth: 11,
        week: { weekStart: WEEK, fromDay: 0, toDay: 1 },
      }),
    ).toEqual({ period: 'custom', startDate: '2026-12-07', endDate: '2026-12-08' });
    expect(
      resolveCalendarPeriodParams({ period: 'week', selectedYear: 2026, selectedMonth: 11 }),
    ).toMatchObject({ period: 'week' });
  });
});
