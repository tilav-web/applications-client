import { describe, expect, it } from 'vitest';

import type { DistrictReportResponse } from '@/lib/api/applications';
import { computeDelta } from '@/lib/period-compare';

import {
  buildIndicators,
  buildMethodRows,
  buildSummarySentence,
  describeIndicatorDiff,
  formatMoneyShort,
  indicatorTrend,
  rankOf,
  totalsFor,
} from './comparison-utils';

const statsA = {
  byDistrict: [
    {
      id: 'd1',
      name: 'Kitob',
      count: 11,
      totalLoss: 77_100_000,
      crimeBreakdown: { fraud: 8, theft: 3, other: 0 },
    },
    {
      id: 'd2',
      name: 'Koson',
      count: 9,
      totalLoss: 71_000_000,
      crimeBreakdown: { fraud: 9, theft: 0, other: 0 },
    },
    { id: 'd3', name: 'Qarshi sh.', count: 20, totalLoss: 10_000_000 },
  ],
  unassignedCount: 2,
};
const statsB = {
  byDistrict: [
    { id: 'd1', name: 'Kitob', count: 7, totalLoss: 70_000_000 },
    { id: 'd2', name: 'Koson', count: 12, totalLoss: 20_000_000 },
  ],
};

function report(
  methods: Record<string, number>,
  row: Partial<DistrictReportResponse['summary']> = {},
) {
  const summary = {
    resolutionRate: 40,
    slaOverdueCount: 1,
    awarenessRate: 50,
    methodCounts: { c1: methods },
    ...row,
  } as unknown as DistrictReportResponse['summary'];
  return {
    summary,
    rows: [{ ...summary, districtId: 'd1', districtName: 'Kitob', sharePercent: 0 }],
    crimeCatalog: [
      {
        id: 'c1',
        methods: [
          { id: 'm1', name: 'Soxta investitsiya' },
          { id: 'm2', name: 'Akkauntni egallash' },
          { id: 'm3', name: 'Soxta havola' },
        ],
      },
    ],
  } as unknown as DistrictReportResponse;
}

describe('comparison utils', () => {
  it('sums the whole region with unassigned rows, or one district by name', () => {
    expect(totalsFor(statsA, 'all', null)).toEqual({ count: 42, loss: 158_100_000 });
    expect(totalsFor(statsA, 'all', 'kitob')).toEqual({ count: 11, loss: 77_100_000 });
    expect(totalsFor(statsA, 'fraud', 'Koson').count).toBe(9);
    expect(totalsFor(statsB, 'all', 'Qarshi sh.')).toEqual({ count: 0, loss: 0 });
  });

  it('ranks a district by count in the period', () => {
    expect(rankOf(statsA, 'all', 'Kitob')).toEqual({ rank: 2, of: 3 });
    expect(rankOf(statsA, 'theft', 'Koson')).toBeNull();
  });

  it('builds indicators with a direction-aware trend', () => {
    const rows = buildIndicators({
      a: { applications: statsA },
      b: { applications: statsB },
      reportA: report({}),
      reportB: report({}, { resolutionRate: 60 }),
      category: 'all',
      district: 'Kitob',
    });
    const apps = rows.find((r) => r.key === 'apps')!;
    expect([apps.a, apps.b]).toEqual([11, 7]);
    expect(describeIndicatorDiff(apps)).toBe('1-davrda 4 ta ko‘p');
    expect(indicatorTrend(apps)).toBe('bad');
    const resolved = rows.find((r) => r.key === 'resolved')!;
    expect(describeIndicatorDiff(resolved)).toBe('1-davrda 20 foiz punkt kam');
    expect(indicatorTrend(resolved)).toBe('bad');
    const loss = rows.find((r) => r.key === 'loss')!;
    expect(describeIndicatorDiff(loss)).toBe('1-davrda 7,1 mln ko‘p');
  });

  it('lists methods from both periods, most frequent first', () => {
    const rows = buildMethodRows(report({ m1: 1, m2: 4 }), report({ m1: 4, m3: 0 }), null);
    expect(rows.map((r) => [r.name, r.a, r.b])).toEqual([
      ['Soxta investitsiya', 1, 4],
      ['Akkauntni egallash', 4, 0],
    ]);
  });

  it('writes a one-sentence summary', () => {
    const s = buildSummarySentence({
      scopeLabel: 'Kitob',
      entity: 'applications',
      count: computeDelta(11, 7),
      loss: computeDelta(77_100_000, 71_000_000),
      methods: [{ id: 'm2', name: 'Akkauntni egallash', a: 4, b: 1 }],
    });
    expect(s).toBe(
      'Kitob: 1-davrda arizalar 4 ta ko‘p (+57%), zarar 6,1 mln ko‘p (+9%). Eng ko‘p o‘sgan usul — Akkauntni egallash (+3).',
    );
    expect(
      buildSummarySentence({
        scopeLabel: 'Viloyat',
        entity: 'criminal_cases',
        count: computeDelta(0, 0),
        loss: null,
        methods: [],
      }),
    ).toBe('Viloyat: ikkala davrda ham qo‘zg‘atilgan jinoyatlar yo‘q.');
  });

  it('formats money short', () => {
    expect(formatMoneyShort(77_100_000)).toBe('77,1 mln');
    expect(formatMoneyShort(1_250_000_000)).toBe('1,3 mlrd');
    expect(formatMoneyShort(950_000)).toBe((950_000).toLocaleString('uz-UZ'));
  });
});
