/**
 * Taqdimot (rahbar rejimi) sahnalari — sof hisoblar.
 * Har sahna tanlangan davrni undan oldingi teng davr bilan solishtiradi va
 * chapdagi katta raqam, izoh, o'ngdagi ro'yxat hamda xaritadagi tuman qiymatlarini beradi.
 *
 * `district` berilsa (xaritadan tanlangan tuman) — raqamlar va izohlar shu tuman bo'yicha,
 * ro'yxatlar esa viloyat reytingi bo'lib qoladi va tumanning o'rni ajratib ko'rsatiladi.
 */

import {
  buildMethodRows,
  type CompareStatsSet,
  findDistrict,
  fmtInt,
  formatMoneyShort,
  normName,
  percentWords,
  rankOf,
  reportRowFor,
  totalsFor,
} from '@/components/comparison/comparison-utils';
import type { DistrictReportResponse } from '@/lib/api/applications';
import type { ArticleStat, OutcomeStat } from '@/lib/api/criminal-cases';
import {
  buildDistrictComparison,
  computeDelta,
  type DateRange,
  type DistrictComparisonRow,
} from '@/lib/period-compare';

/** Sahnalar tartibi (buildScenes shu tartibda qaytaradi) */
export const SCENE_KEYS = [
  'apps',
  'repeat',
  'cases',
  'outcomes',
  'districts',
  'loss',
  'methods',
  'result',
  'victims',
] as const;
export type SceneKey = (typeof SCENE_KEYS)[number];
export type SceneTone = 'good' | 'bad' | 'same';
export type ValueFormat = 'count' | 'money' | 'percent';

export interface SceneListItem {
  label: string;
  value: string;
  /** Chiziq uzunligi 0–100; null — chiziqsiz */
  bar: number | null;
  rank?: number;
  hot?: boolean;
  /** Chiziq rangi (berilmasa — oddiy / eng kattasi qizil) */
  color?: string;
  /** Oldingi davrga nisbatan o'zgarish ("+4", "−2") */
  delta?: { text: string; tone: SceneTone };
  /** Ikonka nomi (kasb toifalari) */
  icon?: string | null;
}

/** Xarita ostidagi katta kartochka (eng ko'p toifalar) */
export interface SceneTile {
  label: string;
  value: string;
  /** Jami ichidagi ulush, % */
  share: number;
  icon: string | null;
  rank: number;
  hot: boolean;
  delta?: { text: string; tone: SceneTone };
}

/** Xarita ostida ko'rsatiladigan kartochkalar soni */
export const SCENE_TILE_LIMIT = 8;

/** Mahalla kesimi (map-stats `byNeighborhood`) */
export interface MahallaStat {
  id: string;
  name: string;
  district_id: string;
  district_name: string | null;
  count: number;
}

/** Kasb toifasi × tuman (map-stats `byOccupation`) */
export interface OccupationStat {
  name: string;
  /** Toifa ikonkasi (lucide nomi) */
  icon?: string | null;
  district_id: string | null;
  count: number;
}

export type VictimGender = 'male' | 'female';
export type VictimAge = '0-15' | '16-17' | '18-29' | '30-59' | '60+';

/** Jabrlanuvchi jinsi × yosh guruhi × tuman (map-stats `byVictim`) */
export interface VictimStat {
  district_id: string | null;
  gender: VictimGender | null;
  age: VictimAge | null;
  count: number;
}

/** Targ'ibot holati × kanal × tuman (map-stats `byAwareness`) */
export interface AwarenessStat {
  district_id: string | null;
  /** null — ko'rsatilmagan */
  informed: boolean | null;
  channel: string | null;
  count: number;
}

/** Targ'ibot qilingan / qilinmagan (ulushlar — holati ma'lum bo'lganlari ichida) */
export interface AwarenessSummary {
  informed: number;
  informedShare: number;
  notInformed: number;
  notInformedShare: number;
  unknown: number;
  /** Targ'ibot qilinganlar kanallar bo'yicha, ko'pi birinchi */
  channels: Array<{ label: string; count: number }>;
}

/** Yosh guruhlari kesishmaydi: 18 yosh — "18–29", 30 yosh — "30–59", 60 yosh — "60+" */
export const VICTIM_AGES: ReadonlyArray<{ key: VictimAge; label: string }> = [
  { key: '0-15', label: '15 yoshgacha' },
  { key: '16-17', label: '16–17 yosh' },
  { key: '18-29', label: '18–29 yosh' },
  { key: '30-59', label: '30–59 yosh' },
  { key: '60+', label: '60 yosh va katta' },
];

/** "Jabrlanuvchilar" sahnasining jins va yosh bloklari (ulushlar — ma'lum bo'lganlari ichida) */
export interface VictimSummary {
  genders: Array<{
    key: VictimGender;
    label: string;
    count: number;
    share: number;
    delta: { text: string; tone: SceneTone };
  }>;
  genderUnknown: number;
  ages: Array<{
    key: VictimAge;
    label: string;
    count: number;
    share: number;
    male: number;
    female: number;
  }>;
  ageUnknown: number;
  occupationUnknown: number;
  awareness?: AwarenessSummary;
}

/** Jinoyat ishlari statusi va uning ichidagi tergov natijalari (ko'pi birinchi) */
export interface OutcomeGroup {
  label: string;
  count: number;
  /** Jami ishlar ichidagi ulush, % */
  share: number;
  /** `article` — JPK moddasi, `label` — natijaning mazmuni */
  results: Array<{ label: string; article: string | null; count: number; isEmpty: boolean }>;
}

/** Fuqaroning kasb toifasi kiritilmagan murojaatlar guruhi (server shu nom bilan qaytaradi) */
export const UNSPECIFIED_OCCUPATION = 'Ko‘rsatilmagan';

export interface MapValue {
  /** Bazadagi tuman nomi */
  name: string;
  value: number;
  /** Xaritadagi yorliqda ko'rinadigan qiymat */
  label: string;
}

export interface Scene {
  key: SceneKey;
  /** Pastki tugmadagi qisqa nom */
  tab: string;
  title: string;
  /** Katta raqam (yoki `big` matn) */
  value?: { n: number; format: ValueFormat };
  big?: string;
  note: string;
  tone: SceneTone;
  listTitle: string;
  list: SceneListItem[];
  /** Ro'yxat to'liq (barcha hududlar) — ekranga sig'masa aylantiriladi */
  scroll?: boolean;
  /** Qisqa nomli uzun ro'yxat ikki ustunda — tumanlar aylantirmasdan bir ekranga sig'adi */
  twoColumns?: boolean;
  /**
   * Xarita rang shkalasi: 'risk' (standart) — ko'p bo'lsa qizil (dashboard kabi);
   * 'rate' — foiz ko'rsatkichi, yuqori bo'lsa yashil (`rateColor`).
   */
  scale?: 'risk' | 'rate';
  /** Xarita ostidagi kartochkalar (eng ko'plari); qolganlari `list` da */
  tiles?: SceneTile[];
  /** Jins va yosh bloklari (faqat "Jabrlanuvchilar" sahnasi) */
  victims?: VictimSummary;
  /** Status va tergov natijasi bloklari (faqat "Ishlar holati" sahnasi) */
  outcomes?: OutcomeGroup[];
  map: ReadonlyMap<string, MapValue>;
  /** Xaritada ajratib ko'rsatiladigan tuman */
  highlight?: string | null;
  /** "Batafsil" — tizimdagi tegishli sahifa */
  link: string;
}

/**
 * Hal qilinganlik kabi "ko'p bo'lsa yaxshi" foiz uchun rang:
 * 60% va undan yuqori — yashil, 30–60% — sariq, undan past — qizil (xarita xavf shkalasi ranglari).
 */
export function rateColor(rate: number): string {
  if (rate >= 60) return '#10b981';
  if (rate >= 30) return '#eab308';
  return '#dc2626';
}

export type PeriodPreset = 'day' | 'week' | 'month' | 'year';

export interface SceneInput {
  preset: PeriodPreset;
  primary: DateRange;
  compare: DateRange;
  a: CompareStatsSet;
  b: CompareStatsSet;
  reportA?: DistrictReportResponse;
  reportB?: DistrictReportResponse;
  /** Xaritadan tanlangan tuman (bazadagi nomi); null — butun hudud */
  district?: string | null;
  /** Mahallalar kesimi — tuman tanlanganda "Tumanlar" sahnasi mahallalarni ko'rsatadi */
  mahallasA?: readonly MahallaStat[];
  mahallasB?: readonly MahallaStat[];
  /** Kasb toifalari kesimi — tuman tanlansa shu tuman bo'yicha yig'iladi */
  occupationsA?: readonly OccupationStat[];
  occupationsB?: readonly OccupationStat[];
  /** Jabrlanuvchilarning jinsi va yoshi */
  victimsA?: readonly VictimStat[];
  victimsB?: readonly VictimStat[];
  /** Jabrlanuvchilar bilan targ'ibot o'tkazilganligi */
  awarenessA?: readonly AwarenessStat[];
  /** Qo'zg'atilgan jinoyat ishlarining modda kesimi */
  articlesA?: readonly ArticleStat[];
  articlesB?: readonly ArticleStat[];
  /** Qo'zg'atilgan ishlarning statusi va tergov natijasi */
  outcomesA?: readonly OutcomeStat[];
}

const MONTHS = [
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
];

/** "Bugun", "Shu hafta", "Dekabr oyida", "2026-yilda" */
export function periodWords(preset: PeriodPreset, primary: DateRange): string {
  if (preset === 'day') return 'Bugun';
  if (preset === 'week') return 'Shu hafta';
  const [y, m] = primary.startDate.split('-').map(Number);
  if (preset === 'month') {
    const name = MONTHS[(m || 1) - 1];
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} oyida`;
  }
  return `${y}-yilda`;
}

/** Solishtirish davrining nomi: "kechagidan", "o'tgan haftadan", … */
const PREV_WORDS: Record<PeriodPreset, string> = {
  day: 'Kechagidan',
  week: 'O‘tgan haftadan',
  month: 'O‘tgan oyning shu kunlaridan',
  year: 'O‘tgan yilning shu davridan',
};

export function formatValue(n: number, format: ValueFormat): string {
  if (format === 'money') return formatMoneyShort(n);
  if (format === 'percent') return `${Math.round(n)}%`;
  return fmtInt(n);
}

function changeNote(preset: PeriodPreset, current: number, previous: number, money = false) {
  const d = computeDelta(current, previous);
  if (d.direction === 'same')
    return { text: `${PREV_WORDS[preset]} o‘zgarmadi.`, dir: d.direction };
  const abs = money
    ? `${formatMoneyShort(Math.abs(d.diff))} so‘m`
    : `${fmtInt(Math.abs(d.diff))} ta`;
  const pct = d.percent === null ? '' : ` (${percentWords(d)})`;
  return {
    text: `${PREV_WORDS[preset]} ${abs} ${d.direction === 'up' ? 'ko‘p' : 'kam'}${pct}.`,
    dir: d.direction,
  };
}

const toneOf = (dir: 'up' | 'down' | 'same', upIsBad = true): SceneTone =>
  dir === 'same' ? 'same' : (dir === 'up') === upIsBad ? 'bad' : 'good';

function mapFrom(
  rows: ReadonlyArray<{ name: string; value: number }>,
  format: ValueFormat,
): Map<string, MapValue> {
  const m = new Map<string, MapValue>();
  for (const r of rows) {
    m.set(normName(r.name), { name: r.name, value: r.value, label: formatValue(r.value, format) });
  }
  return m;
}

/**
 * Eng katta `limit` ta hudud. `selected` berilsa — u ajratiladi (hot) va reytingga
 * kirmasa, o'z o'rni bilan oxiriga qo'shiladi.
 */
function topList(
  rows: ReadonlyArray<{ name: string; value: number }>,
  format: ValueFormat,
  limit = 5,
  selected: string | null = null,
): SceneListItem[] {
  const sorted = [...rows].filter((r) => r.value > 0).sort((x, y) => y.value - x.value);
  const sel = selected ? normName(selected) : null;
  const picked = sorted.slice(0, limit).map((r, i) => ({ r, rank: i + 1 }));
  if (sel && !picked.some((p) => normName(p.r.name) === sel)) {
    const i = sorted.findIndex((r) => normName(r.name) === sel);
    if (i >= 0) picked.push({ r: sorted[i], rank: i + 1 });
  }
  const max = sorted[0]?.value || 1;
  return picked.map(({ r, rank }) => ({
    label: r.name,
    value: formatValue(r.value, format),
    bar: (r.value / max) * 100,
    rank,
    hot: sel ? normName(r.name) === sel : rank === 1,
  }));
}

/** Oldingi davrga nisbatan farq: "+4" (yomon), "−2" (yaxshi), "0" */
function deltaOf(diff: number): { text: string; tone: SceneTone } {
  if (diff > 0) return { text: `+${fmtInt(diff)}`, tone: 'bad' };
  if (diff < 0) return { text: `−${fmtInt(-diff)}`, tone: 'good' };
  return { text: '0', tone: 'same' };
}

const shareOf = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

function victimSummary(
  a: readonly VictimStat[],
  b: readonly VictimStat[],
): Omit<VictimSummary, 'occupationUnknown' | 'awareness'> {
  const sum = (list: readonly VictimStat[], match: (v: VictimStat) => boolean) =>
    list.reduce((n, v) => (match(v) ? n + v.count : n), 0);
  const genderKnown = sum(a, (v) => v.gender !== null);
  const ageKnown = sum(a, (v) => v.age !== null);
  return {
    genders: (['male', 'female'] as const).map((key) => {
      const count = sum(a, (v) => v.gender === key);
      return {
        key,
        label: key === 'male' ? 'Erkaklar' : 'Ayollar',
        count,
        share: shareOf(count, genderKnown),
        delta: deltaOf(count - sum(b, (v) => v.gender === key)),
      };
    }),
    genderUnknown: sum(a, (v) => v.gender === null),
    ages: VICTIM_AGES.map(({ key, label }) => {
      const count = sum(a, (v) => v.age === key);
      return {
        key,
        label,
        count,
        share: shareOf(count, ageKnown),
        male: sum(a, (v) => v.age === key && v.gender === 'male'),
        female: sum(a, (v) => v.age === key && v.gender === 'female'),
      };
    }),
    ageUnknown: sum(a, (v) => v.age === null),
  };
}

/**
 * "JPKning 364-moddasi 1-qismi 1-bandi (ayblanuvchi nomalum)" ->
 * mazmuni "Ayblanuvchi noma’lum", moddasi "JPK 364-modda 1-qism 1-band".
 */
export function parseCaseResult(raw: string | null): { label: string; article: string | null } {
  if (!raw) return { label: 'Natija kiritilmagan', article: null };
  const match = /^(.*?)\s*\(([^()]{4,})\)\s*$/.exec(raw);
  // "381 (12 prim) -moddasi": qavsdagi raqam izoh emas, u moddaning qismi
  if (!match || /^\d/.test(match[2])) return { label: raw, article: null };
  const reason = match[2].replace(/noma['’]?lum/gi, 'noma’lum').trim();
  const article = match[1]
    .replace(/JPKning/i, 'JPK')
    .replace(/\(12 prim\)\s*/i, '-12 ')
    .replace(/\s+-/g, '-')
    .replace(/-12 -?/, '-12-')
    .replace(/(modda|qism|band)[a-z]*/gi, (_, w: string) => w.toLowerCase())
    .trim();
  return { label: reason.charAt(0).toUpperCase() + reason.slice(1), article: article || null };
}

/** Bazadagi to'g'ri apostrof ekranda ‘ bilan ko'rsatiladi */
const prettyText = (text: string): string => text.replace(/([oOgG])'/g, '$1‘').replace(/'/g, '’');

function outcomeGroups(list: readonly OutcomeStat[]): OutcomeGroup[] {
  const groups = new Map<
    string,
    {
      status: string | null;
      count: number;
      results: Map<string, { raw: string | null; n: number }>;
    }
  >();
  let total = 0;
  for (const o of list) {
    total += o.count;
    const key = (o.status ?? '').toLowerCase();
    const group = groups.get(key) ?? { status: o.status, count: 0, results: new Map() };
    group.count += o.count;
    const resultKey = (o.result ?? '').toLowerCase();
    const result = group.results.get(resultKey) ?? { raw: o.result, n: 0 };
    result.n += o.count;
    group.results.set(resultKey, result);
    groups.set(key, group);
  }
  return [...groups.values()]
    .sort((x, y) => y.count - x.count)
    .map((g) => ({
      label: g.status ? prettyText(g.status) : 'Status kiritilmagan',
      count: g.count,
      share: shareOf(g.count, total),
      // Statussiz ishda natija ham bo'lmasa, ostidagi qator takror bo'lardi
      results: [...g.results.values()]
        .filter((r) => g.status || r.raw)
        .sort((x, y) => y.n - x.n)
        .map((r) => ({
          ...parseCaseResult(r.raw && prettyText(r.raw)),
          count: r.n,
          isEmpty: !r.raw,
        })),
    }));
}

/** Tergov natijalari status'dan qat'i nazar: "JPK 364-modda 1-qism 1-band" -> soni */
function outcomeResults(list: readonly OutcomeStat[]): Array<{ name: string; value: number }> {
  const counts = new Map<string, number>();
  for (const o of list) {
    const result = parseCaseResult(o.result && prettyText(o.result));
    const name = result.article ?? result.label;
    counts.set(name, (counts.get(name) ?? 0) + o.count);
  }
  return [...counts].map(([name, value]) => ({ name, value }));
}

function awarenessSummary(list: readonly AwarenessStat[]): AwarenessSummary {
  let informed = 0;
  let notInformed = 0;
  let unknown = 0;
  const channels = new Map<string, number>();
  for (const r of list) {
    if (r.informed === null) unknown += r.count;
    else if (!r.informed) notInformed += r.count;
    else {
      informed += r.count;
      const label = r.channel ?? 'Boshqa';
      channels.set(label, (channels.get(label) ?? 0) + r.count);
    }
  }
  const informedShare = shareOf(informed, informed + notInformed);
  return {
    informed,
    informedShare,
    notInformed,
    notInformedShare: informed + notInformed ? 100 - informedShare : 0,
    unknown,
    channels: Array.from(channels, ([label, count]) => ({ label, count })).sort(
      (x, y) => y.count - x.count || x.label.localeCompare(y.label),
    ),
  };
}

/**
 * Barcha hududlar (tuman yoki mahalla) soni bo'yicha, oldingi davrga nisbatan o'zgarishi bilan.
 * Ikkala davrda ham nol bo'lganlari tashlab yuboriladi.
 */
function fullList(
  a: ReadonlyArray<{ name: string; count: number }>,
  b: ReadonlyArray<{ name: string; count: number }>,
): { list: SceneListItem[]; rows: DistrictComparisonRow[] } {
  const withLoss = (l: typeof a) => l.map((r) => ({ name: r.name, count: r.count, totalLoss: 0 }));
  const rows = buildDistrictComparison(withLoss(a), withLoss(b))
    .filter((r) => r.count.current > 0 || r.count.previous > 0)
    .sort((x, y) => y.count.current - x.count.current || x.name.localeCompare(y.name));
  const max = rows[0]?.count.current || 1;
  const list = rows.map((r, i) => ({
    label: r.name,
    value: fmtInt(r.count.current),
    bar: (r.count.current / max) * 100,
    rank: i + 1,
    hot: i === 0 && r.count.current > 0,
    delta: deltaOf(r.count.diff),
  }));
  return { list, rows };
}

/** "Eng ko'p o'sgan: Koson t. (+4). Eng yaxshi natija: Qarshi sh., 14 ta kam." */
function growthNote(rows: readonly DistrictComparisonRow[]): string {
  const worst = [...rows].sort((x, y) => y.count.diff - x.count.diff)[0];
  const best = [...rows].sort((x, y) => x.count.diff - y.count.diff)[0];
  const parts: string[] = [];
  if (worst && worst.count.diff > 0)
    parts.push(`Eng ko‘p o‘sgan: ${worst.name} (+${fmtInt(worst.count.diff)}).`);
  if (best && best.count.diff < 0)
    parts.push(`Eng yaxshi natija: ${best.name}, ${fmtInt(-best.count.diff)} ta kam.`);
  return parts.join(' ');
}

/** Tuman bo'yicha bitta usulning soni (district-report: methodCounts[crimeId][methodId]) */
function methodCountOf(
  row: DistrictReportResponse['rows'][number] | undefined,
  methodId: string,
): number {
  let n = 0;
  for (const byMethod of Object.values(row?.methodCounts ?? {}))
    n += Number(byMethod?.[methodId]) || 0;
  return n;
}

function listLink(path: string, range: DateRange, extra?: Record<string, string>): string {
  const q = new URLSearchParams({ date_from: range.startDate, date_to: range.endDate, ...extra });
  return `${path}?${q.toString()}`;
}

export function buildScenes(input: SceneInput): Scene[] {
  const { preset, primary, a, b, reportA, reportB } = input;
  const sel = input.district || null;
  const when = periodWords(preset, primary);
  const appsA = a.applications?.byDistrict ?? [];
  const appsB = b.applications?.byDistrict ?? [];
  const totA = totalsFor(a.applications, 'all', sel);
  const totB = totalsFor(b.applications, 'all', sel);
  const countRows = appsA.map((d) => ({ name: d.name, value: Number(d.count) || 0 }));
  const countMap = mapFrom(countRows, 'count');
  const methods = buildMethodRows(reportA, reportB, sel, 8);
  const selId = sel ? findDistrict(appsA, sel)?.id : undefined;
  const appsLink = listLink('/applications', primary, selId ? { district_id: selId } : undefined);
  const rowA = reportRowFor(reportA, sel);
  const rowB = reportRowFor(reportB, sel);
  const scenes: Scene[] = [];

  // 1. Murojaatlar
  {
    const c = changeNote(preset, totA.count, totB.count);
    const top = methods.filter((m) => m.a > 0).slice(0, 5);
    const max = top[0]?.a || 1;
    scenes.push({
      key: 'apps',
      tab: 'Murojaatlar',
      title: `${when} tushgan murojaatlar`,
      value: { n: totA.count, format: 'count' },
      note: totA.count === 0 && totB.count === 0 ? 'Bu davrda murojaat tushmadi.' : c.text,
      tone: toneOf(c.dir),
      listTitle: 'Usullar',
      list: top.map((m) => ({ label: m.name, value: fmtInt(m.a), bar: (m.a / max) * 100 })),
      map: countMap,
      link: appsLink,
    });
  }

  // 2. Takroriy murojaatlar — avval ham murojaat qilgan fuqarolar
  {
    const nA = rowA?.repeatCount ?? 0;
    const nB = rowB?.repeatCount ?? 0;
    const total = rowA?.totalCount ?? 0;
    const c = changeNote(preset, nA, nB);
    const rows = (reportA?.rows ?? []).map((r) => ({
      name: r.districtName,
      value: r.repeatCount ?? 0,
    }));
    scenes.push({
      key: 'repeat',
      tab: 'Takroriylar',
      title: 'Takroriy murojaatlar',
      value: { n: nA, format: 'count' },
      note:
        nA === 0 && nB === 0
          ? 'Takroriy murojaat qayd etilmagan.'
          : `${total ? `${fmtInt(total)} ta murojaatdan ${Math.round((nA / total) * 100)}%. ` : ''}${c.text}`,
      tone: nA === 0 ? 'good' : toneOf(c.dir),
      listTitle: 'Eng ko‘p takroriy murojaat',
      list: topList(rows, 'count', 5, sel),
      map: mapFrom(rows, 'count'),
      link: listLink('/applications', primary, {
        repeat_type: 'REPEAT',
        ...(selId ? { district_id: selId } : {}),
      }),
    });
  }

  // 3. Jinoyat ishlari
  {
    const ccA = totalsFor(a.criminal_cases, 'all', sel).count;
    const ccB = totalsFor(b.criminal_cases, 'all', sel).count;
    const dcA = totalsFor(a.detected_crimes, 'all', sel).count;
    const c = changeNote(preset, ccA, ccB);
    const rows = (a.criminal_cases?.byDistrict ?? []).map((d) => ({
      name: d.name,
      value: Number(d.count) || 0,
    }));
    // Chapda — moddalar; tumanlar kesimi xaritaning o'zida ko'rinadi
    const ccDistrictId = sel ? findDistrict(a.criminal_cases?.byDistrict, sel)?.id : undefined;
    const byArticle = (stats: readonly ArticleStat[] | undefined) => {
      const m = new Map<string, number>();
      for (const x of stats ?? [])
        if (!sel || (ccDistrictId && x.district_id === ccDistrictId))
          m.set(x.article, (m.get(x.article) ?? 0) + x.count);
      return [...m].map(([name, count]) => ({ name, count }));
    };
    scenes.push({
      key: 'cases',
      tab: 'Jinoyatlar',
      title: 'Qo‘zg‘atilgan jinoyat ishlari',
      value: { n: ccA, format: 'count' },
      note: `${ccA === 0 && ccB === 0 ? 'Bu davrda jinoyat ishi qo‘zg‘atilmadi.' : c.text} Aniqlangan jinoyatlar: ${fmtInt(dcA)} ta.`,
      tone: toneOf(c.dir),
      listTitle: 'Moddalar kesimida',
      list: fullList(byArticle(input.articlesA), byArticle(input.articlesB)).list,
      scroll: true,
      map: mapFrom(rows, 'count'),
      link: listLink('/criminal-cases', primary, selId ? { district_id: selId } : undefined),
    });
  }

  // 4. Jinoyat ishlari holati — kartochka statusi va tergov natijasi
  {
    const total = totalsFor(a.criminal_cases, 'all', sel).count;
    const ccDistrictId = sel ? findDistrict(a.criminal_cases?.byDistrict, sel)?.id : undefined;
    const stats = (input.outcomesA ?? []).filter(
      (o) => !sel || (ccDistrictId !== undefined && o.district_id === ccDistrictId),
    );
    const groups = outcomeGroups(stats);
    scenes.push({
      key: 'outcomes',
      tab: 'Ishlar holati',
      title: 'Jinoyat ishlari holati',
      note:
        total === 0
          ? 'Bu davrda jinoyat ishi qo‘zg‘atilmadi.'
          : `${when} qo‘zg‘atilgan ishlar.${
              groups[0] ? ` Eng ko‘p: ${groups[0].label} (${groups[0].share}%).` : ''
            }`,
      tone: 'same',
      value: { n: total, format: 'count' },
      listTitle: 'Tergov natijasi bo‘yicha',
      list: topList(outcomeResults(stats), 'count').map((x) => ({ ...x, hot: false })),
      outcomes: groups,
      map: mapFrom(
        (a.criminal_cases?.byDistrict ?? []).map((d) => ({
          name: d.name,
          value: Number(d.count) || 0,
        })),
        'count',
      ),
      link: listLink('/criminal-cases', primary, selId ? { district_id: selId } : undefined),
    });
  }

  // 5. Tumanlar — barcha tumanlar ro'yxati (tuman tanlansa — uning mahallalari)
  if (sel) {
    const place = rankOf(a.applications, 'all', sel);
    const key = normName(sel);
    const inDistrict = (m: MahallaStat) =>
      selId ? m.district_id === selId : normName(m.district_name ?? '') === key;
    const { list, rows } = fullList(
      (input.mahallasA ?? []).filter(inDistrict),
      (input.mahallasB ?? []).filter(inDistrict),
    );
    const active = rows.filter((r) => r.count.current > 0).length;
    const top = rows[0];
    scenes.push({
      key: 'districts',
      tab: 'Mahallalar',
      title: 'Mahallalar bo‘yicha murojaatlar',
      big: top && top.count.current > 0 ? top.name : 'Murojaat yo‘q',
      note: [
        active
          ? `${fmtInt(active)} ta mahallada murojaat bor.`
          : 'Bu davrda mahallalardan murojaat yo‘q.',
        place ? `Tuman viloyatda ${place.rank}-o‘rinda (${fmtInt(place.of)} ta hududdan).` : '',
        growthNote(rows),
      ]
        .filter(Boolean)
        .join(' '),
      tone: active ? 'bad' : 'good',
      listTitle: `${sel} mahallalari`,
      list,
      scroll: true,
      twoColumns: list.length > 8,
      map: countMap,
      link: appsLink,
    });
  } else {
    const { list, rows } = fullList(
      appsA.map((d) => ({ name: d.name, count: Number(d.count) || 0 })),
      appsB.map((d) => ({ name: d.name, count: Number(d.count) || 0 })),
    );
    const top = rows[0];
    const has = Boolean(top && top.count.current > 0);
    const districtId = has ? findDistrict(appsA, top.name)?.id : undefined;
    scenes.push({
      key: 'districts',
      tab: 'Tumanlar',
      title: 'Tumanlar bo‘yicha murojaatlar',
      big: has ? top.name : 'Murojaat yo‘q',
      note: has
        ? `Eng ko‘p murojaat: ${fmtInt(top.count.current)} ta. ${growthNote(rows)}`.trim()
        : 'Bu davrda murojaat tushmadi.',
      tone: rows.some((r) => r.count.diff > 0) ? 'bad' : 'good',
      listTitle: 'Barcha tumanlar',
      list,
      scroll: true,
      twoColumns: list.length > 8,
      map: countMap,
      highlight: has ? top.name : null,
      link: districtId ? listLink('/applications', primary, { district_id: districtId }) : appsLink,
    });
  }

  // 6. Zarar
  {
    const c = changeNote(preset, totA.loss, totB.loss, true);
    const rows = appsA.map((d) => ({ name: d.name, value: Number(d.totalLoss) || 0 }));
    scenes.push({
      key: 'loss',
      tab: 'Zarar',
      title: `${when} yetkazilgan zarar, so‘m`,
      value: { n: totA.loss, format: 'money' },
      note: totA.loss === 0 && totB.loss === 0 ? 'Zarar qayd etilmagan.' : c.text,
      tone: toneOf(c.dir),
      listTitle: 'Eng katta zarar',
      list: topList(rows, 'money', 5, sel),
      map: mapFrom(rows, 'money'),
      link: '/reports',
    });
  }

  // 7. Usullar — eng ko'p ishlatilgan
  {
    const top = [...methods].sort((x, y) => y.a - x.a)[0];
    const rows = top
      ? (reportA?.rows ?? []).map((r) => ({
          name: r.districtName,
          value: methodCountOf(r, top.id),
        }))
      : [];
    const list = methods.filter((m) => m.a > 0).slice(0, 6);
    const max = list[0]?.a || 1;
    scenes.push({
      key: 'methods',
      tab: 'Usullar',
      title: 'Eng ko‘p ishlatilgan usul',
      big: top && top.a > 0 ? top.name : 'Ma’lumot yo‘q',
      note:
        top && top.a > 0
          ? `${when}: ${fmtInt(top.a)} ta, oldingi davrda ${fmtInt(top.b)} ta edi.`
          : 'Bu davrda usul ko‘rsatilgan murojaat yo‘q.',
      tone: top && top.a > 0 ? toneOf(computeDelta(top.a, top.b).direction) : 'same',
      listTitle: 'Barcha usullar',
      list: list.map((m) => ({ label: m.name, value: fmtInt(m.a), bar: (m.a / max) * 100 })),
      map: mapFrom(rows, 'count'),
      link: appsLink,
    });
  }

  // 8. Natija — hal qilingan murojaatlar ulushi
  {
    const rA = rowA?.resolutionRate ?? 0;
    const rB = rowB?.resolutionRate ?? 0;
    const total = rowA?.totalCount || totA.count;
    const resolved = rowA?.resolvedCount ?? Math.round((rA / 100) * total);
    const diff = Math.round(rA) - Math.round(rB);
    const rows = (reportA?.rows ?? [])
      .filter((r) => r.totalCount > 0)
      .map((r) => ({ name: r.districtName, value: r.resolutionRate }));
    scenes.push({
      key: 'result',
      tab: 'Natija',
      title: 'Hal qilingan murojaatlar',
      value: { n: rA, format: 'percent' },
      note:
        total === 0 && rA === 0
          ? 'Bu davrda murojaat yo‘q.'
          : `${fmtInt(total)} ta murojaatdan ${fmtInt(resolved)} tasi hal qilingan.${
              diff
                ? ` Oldingi davrdan ${Math.abs(diff)} foiz punkt ${diff > 0 ? 'yuqori' : 'past'}.`
                : ''
            }`,
      tone: diff === 0 ? 'same' : diff > 0 ? 'good' : 'bad',
      listTitle: 'Eng yaxshi hududlar',
      list: topList(rows, 'percent', 5, sel).map((item) => ({
        ...item,
        color: rateColor(rows.find((r) => r.name === item.label)?.value ?? 0),
      })),
      map: mapFrom(rows, 'percent'),
      scale: 'rate',
      link: '/reports',
    });
  }

  // 9. Jabrlanuvchilar — jinsi, yoshi va kasb toifasi (tuman tanlansa — shu tuman bo'yicha)
  {
    const inScope = (o: { district_id: string | null }) =>
      !sel || (selId ? o.district_id === selId : false);
    const sum = (list: readonly OccupationStat[] | undefined) => {
      const m = new Map<string, number>();
      for (const o of list ?? []) if (inScope(o)) m.set(o.name, (m.get(o.name) ?? 0) + o.count);
      return [...m].map(([name, count]) => ({ name, count }));
    };
    const { rows } = fullList(sum(input.occupationsA), sum(input.occupationsB));
    // "Ko'rsatilmagan" toifa emas — soni alohida yoziladi
    const known = rows.filter((r) => r.name !== UNSPECIFIED_OCCUPATION && r.count.current > 0);
    const occupationUnknown =
      rows.find((r) => r.name === UNSPECIFIED_OCCUPATION)?.count.current ?? 0;
    const knownTotal = known.reduce((n, r) => n + r.count.current, 0);
    const iconOf = new Map<string, string>();
    for (const o of [...(input.occupationsA ?? []), ...(input.occupationsB ?? [])])
      if (o.icon && !iconOf.has(o.name)) iconOf.set(o.name, o.icon);
    // Hammasi sig'masa — oxirgi kartochka qolganlarining yig'indisi
    const shown = known.length > SCENE_TILE_LIMIT ? known.slice(0, SCENE_TILE_LIMIT - 1) : known;
    const rest = known.slice(shown.length);
    const tiles: SceneTile[] = shown.map((r, i) => ({
      label: r.name,
      value: fmtInt(r.count.current),
      share: shareOf(r.count.current, knownTotal),
      icon: iconOf.get(r.name) ?? null,
      rank: i + 1,
      hot: i === 0,
      delta: deltaOf(r.count.diff),
    }));
    if (rest.length) {
      const n = rest.reduce((x, r) => x + r.count.current, 0);
      tiles.push({
        label: `Boshqa ${rest.length} ta toifa`,
        value: fmtInt(n),
        share: shareOf(n, knownTotal),
        icon: null,
        rank: shown.length + 1,
        hot: false,
        delta: deltaOf(rest.reduce((x, r) => x + r.count.diff, 0)),
      });
    }
    const victims: VictimSummary = {
      ...victimSummary(
        (input.victimsA ?? []).filter(inScope),
        (input.victimsB ?? []).filter(inScope),
      ),
      occupationUnknown,
      awareness: input.awarenessA && awarenessSummary(input.awarenessA.filter(inScope)),
    };
    const topAge = [...victims.ages].sort((x, y) => y.count - x.count)[0];
    const leaders = [
      topAge.count > 0 ? `${topAge.label} (${topAge.share}%)` : '',
      tiles[0] ? `${tiles[0].label} (${tiles[0].share}%)` : '',
    ].filter(Boolean);
    scenes.push({
      key: 'victims',
      tab: 'Jabrlanuvchilar',
      title: 'Jabrlanuvchilar',
      note:
        totA.count === 0
          ? 'Bu davrda murojaat yo‘q.'
          : [
              `${when}: ${fmtInt(totA.count)} ta murojaat.`,
              leaders.length ? `Eng ko‘p: ${leaders.join(', ')}.` : '',
            ]
              .filter(Boolean)
              .join(' '),
      tone: 'same',
      listTitle: '',
      list: [],
      tiles,
      victims,
      map: countMap,
      link: appsLink,
    });
  }

  // Tanlangan tuman barcha sahnalarda xaritada ajralib turadi
  return sel ? scenes.map((s) => ({ ...s, highlight: sel })) : scenes;
}
