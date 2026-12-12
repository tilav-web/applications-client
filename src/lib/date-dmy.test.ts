import { describe, expect, it } from 'vitest';

import { formatDateDMY, formatDateTimeDMY, formatDayMonthTime } from '@/lib/date';

describe('kun.oy.yil formatlari', () => {
  it('formats plain YYYY-MM-DD without timezone shift', () => {
    expect(formatDateDMY('2026-12-05')).toBe('05.12.2026');
  });

  it('formats Date and timestamps in local time', () => {
    const d = new Date(2026, 11, 5, 14, 7, 9);
    expect(formatDateDMY(d)).toBe('05.12.2026');
    expect(formatDateTimeDMY(d)).toBe('05.12.2026 14:07');
    expect(formatDateTimeDMY(d, { seconds: true })).toBe('05.12.2026 14:07:09');
    expect(formatDayMonthTime(d)).toBe('05.12 14:07');
    expect(formatDateDMY(d.getTime())).toBe('05.12.2026');
  });

  it('handles empty and invalid values', () => {
    expect(formatDateDMY(null)).toBe('—');
    expect(formatDateDMY('', '')).toBe('');
    expect(formatDateDMY('12/28')).toBe('12/28');
    expect(formatDateTimeDMY(undefined)).toBe('—');
  });
});
