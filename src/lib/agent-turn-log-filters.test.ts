import { describe, expect, it } from 'vitest';

import {
  formatLogTime,
  parseAgentLogFilters,
  serializeAgentLogFilters,
  toAgentLogQuery,
} from './agent-turn-log-filters';

const TODAY = '2026-12-16';

describe('agent turn log filters', () => {
  it('defaults to today and round-trips to an empty URL', () => {
    const f = parseAgentLogFilters(new URLSearchParams(), TODAY);
    expect(f).toMatchObject({ page: 1, dateFrom: TODAY, dateTo: TODAY, ok: '', q: '', toolId: '' });
    expect(serializeAgentLogFilters(f, TODAY).toString()).toBe('');
  });

  it('round-trips explicit filters', () => {
    const url = new URLSearchParams(
      'page=3&date_from=2026-12-01&date_to=&q=karta&ok=false&tool_id=x',
    );
    const f = parseAgentLogFilters(url, TODAY);
    expect(f.dateTo).toBe('');
    const again = parseAgentLogFilters(serializeAgentLogFilters(f, TODAY), TODAY);
    expect(again).toEqual(f);
  });

  it('sanitizes bad page/ok and omits empty query fields', () => {
    const f = parseAgentLogFilters(new URLSearchParams('page=-2&ok=maybe'), TODAY);
    expect(f.page).toBe(1);
    expect(f.ok).toBe('');
    expect(toAgentLogQuery({ ...f, dateFrom: '', dateTo: '' })).toEqual({ page: 1, limit: 50 });
  });

  it('formats Tashkent time', () => {
    expect(formatLogTime('2026-12-16T05:30:00Z', TODAY)).toBe('10:30');
    expect(formatLogTime('2026-12-15T05:30:00Z', TODAY)).toBe('15.12 10:30');
  });
});
