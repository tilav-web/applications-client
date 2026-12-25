import { describe, expect, it } from 'vitest';

import type { StaffOverviewRow, StaffTimelineItem } from '@/lib/api';

import {
  filterStaff,
  formatMinutes,
  periodFromSearch,
  periodSearch,
  recordPath,
  sortStaff,
  stateOf,
  trackingNotes,
  workText,
} from './staff-activity';

const row = (name: string, v: Partial<StaffOverviewRow> = {}): StaffOverviewRow => ({
  id: name,
  name,
  role: 'STAFF',
  role_label: 'Hodim',
  last_active_at: '2026-12-20T05:00:00Z',
  active: true,
  active_minutes: 0,
  created: 0,
  changed: 0,
  status_changed: 0,
  viewed: 0,
  exported: 0,
  imported: 0,
  responsible: null,
  ...v,
});
const item = (v: Partial<StaffTimelineItem>): StaffTimelineItem => ({
  id: '1',
  kind: 'changed',
  at: '',
  from: null,
  count: 1,
  entity_type: 'application',
  entity_id: 'a1',
  entity: 'Murojaat',
  record: 'M-1',
  deleted: false,
  detail: null,
  ...v,
});

describe('davr va URL', () => {
  it('oraliq URL ga yozilib qaytadi, noto‘g‘risi bugunga tushadi', () => {
    const p = { period: 'custom' as const, startDate: '2026-12-01', endDate: '2026-12-05' };
    expect(periodFromSearch(new URLSearchParams(periodSearch(p)))).toEqual(p);
    expect(periodFromSearch(new URLSearchParams('period=xato'))).toEqual({ period: 'today' });
  });
});

describe('jadval', () => {
  const rows = [
    row('Vali', { created: 5 }),
    row('Ali', { created: 5, changed: null }),
    row('Bek', { active: false, changed: 3 }),
    row('Doni', { active: false, last_active_at: null }),
  ];
  const names = (r: StaffOverviewRow[]) => r.map((x) => x.name);

  it('saralash: teng bo‘lsa ism, ma’lumoti yo‘g‘i doim oxirida', () => {
    expect(names(sortStaff(rows, 'name', false))).toEqual(['Ali', 'Bek', 'Doni', 'Vali']);
    expect(names(sortStaff(rows, 'created', true))).toEqual(['Ali', 'Vali', 'Bek', 'Doni']);
    expect(names(sortStaff(rows, 'changed', true))).toEqual(['Bek', 'Doni', 'Vali', 'Ali']);
    expect(names(sortStaff(rows, 'changed', false))).toEqual(['Doni', 'Vali', 'Bek', 'Ali']);
  });

  it('mas’uliyat: belgilanmagani oxirida', () => {
    const own = [
      row('A'),
      row('B', { responsible: { total: 9, worked: 1 } }),
      row('C', { responsible: { total: 3, worked: 2 } }),
    ];
    expect(names(sortStaff(own, 'responsible', true))).toEqual(['C', 'B', 'A']);
  });

  it('holat va ism filtri', () => {
    expect(rows.map(stateOf)).toEqual(['active', 'active', 'idle', 'never']);
    expect(names(filterStaff(rows, { search: 'ali', role: '', state: 'active' }))).toEqual([
      'Vali',
      'Ali',
    ]);
    expect(filterStaff(rows, { search: '', role: 'BOSS', state: 'all' })).toHaveLength(0);
  });
});

it('daqiqa, izoh', () => {
  expect([5, 60, 135].map(formatMinutes)).toEqual(['5 daq', '1 soat', '2 soat 15 daq']);
  expect(
    trackingNotes({
      period: { start_day: '2026-12-20', end_day: '2026-12-25' },
      tracked_since: { changed: '2026-12-12', audit: '2026-11-24', active: '2026-12-25' },
    }),
  ).toEqual(['Faol vaqt 25.12.2026 dan yig‘ila boshlagan']);
});

it('lenta matni va havolasi', () => {
  expect(workText(item({}))).toBe('murojaatini tahrirladi');
  expect(workText(item({ entity_type: 'neighborhood', entity: 'Mahalla', kind: 'other' }))).toBe(
    '(mahalla) yozuvini qo‘shdi',
  );
  expect(recordPath(item({}))).toBe('/applications/a1');
  expect(recordPath(item({ deleted: true }))).toBeNull();
  expect(recordPath(item({ entity_type: 'phone' }))).toBe('/dossier/phone/a1');
});
