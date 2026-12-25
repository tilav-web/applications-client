/**
 * Solishtirish sahifasi uchun sof hisoblar: hudud (viloyat yoki tuman) bo'yicha
 * 1-davr (A) va 2-davr (B) ko'rsatkichlari, usullar kesimi va xulosa jumlasi.
 * Davrlarni hisoblash mantiqi — `@/lib/period-compare` (dashboard bilan bir xil).
 */

import type { DistrictReportResponse } from '@/lib/api/applications';
import type { CriminalCaseDistrictReportResponse } from '@/lib/api/criminal-cases';
import {
  type CompareCategory,
  computeDelta,
  type Delta,
  type DistrictLike,
  sumDistricts,
} from '@/lib/period-compare';

export type CompareEntity = 'applications' | 'criminal_cases' | 'detected_crimes';

export interface CompareDistrict extends DistrictLike {
  id?: string;
}

export interface CompareEntityStats {
  byDistrict: readonly CompareDistrict[];
  unassignedCount?: number;
  total?: number;
  totalDamage?: number;
}

export type CompareStatsSet = Partial<Record<CompareEntity, CompareEntityStats | undefined>>;

export const ENTITY_LABEL: Record<CompareEntity, string> = {
  applications: 'Arizalar',
  criminal_cases: 'Qo‘zg‘atilgan jinoyatlar',
  detected_crimes: 'Aniqlangan jinoyatlar',
};

export const CATEGORY_LABEL: Record<CompareCategory, string> = {
  all: 'Barchasi',
  fraud: 'Firibgarlik',
  theft: 'O‘g‘rilik',
  other: 'Boshqa',
};

/** Tuman nomini solishtirish kaliti: katta-kichik harf, apostrof va " t." / " tumani" farqi hisobga olinmaydi */
export const normName = (n: string) =>
  n
    .toLowerCase()
    .replace(/['`‘’ʻʼ]/g, '')
    .trim()
    .replace(/\s+(t\.?|tumani)$/, '');

export function findDistrict<T extends { name: string }>(
  list: readonly T[] | undefined,
  name: string,
): T | undefined {
  const key = normName(name);
  return list?.find((d) => normName(d.name) === key);
}

/** Hudud bo'yicha jami (tuman tanlanmagan bo'lsa — butun viloyat). */
export function totalsFor(
  stats: CompareEntityStats | undefined,
  category: CompareCategory,
  district: string | null,
): { count: number; loss: number } {
  if (!stats) return { count: 0, loss: 0 };
  const districts = stats.byDistrict ?? [];
  if (district) {
    const d = findDistrict(districts, district);
    return d ? sumDistricts([d], category) : { count: 0, loss: 0 };
  }
  const sum = sumDistricts(districts, category, stats.unassignedCount ?? 0);
  if (category === 'all') {
    return {
      count: typeof stats.total === 'number' ? stats.total : sum.count,
      loss: typeof stats.totalDamage === 'number' ? stats.totalDamage : sum.loss,
    };
  }
  return sum;
}

function categoryCount(d: DistrictLike, category: CompareCategory): number {
  if (category === 'all') return Number(d.count) || 0;
  return Number(d.crimeBreakdown?.[category]) || 0;
}

/** Tumanning shu davrdagi o'rni (soni bo'yicha, 1 — eng ko'p). Ariza bo'lmasa — null. */
export function rankOf(
  stats: CompareEntityStats | undefined,
  category: CompareCategory,
  district: string,
): { rank: number; of: number } | null {
  const list = stats?.byDistrict ?? [];
  const mine = findDistrict(list, district);
  const value = mine ? categoryCount(mine, category) : 0;
  if (!mine || value <= 0) return null;
  const higher = list.filter((d) => categoryCount(d, category) > value).length;
  return { rank: higher + 1, of: list.length };
}

type ReportRow = DistrictReportResponse['summary'];

/** Hudud uchun district-report qatori (tuman yoki viloyat jami). */
export function reportRowFor(
  report: DistrictReportResponse | undefined,
  district: string | null,
): ReportRow | undefined {
  if (!report) return undefined;
  if (!district) return report.summary;
  const key = normName(district);
  return report.rows.find((r) => normName(r.districtName) === key);
}

/** Hudud uchun qo'zg'atilgan jinoyatlar hisoboti qatori (tuman yoki viloyat jami). */
export function caseReportRowFor(
  report: CriminalCaseDistrictReportResponse | undefined,
  district: string | null,
): CriminalCaseDistrictReportResponse['summary'] | undefined {
  if (!report || !district) return report?.summary;
  const key = normName(district);
  return report.rows.find((r) => normName(r.districtName) === key);
}

export type IndicatorFormat = 'count' | 'money' | 'percent';

export interface IndicatorRow {
  key: string;
  label: string;
  a: number;
  b: number;
  format: IndicatorFormat;
  /** true — oshishi yomon (ariza, zarar); false — oshishi yaxshi (hal qilish, targ'ibot) */
  higherIsWorse: boolean;
  /** Toifa filtri bu ko'rsatkichga ta'sir qilmaydi */
  allCategories?: boolean;
}

export function buildIndicators(input: {
  a: CompareStatsSet;
  b: CompareStatsSet;
  reportA?: DistrictReportResponse;
  reportB?: DistrictReportResponse;
  category: CompareCategory;
  district: string | null;
}): IndicatorRow[] {
  const { a, b, category, district } = input;
  const appA = totalsFor(a.applications, category, district);
  const appB = totalsFor(b.applications, category, district);
  const rows: IndicatorRow[] = [
    {
      key: 'apps',
      label: 'Arizalar',
      a: appA.count,
      b: appB.count,
      format: 'count',
      higherIsWorse: true,
    },
    {
      key: 'loss',
      label: 'Zarar, so‘m',
      a: appA.loss,
      b: appB.loss,
      format: 'money',
      higherIsWorse: true,
    },
    {
      key: 'cases',
      label: 'Qo‘zg‘atilgan jinoyatlar',
      a: totalsFor(a.criminal_cases, category, district).count,
      b: totalsFor(b.criminal_cases, category, district).count,
      format: 'count',
      higherIsWorse: true,
    },
    {
      key: 'detected',
      label: 'Aniqlangan jinoyatlar',
      a: totalsFor(a.detected_crimes, category, district).count,
      b: totalsFor(b.detected_crimes, category, district).count,
      format: 'count',
      higherIsWorse: false,
    },
  ];
  const ra = reportRowFor(input.reportA, district);
  const rb = reportRowFor(input.reportB, district);
  if (ra || rb) {
    rows.push(
      {
        key: 'resolved',
        label: 'Hal qilingan',
        a: ra?.resolutionRate ?? 0,
        b: rb?.resolutionRate ?? 0,
        format: 'percent',
        higherIsWorse: false,
        allCategories: true,
      },
      {
        key: 'overdue',
        label: 'Muddati o‘tgan',
        a: ra?.slaOverdueCount ?? 0,
        b: rb?.slaOverdueCount ?? 0,
        format: 'count',
        higherIsWorse: true,
        allCategories: true,
      },
      {
        key: 'aware',
        label: 'Targ‘ibot qilingan',
        a: ra?.awarenessRate ?? 0,
        b: rb?.awarenessRate ?? 0,
        format: 'percent',
        higherIsWorse: false,
        allCategories: true,
      },
    );
  }
  return rows;
}

/** «Qo'zg'atilgan» tanlanganda: son va zarar jinoyat ishlaridan, qolgani ularning tergov holati. */
export function buildCaseIndicators(input: {
  a: CompareStatsSet;
  b: CompareStatsSet;
  reportA?: CriminalCaseDistrictReportResponse;
  reportB?: CriminalCaseDistrictReportResponse;
  category: CompareCategory;
  district: string | null;
}): IndicatorRow[] {
  const { a, b, category, district } = input;
  const caseA = totalsFor(a.criminal_cases, category, district);
  const caseB = totalsFor(b.criminal_cases, category, district);
  const rows: IndicatorRow[] = [
    {
      key: 'cases',
      label: 'Qo‘zg‘atilgan jinoyatlar',
      a: caseA.count,
      b: caseB.count,
      format: 'count',
      higherIsWorse: true,
    },
    {
      key: 'loss',
      label: 'Zarar, so‘m',
      a: caseA.loss,
      b: caseB.loss,
      format: 'money',
      higherIsWorse: true,
    },
  ];
  const ra = caseReportRowFor(input.reportA, district);
  const rb = caseReportRowFor(input.reportB, district);
  if (ra || rb) {
    const row = (
      key: string,
      label: string,
      field: 'solvedCount' | 'solvedRate' | 'sentToCourtCount',
      format: IndicatorFormat,
    ): IndicatorRow => ({
      key,
      label,
      a: ra?.[field] ?? 0,
      b: rb?.[field] ?? 0,
      format,
      higherIsWorse: false,
      allCategories: true,
    });
    rows.push(
      row('solved', 'Fosh etilgan', 'solvedCount', 'count'),
      row('solvedRate', 'Fosh etish ulushi', 'solvedRate', 'percent'),
      row('court', 'Sudga yuborilgan', 'sentToCourtCount', 'count'),
    );
  }
  rows.push({
    key: 'apps',
    label: 'Arizalar',
    a: totalsFor(a.applications, category, district).count,
    b: totalsFor(b.applications, category, district).count,
    format: 'count',
    higherIsWorse: true,
  });
  return rows;
}

/** Server usuli yo'q yozuvlarni shu kalit bilan qaytaradi */
const UNSPECIFIED_METHOD = '__unspecified';

/** Usullar kesimi uchun hisobotning kerakli qismi (arizalar va jinoyat ishlariniki bir xil) */
interface MethodRowSource {
  methodCounts?: Record<string, Record<string, number>>;
}
export interface MethodReport {
  crimeCatalog?: ReadonlyArray<{ methods: ReadonlyArray<{ id: string; name: string }> }>;
  summary: MethodRowSource;
  rows: ReadonlyArray<MethodRowSource & { districtName: string }>;
}

export interface MethodRow {
  id: string;
  name: string;
  a: number;
  b: number;
}

function methodTotals(
  report: MethodReport | undefined,
  district: string | null,
): Map<string, number> {
  const out = new Map<string, number>();
  const row = district ? findMethodRow(report, district) : report?.summary;
  if (!row) return out;
  for (const byMethod of Object.values(row.methodCounts ?? {})) {
    for (const [id, n] of Object.entries(byMethod ?? {})) {
      out.set(id, (out.get(id) ?? 0) + (Number(n) || 0));
    }
  }
  return out;
}

function findMethodRow(report: MethodReport | undefined, district: string) {
  const key = normName(district);
  return report?.rows.find((r) => normName(r.districtName) === key);
}

/** Jinoyat usullari: ikkala davrdagi soni, eng ko'p uchraganlari birinchi. */
export function buildMethodRows(
  reportA: MethodReport | undefined,
  reportB: MethodReport | undefined,
  district: string | null,
  limit = 8,
): MethodRow[] {
  const names = new Map<string, string>([[UNSPECIFIED_METHOD, 'Usuli ko‘rsatilmagan']]);
  for (const r of [reportA, reportB]) {
    for (const crime of r?.crimeCatalog ?? []) {
      for (const m of crime.methods) names.set(m.id, m.name);
    }
  }
  const a = methodTotals(reportA, district);
  const b = methodTotals(reportB, district);
  const ids = new Set([...a.keys(), ...b.keys()]);
  const rows: MethodRow[] = [];
  for (const id of ids) {
    const va = a.get(id) ?? 0;
    const vb = b.get(id) ?? 0;
    if (va === 0 && vb === 0) continue;
    rows.push({ id, name: names.get(id) ?? 'Nomaʼlum usul', a: va, b: vb });
  }
  return rows
    .sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b) || y.a + y.b - (x.a + x.b))
    .slice(0, limit);
}

/** 12 345 678 — bo'sh joy bilan guruhlash (locale'dan qat'i nazar bir xil) */
export const fmtInt = (v: number): string =>
  Math.round(v)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/** Foiz juda katta bo'lsa (masalan, 1 → 788) "N marta" deb aytish ma'noliroq */
export function percentWords(delta: Delta): string {
  if (delta.percent === null) return 'yangi';
  if (Math.abs(delta.percent) >= 300 && delta.previous > 0) {
    const ratio = delta.current / delta.previous;
    return `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1).replace('.', ',')} marta`;
  }
  return `${delta.percent > 0 ? '+' : '−'}${Math.abs(Math.round(delta.percent))}%`;
}

export const formatMoneyShort = (v: number): string => {
  const n = Math.abs(v);
  const fmt = (x: number, unit: string) =>
    `${x
      .toFixed(x >= 100 ? 0 : 1)
      .replace('.', ',')
      .replace(/,0$/, '')} ${unit}`;
  if (n >= 1e9) return fmt(v / 1e9, 'mlrd');
  if (n >= 1e6) return fmt(v / 1e6, 'mln');
  return fmtInt(v);
};

export function formatIndicator(v: number, format: IndicatorFormat): string {
  if (format === 'money') return formatMoneyShort(v);
  if (format === 'percent') return `${Math.round(v)}%`;
  return fmtInt(v);
}

/** "1-davrda 2 ta ko‘p" / "1-davrda 6,1 mln kam" / "Ikkalasida bir xil" */
export function describeIndicatorDiff(row: IndicatorRow): string {
  const diff = row.a - row.b;
  if (diff === 0) return 'Ikkalasida bir xil';
  const abs = Math.abs(diff);
  const value =
    row.format === 'money'
      ? formatMoneyShort(abs)
      : row.format === 'percent'
        ? `${Math.round(abs)} foiz punkt`
        : `${fmtInt(abs)} ta`;
  return `1-davrda ${value} ${diff > 0 ? 'ko‘p' : 'kam'}`;
}

/** Jadvaldagi qisqa farq: "+203", "−1 mlrd", "+4 f.p.", "0" */
export function diffShort(row: IndicatorRow): string {
  const diff = row.a - row.b;
  if (diff === 0) return '0';
  const sign = diff > 0 ? '+' : '−';
  const abs = Math.abs(diff);
  if (row.format === 'money') return `${sign}${formatMoneyShort(abs)}`;
  if (row.format === 'percent') return `${sign}${Math.round(abs)} f.p.`;
  return `${sign}${fmtInt(abs)}`;
}

/** Ko'rsatkich o'zgarishi yaxshimi/yomonmi (rang uchun). */
export function indicatorTrend(row: IndicatorRow): 'good' | 'bad' | 'same' {
  if (row.a === row.b) return 'same';
  const up = row.a > row.b;
  return up === row.higherIsWorse ? 'bad' : 'good';
}

function changeWords(delta: Delta, unit: string, money = false): string {
  if (delta.direction === 'same') return 'o‘zgarmagan';
  const abs = money
    ? formatMoneyShort(Math.abs(delta.diff))
    : `${fmtInt(Math.abs(delta.diff))} ${unit}`;
  const pct = delta.percent === null ? '' : ` (${percentWords(delta)})`;
  return `${abs} ${delta.direction === 'up' ? 'ko‘p' : 'kam'}${pct}`;
}

/** Bitta jumlali xulosa: hudud, asosiy son, zarar va eng o'zgargan usul/tuman. */
export function buildSummarySentence(input: {
  scopeLabel: string;
  entity: CompareEntity;
  count: Delta;
  loss: Delta | null;
  methods: MethodRow[];
  topRiser?: { name: string; diff: number } | null;
}): string {
  const { scopeLabel, entity, count, loss, methods, topRiser } = input;
  if (count.current === 0 && count.previous === 0) {
    return `${scopeLabel}: ikkala davrda ham ${ENTITY_LABEL[entity].toLowerCase()} yo‘q.`;
  }
  const parts: string[] = [];
  parts.push(
    count.direction === 'same'
      ? `${scopeLabel}: ${ENTITY_LABEL[entity].toLowerCase()} soni o‘zgarmagan (${count.current} ta)`
      : `${scopeLabel}: 1-davrda ${ENTITY_LABEL[entity].toLowerCase()} ${changeWords(count, 'ta')}`,
  );
  if (loss && (loss.current > 0 || loss.previous > 0)) {
    parts.push(
      loss.direction === 'same' ? 'zarar o‘zgarmagan' : `zarar ${changeWords(loss, '', true)}`,
    );
  }
  let sentence = parts.join(', ') + '.';
  const grown = methods
    .map((m) => ({ ...m, d: m.a - m.b }))
    .filter((m) => m.d > 0 && m.id !== UNSPECIFIED_METHOD)
    .sort((x, y) => y.d - x.d)[0];
  if (grown) sentence += ` Eng ko‘p o‘sgan usul — ${grown.name} (+${grown.d}).`;
  if (topRiser && topRiser.diff > 0) {
    sentence += ` Eng ko‘p o‘sgan tuman — ${topRiser.name} (+${topRiser.diff}).`;
  }
  return sentence;
}

export { computeDelta };
