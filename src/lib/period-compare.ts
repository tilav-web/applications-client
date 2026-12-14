/**
 * Davrlarni solishtirish (Dashboard): asosiy davr (A) va solishtiriladigan davr (B).
 *
 * Rejimlar:
 *  - previous  — oldingi teng davr (bugun↔kecha, hafta↔o'tgan hafta, oy↔o'tgan oy, yil↔o'tgan yil,
 *                maxsus oraliq↔undan oldingi teng uzunlikdagi oraliq);
 *  - last_year — o'tgan yilning aynan shu sanalari;
 *  - custom    — hodim o'zi tanlagan istalgan davr (kun/hafta/oy/yil/oraliq).
 *
 * "Teng kunlar" qoidasi: A davri hali tugamagan bo'lsa (masalan, joriy oyning 14-kuni),
 * A ham, B ham bugungi kungacha bo'lgan kunlar soni bilan cheklanadi (1–14 dekabr ↔ 1–14 noyabr),
 * aks holda yarim oyni to'liq oy bilan solishtirib, noto'g'ri "pasayish" ko'rsatilardi.
 */

import { formatLocalDateISO } from '@/lib/date';

export type CompareMode = 'previous' | 'last_year' | 'custom';

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface ResolvedComparison {
  /** A davri (kelajak kunlari kesilgan bo'lishi mumkin) */
  primary: DateRange;
  /** B davri */
  compare: DateRange;
  /** A kelajak kunlari sababli bugungacha qisqartirildimi */
  clippedToToday: boolean;
}

/** Davr turi: oyni oy bilan, yilni yil bilan "kalendar" bo'yicha siljitish uchun. */
export type PrimaryPeriodKind = 'today' | 'week' | 'month' | 'year' | 'custom' | 'all';

function parseISO(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + days);
  return formatLocalDateISO(d);
}

/** Ikki sana orasidagi kunlar soni (ikkala chekka ham kiradi). */
export function rangeLengthDays(range: DateRange): number {
  const ms = parseISO(range.endDate).getTime() - parseISO(range.startDate).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

/** Oy/yil bo'yicha siljitish; 31-mart − 1 oy = 28/29-fevral (oy oxiriga qisiladi). */
export function shiftMonthsISO(iso: string, months: number): string {
  const d = parseISO(iso);
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return formatLocalDateISO(target);
}

function isMonthEnd(iso: string): boolean {
  const d = parseISO(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getDate() === 1;
}

function shiftRangeMonths(range: DateRange, months: number): DateRange {
  const startDate = shiftMonthsISO(range.startDate, months);
  // To'liq oy (1-kundan oy oxirigacha) → maqsad oyning ham oxirigacha
  let endDate = shiftMonthsISO(range.endDate, months);
  if (isMonthEnd(range.endDate) && range.startDate.slice(8, 10) === '01') {
    const e = parseISO(endDate);
    endDate = formatLocalDateISO(new Date(e.getFullYear(), e.getMonth() + 1, 0));
  }
  return { startDate, endDate };
}

/**
 * A va B davrlarini hisoblaydi. `primary` bo'lmasa (Barchasi) — solishtirib bo'lmaydi → null.
 */
export function resolveComparison(options: {
  primary: Partial<DateRange> | null | undefined;
  kind: PrimaryPeriodKind;
  mode: CompareMode;
  customCompare?: Partial<DateRange> | null;
  today?: string;
}): ResolvedComparison | null {
  const { kind, mode } = options;
  const today = options.today ?? formatLocalDateISO();
  const p = options.primary;
  if (!p?.startDate || !p.endDate || kind === 'all') return null;

  // A ni bugungacha qisqartirish (kelajak kunlarida ma'lumot bo'lmaydi)
  let primary: DateRange = { startDate: p.startDate, endDate: p.endDate };
  let clippedToToday = false;
  if (primary.endDate > today && primary.startDate <= today) {
    primary = { startDate: primary.startDate, endDate: today };
    clippedToToday = true;
  }

  if (mode === 'custom') {
    const c = options.customCompare;
    if (!c?.startDate || !c.endDate) return null;
    return { primary, compare: { startDate: c.startDate, endDate: c.endDate }, clippedToToday };
  }

  if (mode === 'last_year') {
    return { primary, compare: shiftRangeMonths(primary, -12), clippedToToday };
  }

  // previous
  let compare: DateRange;
  if (kind === 'month') {
    compare = clippedToToday
      ? shiftRangeMonths(primary, -1)
      : shiftRangeMonths({ startDate: p.startDate, endDate: p.endDate }, -1);
  } else if (kind === 'year') {
    compare = shiftRangeMonths(primary, -12);
  } else if (kind === 'week') {
    compare = {
      startDate: addDaysISO(primary.startDate, -7),
      endDate: addDaysISO(primary.endDate, -7),
    };
  } else {
    // today / custom: undan oldingi teng uzunlikdagi oraliq
    const len = rangeLengthDays(primary);
    const endDate = addDaysISO(primary.startDate, -1);
    compare = { startDate: addDaysISO(endDate, -(len - 1)), endDate };
  }
  return { primary, compare, clippedToToday };
}

export interface Delta {
  current: number;
  previous: number;
  diff: number;
  /** Foiz o'zgarish; oldingi 0 bo'lsa — null ("yangi") */
  percent: number | null;
  direction: 'up' | 'down' | 'same';
}

export function computeDelta(current: number, previous: number): Delta {
  const c = Number.isFinite(current) ? current : 0;
  const p = Number.isFinite(previous) ? previous : 0;
  const diff = c - p;
  const percent = p === 0 ? (c === 0 ? 0 : null) : (diff / p) * 100;
  return {
    current: c,
    previous: p,
    diff,
    percent,
    direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same',
  };
}

export function formatPercent(delta: Delta): string {
  if (delta.percent === null) return 'yangi';
  if (delta.percent === 0) return '0%';
  const v = Math.abs(delta.percent);
  const s = v >= 100 ? v.toFixed(0) : v.toFixed(1).replace(/\.0$/, '');
  return `${delta.percent > 0 ? '+' : '−'}${s}%`;
}

export type CompareCategory = 'all' | 'fraud' | 'theft' | 'other';

export interface DistrictLike {
  name: string;
  count: number;
  totalLoss: number;
  crimeBreakdown?: { fraud: number; theft: number; other: number };
  crimeLoss?: { fraud: number; theft: number; other: number };
}

export interface DistrictComparisonRow {
  name: string;
  count: Delta;
  loss: Delta;
}

function normName(name: string): string {
  return name
    .toLowerCase()
    .replace(/['`‘’ʻʼ]/g, '')
    .trim();
}

function pick(
  d: DistrictLike | undefined,
  category: CompareCategory,
  field: 'count' | 'loss',
): number {
  if (!d) return 0;
  if (category === 'all') return Number(field === 'count' ? d.count : d.totalLoss) || 0;
  const src = field === 'count' ? d.crimeBreakdown : d.crimeLoss;
  return Number(src?.[category]) || 0;
}

/** Tumanlar bo'yicha A↔B qatorlari (ikkala davrdagi barcha tumanlar), o'zgarish kattaligi bo'yicha. */
export function buildDistrictComparison(
  primary: readonly DistrictLike[],
  compare: readonly DistrictLike[],
  category: CompareCategory = 'all',
): DistrictComparisonRow[] {
  const a = new Map(primary.map((d) => [normName(d.name), d]));
  const b = new Map(compare.map((d) => [normName(d.name), d]));
  const keys = new Set([...a.keys(), ...b.keys()]);
  const rows: DistrictComparisonRow[] = [];
  for (const k of keys) {
    const da = a.get(k);
    const db = b.get(k);
    rows.push({
      name: (da ?? db)!.name,
      count: computeDelta(pick(da, category, 'count'), pick(db, category, 'count')),
      loss: computeDelta(pick(da, category, 'loss'), pick(db, category, 'loss')),
    });
  }
  return rows.sort(
    (x, y) =>
      Math.abs(y.count.diff) - Math.abs(x.count.diff) ||
      y.count.current - x.count.current ||
      x.name.localeCompare(y.name),
  );
}

/** Jami: tumanlar yig'indisi + tumani ko'rsatilmaganlar (backend `total` bermasa). */
export function sumDistricts(
  districts: readonly DistrictLike[],
  category: CompareCategory = 'all',
  unassigned = 0,
): { count: number; loss: number } {
  let count = 0;
  let loss = 0;
  for (const d of districts) {
    count += pick(d, category, 'count');
    loss += pick(d, category, 'loss');
  }
  return { count: count + (category === 'all' ? unassigned : 0), loss };
}

export function formatRangeShort(range: DateRange): string {
  const f = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
  return range.startDate === range.endDate
    ? f(range.startDate)
    : `${f(range.startDate)} — ${f(range.endDate)}`;
}

const MONTHS_LOWER = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
] as const;

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Davrni odam o'qiydigan nomga aylantiradi:
 * "Bugun", "Kecha", "5-dekabr 2026", "Dekabr 2026", "1–14 dekabr 2026", "2025-yil",
 * "28-noyabr — 4-dekabr 2026".
 */
export function describeRange(range: DateRange, today: string = formatLocalDateISO()): string {
  const { startDate: s, endDate: e } = range;
  const sy = Number(s.slice(0, 4));
  const sm = Number(s.slice(5, 7)) - 1;
  const sd = Number(s.slice(8, 10));
  const ey = Number(e.slice(0, 4));
  const em = Number(e.slice(5, 7)) - 1;
  const ed = Number(e.slice(8, 10));

  if (s === e) {
    if (s === today) return 'Bugun';
    if (s === addDaysISO(today, -1)) return 'Kecha';
    return `${sd}-${MONTHS_LOWER[sm]} ${sy}`;
  }
  if (sy === ey && sm === 0 && sd === 1 && em === 11 && ed === 31) return `${sy}-yil`;
  if (sy === ey && sm === em) {
    if (sd === 1 && isMonthEnd(e)) return `${capitalize(MONTHS_LOWER[sm])} ${sy}`;
    return `${sd}–${ed} ${MONTHS_LOWER[sm]} ${sy}`;
  }
  if (sy === ey) {
    if (sd === 1 && isMonthEnd(e)) {
      return `${capitalize(MONTHS_LOWER[sm])} — ${MONTHS_LOWER[em]} ${sy}`;
    }
    return `${sd}-${MONTHS_LOWER[sm]} — ${ed}-${MONTHS_LOWER[em]} ${sy}`;
  }
  return `${sd}-${MONTHS_LOWER[sm]} ${sy} — ${ed}-${MONTHS_LOWER[em]} ${ey}`;
}

/** "2 ta ko'p (+14.3%)" / "3 ta kam (−20%)" / "o'zgarmagan" */
export function describeChange(delta: Delta, unit = 'ta'): string {
  if (delta.direction === 'same') return 'o‘zgarmagan';
  const abs = Math.abs(delta.diff).toLocaleString('uz-UZ');
  const word = delta.direction === 'up' ? 'ko‘p' : 'kam';
  const pct = delta.percent === null ? 'yangi' : formatPercent(delta);
  return `${abs} ${unit} ${word} (${pct})`;
}
