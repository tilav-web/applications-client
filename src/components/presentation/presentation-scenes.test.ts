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
      repeatCount: sum((r) => r.overdue),
      methodCounts: { c1: { m1: sum((r) => r.m1), m2: sum((r) => r.m2) } },
    } as unknown as DistrictReportResponse['summary'],
    rows: rows.map((r) => ({
      districtId: r.name,
      districtName: r.name,
      totalCount: r.total,
      resolutionRate: r.rate,
      slaOverdueCount: r.overdue,
      repeatCount: r.overdue,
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

  it('lists every district with its change and links to the busiest one', () => {
    const s = by('districts');
    expect(s.title).toBe('Tumanlar bo‘yicha arizalar');
    expect(s.big).toBe('Nishon t.');
    expect(s.note).toBe(
      'Eng ko‘p ariza: 4 ta. Eng ko‘p o‘sgan: Nishon t. (+3). Eng yaxshi natija: Qarshi sh., 1 ta kam.',
    );
    expect(s.scroll).toBe(true);
    expect(s.highlight).toBe('Nishon t.');
    expect(s.list.map((i) => [i.label, i.value, i.delta?.text, i.delta?.tone])).toEqual([
      ['Nishon t.', '4', '+3', 'bad'],
      ['Qarshi sh.', '2', '−1', 'good'],
    ]);
    expect(s.link).toBe('/applications?date_from=2026-12-22&date_to=2026-12-22&district_id=d1');
  });

  it('shows loss in short money form', () => {
    const s = by('loss');
    expect(s.value).toEqual({ n: 12_500_000, format: 'money' });
    expect(s.note).toBe('Kechagidan 9,5 mln so‘m ko‘p (4,2 marta).');
    expect(s.list[0]).toMatchObject({ label: 'Qarshi sh.', value: '9,5 mln' });
  });

  it('counts repeat applications and ranks districts by them', () => {
    const r = by('repeat');
    expect(r.tab).toBe('Takroriy');
    expect(r.value).toEqual({ n: 2, format: 'count' });
    expect(r.note).toBe('6 ta arizadan 33%. Kechagidan 1 ta ko‘p (+100%).');
    expect(r.tone).toBe('bad');
    expect(r.list).toEqual([
      expect.objectContaining({ label: 'Nishon t.', value: '2', rank: 1, hot: true }),
    ]);
    expect(r.link).toContain('repeat_type=REPEAT');
  });

  it('names the most used method by district', () => {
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
    expect(r.list[0]).toMatchObject({ label: 'Qarshi sh.', value: '100%', color: '#10b981' });
    expect(r.list[1]).toMatchObject({ label: 'Nishon t.', value: '50%', color: '#eab308' });
    expect(r.scale).toBe('rate');
  });
});

describe('buildScenes with a district picked on the map', () => {
  const scenes = buildScenes({ ...input(), district: 'Qarshi sh.' });
  const by = (k: string) => scenes.find((s) => s.key === k)!;

  it('counts only that district and highlights it in every scene', () => {
    const s = by('apps');
    expect(s.value).toEqual({ n: 2, format: 'count' });
    expect(s.note).toBe('Kechagidan 1 ta kam (−33%).');
    expect(s.tone).toBe('good');
    expect(s.list.map((i) => [i.label, i.value])).toEqual([['Zararli APK fayl', '2']]);
    expect(s.link).toBe('/applications?date_from=2026-12-22&date_to=2026-12-22&district_id=d2');
    expect(scenes.every((x) => x.highlight === 'Qarshi sh.')).toBe(true);
  });

  it('lists the mahallas of the picked district instead of districts', () => {
    const mah = (id: string, name: string, district_id: string, count: number) => ({
      id,
      name,
      district_id,
      district_name: district_id === 'd2' ? 'Qarshi sh.' : 'Nishon t.',
      count,
    });
    const s = buildScenes({
      ...input(),
      district: 'Qarshi sh.',
      mahallasA: [mah('m1', 'Bog‘ishamol', 'd2', 2), mah('m3', 'Tinchlik', 'd1', 4)],
      mahallasB: [mah('m1', 'Bog‘ishamol', 'd2', 1), mah('m2', 'Navro‘z', 'd2', 2)],
    }).find((x) => x.key === 'districts')!;
    expect(s.tab).toBe('Mahallalar');
    expect(s.listTitle).toBe('Qarshi sh. mahallalari');
    expect(s.big).toBe('Bog‘ishamol');
    expect(s.note).toBe(
      '1 ta mahallada ariza bor. Tuman viloyatda 2-o‘rinda (2 ta hududdan). Eng ko‘p o‘sgan: Bog‘ishamol (+1). Eng yaxshi natija: Navro‘z, 2 ta kam.',
    );
    expect(s.list.map((i) => [i.label, i.value, i.delta?.text])).toEqual([
      ['Bog‘ishamol', '2', '+1'],
      ['Navro‘z', '0', '−2'],
    ]);
  });

  it('uses the district row for loss, repeat, cases and result', () => {
    expect(by('loss').value).toEqual({ n: 9_500_000, format: 'money' });
    expect(by('loss').list[0]).toMatchObject({ label: 'Qarshi sh.', hot: true });
    expect(by('repeat').value).toEqual({ n: 0, format: 'count' });
    expect(by('cases').value).toEqual({ n: 0, format: 'count' });
    expect(by('cases').note).toContain('Aniqlangan jinoyatlar: 3 ta.');
    expect(by('result').value?.n).toBe(100);
    expect(by('result').note).toBe(
      '2 ta arizadan 2 tasi hal qilingan. Oldingi davrdan 100 foiz punkt yuqori.',
    );
  });

  it('marks the picked district with its own rank in other lists', () => {
    const s = buildScenes({ ...input(), district: 'Nishon t.' }).find((x) => x.key === 'loss')!;
    expect(s.list.map((i) => [i.label, i.rank, i.hot])).toEqual([
      ['Qarshi sh.', 1, false],
      ['Nishon t.', 2, true],
    ]);
  });
});

describe('occupation scene', () => {
  const occ = (name: string, district_id: string | null, count: number) => ({
    name,
    district_id,
    count,
  });
  const extra = {
    occupationsA: [
      occ('Ko‘rsatilmagan', 'd1', 5),
      { ...occ('Talaba', 'd1', 2), icon: 'GraduationCap' },
      occ('Talaba', 'd2', 1),
      occ('Nafaqaxo‘r', 'd2', 2),
    ],
    occupationsB: [occ('Talaba', 'd1', 1)],
  };

  it('puts the biggest categories into tiles with icons, keeps “not set” in the list', () => {
    const s = buildScenes({ ...input(), ...extra }).find((x) => x.key === 'occupations')!;
    expect(s.big).toBe('Talaba');
    expect(s.note).toBe('10 ta arizadan 3 tasi (30%). Kasbi ko‘rsatilmagan: 5 ta.');
    expect(s.tiles?.map((t) => [t.label, t.value, t.share, t.icon, t.rank, t.delta?.text])).toEqual(
      [
        ['Talaba', '3', 30, 'GraduationCap', 1, '+2'],
        ['Nafaqaxo‘r', '2', 20, null, 2, '+2'],
      ],
    );
    expect(s.listTitle).toBe('Boshqa toifalar');
    expect(s.list.map((i) => [i.label, i.value, i.rank])).toEqual([
      ['Ko‘rsatilmagan', '5', undefined],
    ]);
    expect([...s.map.values()].map((v) => [v.name, v.value])).toEqual([
      ['Nishon t.', 2],
      ['Qarshi sh.', 1],
    ]);
  });

  it('shows only the top eight as tiles, the rest stay in the list with their rank', () => {
    const many = Array.from({ length: 10 }, (_, i) => occ(`T${i + 1}`, 'd1', 20 - i));
    const s = buildScenes({ ...input(), occupationsA: many }).find((x) => x.key === 'occupations')!;
    expect(s.tiles).toHaveLength(8);
    expect(s.list.map((i) => [i.label, i.rank])).toEqual([
      ['T9', 9],
      ['T10', 10],
    ]);
  });

  it('counts only the picked district', () => {
    const s = buildScenes({ ...input(), ...extra, district: 'Qarshi sh.' }).find(
      (x) => x.key === 'occupations',
    )!;
    expect(s.big).toBe('Nafaqaxo‘r');
    expect(s.tiles?.map((t) => [t.label, t.value])).toEqual([
      ['Nafaqaxo‘r', '2'],
      ['Talaba', '1'],
    ]);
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
