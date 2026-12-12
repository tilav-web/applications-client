import { describe, expect, it } from 'vitest';

import { changedDateFieldPayload, tashkentDateToIso, toTashkentDateInput } from './date';

describe('toTashkentDateInput', () => {
  it('uses the Tashkent calendar day, not the UTC day', () => {
    // 00:00 Tashkent on the 1st is still the previous day in UTC
    expect(toTashkentDateInput('2026-11-30T19:00:00.000Z')).toBe('2026-12-01');
    expect(toTashkentDateInput('2026-11-30T18:59:59.999Z')).toBe('2026-11-30');
    expect(toTashkentDateInput('2026-12-01T00:00:00Z')).toBe('2026-12-01');
    expect(toTashkentDateInput('2026-12-01T00:00:00+05:00')).toBe('2026-12-01');
    expect(toTashkentDateInput(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
  });

  it('handles plain dates, empty and invalid input', () => {
    expect(toTashkentDateInput(' 2026-05-09 ')).toBe('2026-05-09');
    expect(toTashkentDateInput(null)).toBe('');
    expect(toTashkentDateInput(undefined)).toBe('');
    expect(toTashkentDateInput('not-a-date')).toBe('');
  });
});

describe('changedDateFieldPayload', () => {
  it('omits unchanged values so imported time parts are not truncated', () => {
    expect(changedDateFieldPayload('2026-12-01', '2026-12-01')).toBeUndefined();
    expect(changedDateFieldPayload('', '')).toBeUndefined();
  });

  it('sends Tashkent midnight for changed values and null for cleared ones', () => {
    expect(changedDateFieldPayload('2026-12-02', '2026-12-01')).toBe('2026-12-02T00:00:00+05:00');
    expect(changedDateFieldPayload('2026-12-02', '')).toBe(tashkentDateToIso('2026-12-02'));
    expect(changedDateFieldPayload('', '2026-12-01')).toBeNull();
  });

  it('round trips: changed value maps to the same Tashkent day', () => {
    const iso = changedDateFieldPayload('2026-12-01', '') as string;
    expect(toTashkentDateInput(iso)).toBe('2026-12-01');
  });
});
