import { describe, expect, it } from 'vitest';

import {
  buildDistrictComparison,
  computeDelta,
  describeChange,
  describeRange,
  formatPercent,
  formatRangeShort,
  rangeLengthDays,
  resolveComparison,
  shiftMonthsISO,
  sumDistricts,
} from './period-compare';

const TODAY = '2026-12-14';

describe('resolveComparison — oldingi davr', () => {
  it('bugun ↔ kecha', () => {
    const r = resolveComparison({
      primary: { startDate: TODAY, endDate: TODAY },
      kind: 'today',
      mode: 'previous',
      today: TODAY,
    });
    expect(r?.compare).toEqual({ startDate: '2026-12-13', endDate: '2026-12-13' });
  });

  it("joriy oy bugungacha qisqartiriladi va o'tgan oyning teng kunlari bilan solishtiriladi", () => {
    const r = resolveComparison({
      primary: { startDate: '2026-12-01', endDate: '2026-12-31' },
      kind: 'month',
      mode: 'previous',
      today: TODAY,
    });
    expect(r?.clippedToToday).toBe(true);
    expect(r?.primary).toEqual({ startDate: '2026-12-01', endDate: '2026-12-14' });
    expect(r?.compare).toEqual({ startDate: '2026-11-01', endDate: '2026-11-14' });
  });

  it("tugagan oy ↔ undan oldingi to'liq oy (oy oxiri to'g'ri)", () => {
    const r = resolveComparison({
      primary: { startDate: '2026-03-01', endDate: '2026-03-31' },
      kind: 'month',
      mode: 'previous',
      today: TODAY,
    });
    expect(r?.compare).toEqual({ startDate: '2026-02-01', endDate: '2026-02-28' });
    expect(r?.clippedToToday).toBe(false);
  });

  it("hafta ↔ o'tgan hafta (joriy hafta bugungacha)", () => {
    const r = resolveComparison({
      primary: { startDate: '2026-12-14', endDate: '2026-12-20' },
      kind: 'week',
      mode: 'previous',
      today: TODAY,
    });
    expect(r?.primary).toEqual({ startDate: '2026-12-14', endDate: '2026-12-14' });
    expect(r?.compare).toEqual({ startDate: '2026-12-07', endDate: '2026-12-07' });
  });

  it("yil ↔ o'tgan yil", () => {
    const r = resolveComparison({
      primary: { startDate: '2025-01-01', endDate: '2025-12-31' },
      kind: 'year',
      mode: 'previous',
      today: TODAY,
    });
    expect(r?.compare).toEqual({ startDate: '2024-01-01', endDate: '2024-12-31' });
  });

  it('maxsus oraliq ↔ undan oldingi teng uzunlikdagi oraliq', () => {
    const r = resolveComparison({
      primary: { startDate: '2026-11-10', endDate: '2026-11-19' },
      kind: 'custom',
      mode: 'previous',
      today: TODAY,
    });
    expect(r?.compare).toEqual({ startDate: '2026-10-31', endDate: '2026-11-09' });
    expect(rangeLengthDays(r!.compare)).toBe(10);
  });
});

describe('resolveComparison — boshqa rejimlar', () => {
  it("o'tgan yilning shu sanalari", () => {
    const r = resolveComparison({
      primary: { startDate: '2026-12-01', endDate: '2026-12-31' },
      kind: 'month',
      mode: 'last_year',
      today: TODAY,
    });
    expect(r?.compare).toEqual({ startDate: '2025-12-01', endDate: '2025-12-14' });
  });

  it('hodim tanlagan ixtiyoriy davr', () => {
    const r = resolveComparison({
      primary: { startDate: '2026-01-01', endDate: '2026-12-31' },
      kind: 'year',
      mode: 'custom',
      customCompare: { startDate: '2023-01-01', endDate: '2023-12-31' },
      today: TODAY,
    });
    expect(r?.compare).toEqual({ startDate: '2023-01-01', endDate: '2023-12-31' });
  });

  it("'Barchasi' yoki tanlanmagan maxsus davr bilan solishtirib bo'lmaydi", () => {
    expect(resolveComparison({ primary: {}, kind: 'all', mode: 'previous' })).toBeNull();
    expect(
      resolveComparison({
        primary: { startDate: '2026-12-01', endDate: '2026-12-01' },
        kind: 'today',
        mode: 'custom',
        customCompare: null,
      }),
    ).toBeNull();
  });
});

describe('shiftMonthsISO', () => {
  it('oy oxiriga qisiladi', () => {
    expect(shiftMonthsISO('2026-03-31', -1)).toBe('2026-02-28');
    expect(shiftMonthsISO('2024-03-31', -1)).toBe('2024-02-29');
    expect(shiftMonthsISO('2026-01-15', -1)).toBe('2025-12-15');
  });
});

describe('computeDelta / formatPercent', () => {
  it("o'sish, kamayish, o'zgarishsiz va yangi", () => {
    expect(computeDelta(15, 10)).toMatchObject({ diff: 5, percent: 50, direction: 'up' });
    expect(computeDelta(5, 10)).toMatchObject({ diff: -5, percent: -50, direction: 'down' });
    expect(computeDelta(0, 0)).toMatchObject({ diff: 0, percent: 0, direction: 'same' });
    expect(computeDelta(3, 0)).toMatchObject({ diff: 3, percent: null, direction: 'up' });
    expect(formatPercent(computeDelta(15, 10))).toBe('+50%');
    expect(formatPercent(computeDelta(9, 12))).toBe('−25%');
    expect(formatPercent(computeDelta(3, 0))).toBe('yangi');
    expect(formatPercent(computeDelta(1, 3))).toBe('−66.7%');
  });
});

describe('buildDistrictComparison / sumDistricts', () => {
  const a = [
    {
      name: "G'uzor",
      count: 44,
      totalLoss: 100,
      crimeBreakdown: { fraud: 30, theft: 4, other: 10 },
    },
    { name: 'Qarshi', count: 122, totalLoss: 500 },
  ];
  const b = [
    { name: 'Guzor', count: 20, totalLoss: 50, crimeBreakdown: { fraud: 10, theft: 5, other: 5 } },
    { name: 'Koson', count: 7, totalLoss: 9 },
  ];

  it("nomlarni apostrofsiz moslaydi, yo'q tumanni 0 deb oladi va o'zgarish bo'yicha saralaydi", () => {
    const rows = buildDistrictComparison(a, b);
    expect(rows.map((r) => r.name)).toEqual(['Qarshi', "G'uzor", 'Koson']);
    expect(rows[1].count).toMatchObject({ current: 44, previous: 20, diff: 24 });
    expect(rows[2].count).toMatchObject({ current: 0, previous: 7, direction: 'down' });
  });

  it("jinoyat toifasi bo'yicha filtrlaydi", () => {
    const rows = buildDistrictComparison(a, b, 'fraud');
    const guzor = rows.find((r) => r.name === "G'uzor")!;
    expect(guzor.count).toMatchObject({ current: 30, previous: 10 });
  });

  it("jami — tumani yo'q yozuvlar bilan", () => {
    expect(sumDistricts(a, 'all', 3)).toEqual({ count: 169, loss: 600 });
    expect(sumDistricts(a, 'fraud', 3)).toEqual({ count: 30, loss: 0 });
  });

  it("sana oralig'i yozuvi", () => {
    expect(formatRangeShort({ startDate: '2026-11-01', endDate: '2026-11-14' })).toBe(
      '01.11.2026 — 14.11.2026',
    );
    expect(formatRangeShort({ startDate: '2026-12-13', endDate: '2026-12-13' })).toBe('13.12.2026');
  });
});

describe('describeRange', () => {
  const today = '2026-12-14';
  it('kunlar', () => {
    expect(describeRange({ startDate: today, endDate: today }, today)).toBe('Bugun');
    expect(describeRange({ startDate: '2026-12-13', endDate: '2026-12-13' }, today)).toBe('Kecha');
    expect(describeRange({ startDate: '2026-12-05', endDate: '2026-12-05' }, today)).toBe(
      '5-dekabr 2026',
    );
  });
  it('oy, yil, qisman oy, oraliq', () => {
    expect(describeRange({ startDate: '2026-11-01', endDate: '2026-11-30' }, today)).toBe(
      'Noyabr 2026',
    );
    expect(describeRange({ startDate: '2025-01-01', endDate: '2025-12-31' }, today)).toBe(
      '2025-yil',
    );
    expect(describeRange({ startDate: '2026-12-01', endDate: '2026-12-14' }, today)).toBe(
      '1–14 dekabr 2026',
    );
    expect(describeRange({ startDate: '2026-11-28', endDate: '2026-12-04' }, today)).toBe(
      '28-noyabr — 4-dekabr 2026',
    );
  });
});

describe('describeChange', () => {
  it('matn', () => {
    expect(describeChange(computeDelta(16, 14))).toBe('2 ta ko‘p (+14.3%)');
    expect(describeChange(computeDelta(4, 5))).toBe('1 ta kam (−20%)');
    expect(describeChange(computeDelta(3, 3))).toBe('o‘zgarmagan');
    expect(describeChange(computeDelta(3, 0))).toBe('3 ta ko‘p (yangi)');
  });
});
