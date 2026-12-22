import { describe, expect, it } from 'vitest';

import type { DistrictReportResponse } from '@/lib/api/applications';

import { buildScenes, periodWords, SCENE_KEYS, type SceneInput } from './presentation-scenes';

// Sintetik ma'lumot (haqiqiy fayllardan emas)
function report(
  rows: Array<{
    name: string;
    total: number;
    rate: number;
    overdue: number;
    m1: number;
    m2: number;
  }>,
): DistrictReportResponse {
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  const total = sum((r) => r.total);
  const resolved = sum((r) => Math.round((r.rate / 100) * r.total));
  const mk = (r: (typeof rows)[number]) => ({ c1: { m1: r.m1, m2: r.m2 } });
  return {
    period: 'custom',
    startDate: '',
    endDate: '',
    crimeCatalog: [
      {
        id: 'c1',
        name: 'Firibgarlik',
        unspecifiedMethodCount: 0,
        methods: [
          { id: 'm1', name: 'Soxta bank xodimi' },
          { id: 'm2', name: 'Zararli APK fayl' },
        ],
      },
    ] as unknown as DistrictReportResponse['crimeCatalog'],
    summary: {
      totalCount: total,
      resolvedCount: resolved,
      resolutionRate: total ? (resolved / total) * 100 : 0,
      slaOverdueCount: sum((r) => r.overdue),
      methodCounts: { c1: { m1: sum((r) => r.m1), m2: sum((r) => r.m2) } },
    } as unknown as DistrictReportResponse['summary'],
    rows: rows.map((r) => ({
      districtId: r.name,
      districtName: r.name,
      totalCount: r.total,
      resolutionRate: r.rate,
      slaOverdueCount: r.overdue,
      methodCounts: mk(r),
    })) as unknown as DistrictReportResponse['rows'],
  };
}

function input(): SceneInput {
  return {
    preset: 'day',
    primary: { startDate: '2026-12-22', endDate: '2026-12-22' },
    compare: { startDate: '2026-12-21', endDate: '2026-12-21' },
    a: {
      applications: {
        byDistrict: [
          { id: 'd1', name: 'Nishon t.', count: 4, totalLoss: 3_000_000 },
          { id: 'd2', name: 'Qarshi sh.', count: 2, totalLoss: 9_500_000 },
        ],
        unassignedCount: 0,
      },
      criminal_cases: { byDistrict: [{ name: 'Nishon t.', count: 1, totalLoss: 0 }] },
      detected_crimes: { byDistrict: [{ name: 'Qarshi sh.', count: 3, totalLoss: 0 }] },
    },
    b: {
      applications: {
        byDistrict: [
          { id: 'd1', name: 'Nishon t.', count: 1, totalLoss: 1_000_000 },
          { id: 'd2', name: 'Qarshi sh.', count: 3, totalLoss: 2_000_000 },
        ],
        unassignedCount: 0,
      },
      criminal_cases: { byDistrict: [] },
      detected_crimes: { byDistrict: [] },
    },
    reportA: report([
      { name: 'Nishon t.', total: 4, rate: 50, overdue: 2, m1: 3, m2: 1 },
      { name: 'Qarshi sh.', total: 2, rate: 100, overdue: 0, m1: 0, m2: 2 },
    ]),
    reportB: report([
      { name: 'Nishon t.', total: 1, rate: 0, overdue: 1, m1: 1, m2: 0 },
      { name: 'Qarshi sh.', total: 3, rate: 0, overdue: 0, m1: 1, m2: 1 },
    ]),
  };
}

describe('buildScenes', () => {
  const scenes = buildScenes(input());
  const by = (k: string) => scenes.find((s) => s.key === k)!;

  it('returns every scene in the fixed order', () => {
    expect(scenes.map((s) => s.key)).toEqual([...SCENE_KEYS]);
  });

  it('counts applications and compares with yesterday', () => {
    const s = by('apps');
    expect(s.title).toBe('Bugun tushgan arizalar');
    expect(s.value).toEqual({ n: 6, format: 'count' });
    expect(s.note).toBe('Kechagidan 2 ta ko‘p (+50%).');
    expect(s.tone).toBe('bad');
    expect(s.list.map((i) => [i.label, i.value])).toEqual([
      ['Soxta bank xodimi', '3'],
      ['Zararli APK fayl', '3'],
    ]);
    expect(s.map.get('nishon')).toMatchObject({ name: 'Nishon t.', value: 4, label: '4' });
  });

  it('names the district that grew most and links to its applications', () => {
    const s = by('districts');
    expect(s.big).toBe('Nishon t.');
    expect(s.note).toBe('1 tadan 4 taga chiqdi. Eng yaxshi natija: Qarshi sh., 1 ta kam.');
    expect(s.highlight).toBe('Nishon t.');
    expect(s.list[0]).toMatchObject({ label: 'Nishon t.', value: '+3', rank: 1, hot: true });
    expect(s.link).toBe('/applications?date_from=2026-12-22&date_to=2026-12-22&district_id=d1');
  });

  it('shows loss in short money form', () => {
    const s = by('loss');
    expect(s.value).toEqual({ n: 12_500_000, format: 'money' });
    expect(s.note).toBe('Kechagidan 9,5 mln so‘m ko‘p (4,2 marta).');
    expect(s.list[0]).toMatchObject({ label: 'Qarshi sh.', value: '9,5 mln' });
  });

  it('lists overdue districts and the most used method by district', () => {
    expect(by('overdue').value).toEqual({ n: 2, format: 'count' });
    expect(by('overdue').list).toHaveLength(1);
    const m = by('methods');
    expect(m.big).toBe('Soxta bank xodimi');
    expect(m.note).toBe('Bugun: 3 ta, oldingi davrda 2 ta edi.');
    expect(m.map.get('nishon')?.value).toBe(3);
    expect(m.map.get('qarshi sh.')?.value).toBe(0);
  });

  it('reports cases, detected crimes and resolution rate', () => {
    const c = by('cases');
    expect(c.value).toEqual({ n: 1, format: 'count' });
    expect(c.note).toContain('Aniqlangan jinoyatlar: 3 ta.');
    const r = by('result');
    expect(r.value?.n).toBeCloseTo(66.67, 1);
    expect(r.note).toBe('6 ta arizadan 4 tasi hal qilingan. Oldingi davrdan 67 foiz punkt yuqori.');
    expect(r.tone).toBe('good');
    expect(r.list[0]).toMatchObject({ label: 'Qarshi sh.', value: '100%' });
  });
});

describe('periodWords', () => {
  it('names the period in Uzbek', () => {
    const r = { startDate: '2026-12-01', endDate: '2026-12-22' };
    expect(periodWords('day', r)).toBe('Bugun');
    expect(periodWords('week', r)).toBe('Shu hafta');
    expect(periodWords('month', r)).toBe('Dekabr oyida');
    expect(periodWords('year', r)).toBe('2026-yilda');
  });
});
