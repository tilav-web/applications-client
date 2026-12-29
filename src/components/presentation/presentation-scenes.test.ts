import { describe, expect, it } from 'vitest';

import type { DistrictReportResponse } from '@/lib/api/applications';

import {
  buildScenes,
  parseCaseResult,
  periodWords,
  SCENE_KEYS,
  type SceneInput,
  type VictimAge,
} from './presentation-scenes';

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
    expect(s.title).toBe('Bugun tushgan murojaatlar');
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
    expect(s.title).toBe('Tumanlar bo‘yicha murojaatlar');
    expect(s.big).toBe('Nishon t.');
    expect(s.note).toBe(
      'Eng ko‘p murojaat: 4 ta. Eng ko‘p o‘sgan: Nishon t. (+3). Eng yaxshi natija: Qarshi sh., 1 ta kam.',
    );
    expect(s.scroll).toBe(true);
    expect(s.twoColumns).toBe(s.list.length > 8);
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
    expect(r.tab).toBe('Takroriylar');
    expect(r.value).toEqual({ n: 2, format: 'count' });
    expect(r.note).toBe('6 ta murojaatdan 33%. Kechagidan 1 ta ko‘p (+100%).');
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
    expect(r.note).toBe(
      '6 ta murojaatdan 4 tasi hal qilingan. Oldingi davrdan 67 foiz punkt yuqori.',
    );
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
      '1 ta mahallada murojaat bor. Tuman viloyatda 2-o‘rinda (2 ta hududdan). Eng ko‘p o‘sgan: Bog‘ishamol (+1). Eng yaxshi natija: Navro‘z, 2 ta kam.',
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
      '2 ta murojaatdan 2 tasi hal qilingan. Oldingi davrdan 100 foiz punkt yuqori.',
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

describe('criminal cases scene', () => {
  it('lists cases by article, keeps districts on the map only', () => {
    const base = input();
    const cc = {
      byDistrict: [
        { id: 'd1', name: 'Nishon t.', count: 3, totalLoss: 0 },
        { id: 'd2', name: 'Qarshi sh.', count: 2, totalLoss: 0 },
      ],
      unassignedCount: 0,
    };
    const over: SceneInput = {
      ...base,
      a: { ...base.a, criminal_cases: cc },
      articlesA: [
        { article: '168-modda', district_id: 'd1', count: 1 },
        { article: '169-modda', district_id: 'd1', count: 2 },
        { article: '169-modda', district_id: 'd2', count: 2 },
      ],
      articlesB: [{ article: '168-modda', district_id: 'd2', count: 3 }],
    };
    const cases = (i: SceneInput) => buildScenes(i).find((x) => x.key === 'cases')!;
    const view = (i: SceneInput) => cases(i).list.map((x) => [x.label, x.value, x.delta?.text]);
    expect(view(over)).toEqual([
      ['169-modda', '4', '+4'],
      ['168-modda', '1', '−2'],
    ]);
    expect([...cases(over).map.values()].map((v) => [v.name, v.value])).toEqual([
      ['Nishon t.', 3],
      ['Qarshi sh.', 2],
    ]);
    expect(view({ ...over, district: 'Qarshi sh.' })).toEqual([
      ['169-modda', '2', '+2'],
      ['168-modda', '0', '−3'],
    ]);
  });
});

describe('outcomes scene', () => {
  const o = (status: string | null, result: string | null, district_id: string, count: number) => ({
    status,
    result,
    district_id,
    count,
  });
  const base = input();
  const over: SceneInput = {
    ...base,
    a: {
      ...base.a,
      criminal_cases: {
        byDistrict: [
          { id: 'd1', name: 'Nishon t.', count: 7, totalLoss: 0 },
          { id: 'd2', name: 'Qarshi sh.', count: 3, totalLoss: 0 },
        ],
        unassignedCount: 0,
      },
    },
    outcomesA: [
      o('Sudga yuborildi', 'JPKning 388-moddasi (ayblov xulosasi bilan)', 'd1', 2),
      o("To'xtatilgan", 'JPKning 364-moddasi 1-qismi 2-bandi (qidiruv)', 'd1', 1),
      o("To'xtatilgan", 'JPKning 364-moddasi 1-qismi 1-bandi (ayblanuvchi nomalum)', 'd1', 4),
      o("To'xtatilgan", 'JPKning 364-moddasi 1-qismi 1-bandi (ayblanuvchi nomalum)', 'd2', 2),
      o(null, null, 'd2', 1),
    ],
  };
  const view = (i: SceneInput) =>
    buildScenes(i)
      .find((x) => x.key === 'outcomes')!
      .outcomes!.map((g) => [g.label, g.count, g.share, g.results.map((r) => [r.label, r.count])]);

  it('groups cases by status, then by result, right after the crimes scene', () => {
    expect(SCENE_KEYS.indexOf('outcomes')).toBe(SCENE_KEYS.indexOf('cases') + 1);
    expect(view(over)).toEqual([
      [
        'To‘xtatilgan',
        7,
        70,
        [
          ['Ayblanuvchi noma’lum', 6],
          ['Qidiruv', 1],
        ],
      ],
      ['Sudga yuborildi', 2, 20, [['Ayblov xulosasi bilan', 2]]],
      ['Status kiritilmagan', 1, 10, []],
    ]);
  });

  it('keeps the total as the big number and lists results by article', () => {
    const scene = buildScenes(over).find((x) => x.key === 'outcomes')!;
    expect(scene.value?.n).toBe(10);
    expect(scene.list.map((x) => [x.label, x.value])).toEqual([
      ['JPK 364-modda 1-qism 1-band', '6'],
      ['JPK 388-modda', '2'],
      ['JPK 364-modda 1-qism 2-band', '1'],
      ['Natija kiritilmagan', '1'],
    ]);
  });

  it('follows the selected district and survives missing data', () => {
    expect(view({ ...over, district: 'Qarshi sh.' }).map((g) => g.slice(0, 2))).toEqual([
      ['To‘xtatilgan', 2],
      ['Status kiritilmagan', 1],
    ]);
    expect(view({ ...over, outcomesA: undefined })).toEqual([]);
  });

  it('splits the result into its meaning and the article', () => {
    expect(
      parseCaseResult('JPKning 364-moddasi 1-qismi 1-bandi (ayblanuvchi nomalum)').article,
    ).toBe('JPK 364-modda 1-qism 1-band');
    expect(parseCaseResult('JPKning 381 (12 prim) -moddasi (ayblov dalolatnomasi bilan)')).toEqual({
      label: 'Ayblov dalolatnomasi bilan',
      article: 'JPK 381-12-modda',
    });
    expect(parseCaseResult('Boshqa natija')).toEqual({ label: 'Boshqa natija', article: null });
  });
});

describe('victims scene', () => {
  const occ = (name: string, district_id: string | null, count: number) => ({
    name,
    district_id,
    count,
  });
  const victim = (
    district_id: string | null,
    gender: 'male' | 'female' | null,
    age: VictimAge | null,
    count: number,
  ) => ({ district_id, gender, age, count });
  const extra = {
    occupationsA: [
      occ('Ko‘rsatilmagan', 'd1', 5),
      { ...occ('Talaba', 'd1', 2), icon: 'GraduationCap' },
      occ('Talaba', 'd2', 1),
      occ('Nafaqaxo‘r', 'd2', 2),
    ],
    occupationsB: [occ('Talaba', 'd1', 1)],
    victimsA: [
      victim('d1', 'male', '18-29', 3),
      victim('d1', 'female', '30-59', 1),
      victim('d2', 'female', '18-29', 1),
      victim('d2', null, null, 1),
    ],
    victimsB: [victim('d1', 'female', '60+', 4)],
  };
  const scene = (over: Partial<SceneInput> = {}) =>
    buildScenes({ ...input(), ...extra, ...over }).find((x) => x.key === 'victims')!;

  it('splits victims by gender and age; shares are among the known ones', () => {
    const s = scene();
    expect(s.tab).toBe('Jabrlanuvchilar');
    const v = s.victims!;
    expect(v.genders.map((g) => [g.key, g.count, g.share, g.delta.text])).toEqual([
      ['male', 3, 60, '+3'],
      ['female', 2, 40, '−2'],
    ]);
    expect(v.genderUnknown).toBe(1);
    expect(v.ages.map((a) => [a.key, a.count, a.share, a.male, a.female])).toEqual([
      ['0-15', 0, 0, 0, 0],
      ['16-17', 0, 0, 0, 0],
      ['18-29', 4, 80, 3, 1],
      ['30-59', 1, 20, 0, 1],
      ['60+', 0, 0, 0, 0],
    ]);
    expect(v.ageUnknown).toBe(1);
    expect(s.note).toBe('Bugun: 6 ta murojaat. Eng ko‘p: 18–29 yosh (80%), Talaba (60%).');
  });

  it('summarises awareness work by channel, shares are among the known ones', () => {
    const aw = (
      district_id: string,
      informed: boolean | null,
      channel: string | null,
      count: number,
    ) => ({
      district_id,
      informed,
      channel,
      count,
    });
    const awarenessA = [
      aw('d1', true, 'Onlayn', 1),
      aw('d1', true, 'IIB', 2),
      aw('d2', true, 'IIB', 3),
      aw('d1', false, null, 3),
      aw('d2', null, null, 4),
    ];
    expect(scene({ awarenessA }).victims?.awareness).toEqual({
      informed: 6,
      informedShare: 67,
      notInformed: 3,
      notInformedShare: 33,
      unknown: 4,
      channels: [
        { label: 'IIB', count: 5 },
        { label: 'Onlayn', count: 1 },
      ],
    });
    expect(scene({ awarenessA, district: 'Qarshi sh.' }).victims?.awareness).toMatchObject({
      informed: 3,
      informedShare: 100,
      notInformedShare: 0,
    });
    expect(scene({ awarenessA: [] }).victims?.awareness).toMatchObject({
      informedShare: 0,
      notInformedShare: 0,
    });
    expect(scene().victims?.awareness).toBeUndefined();
  });

  it('shows occupations as tiles and counts “not set” separately', () => {
    const s = scene();
    expect(s.tiles?.map((t) => [t.label, t.value, t.share, t.icon, t.delta?.text])).toEqual([
      ['Talaba', '3', 60, 'GraduationCap', '+2'],
      ['Nafaqaxo‘r', '2', 40, null, '+2'],
    ]);
    expect(s.victims?.occupationUnknown).toBe(5);
  });

  it('folds occupations that do not fit into the last tile', () => {
    const many = Array.from({ length: 10 }, (_, i) => occ(`T${i + 1}`, 'd1', 20 - i));
    const s = scene({ occupationsA: many });
    expect(s.tiles).toHaveLength(8);
    expect(s.tiles?.at(-1)).toMatchObject({ label: 'Boshqa 3 ta toifa', value: '36' });
  });

  it('counts only the picked district and works without data', () => {
    const s = scene({ district: 'Qarshi sh.' });
    expect(s.tiles?.map((t) => t.label)).toEqual(['Nafaqaxo‘r', 'Talaba']);
    expect(s.victims?.genders.map((g) => g.count)).toEqual([0, 1]);
    const empty = scene({ occupationsA: [], victimsA: undefined, victimsB: undefined });
    expect(empty.tiles).toEqual([]);
    expect(empty.note).toBe('Bugun: 6 ta murojaat.');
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
