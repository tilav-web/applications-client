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
import {
  buildDistrictComparison,
  computeDelta,
  type DateRange,
  type DistrictComparisonRow,
} from '@/lib/period-compare';

/** Sahnalar tartibi (buildScenes shu tartibda qaytaradi) */
export const SCENE_KEYS = [
  'apps',
  'districts',
  'loss',
  'repeat',
  'methods',
  'cases',
  'result',
  'occupations',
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

/** Fuqaroning kasb toifasi kiritilmagan arizalar guruhi (server shu nom bilan qaytaradi) */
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
  /**
   * Xarita rang shkalasi: 'risk' (standart) — ko'p bo'lsa qizil (dashboard kabi);
   * 'rate' — foiz ko'rsatkichi, yuqori bo'lsa yashil (`rateColor`).
   */
  scale?: 'risk' | 'rate';
  /** Xarita ostidagi kartochkalar (eng ko'plari); qolganlari `list` da */
  tiles?: SceneTile[];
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
    delta: {
      text:
        r.count.diff > 0
          ? `+${fmtInt(r.count.diff)}`
          : r.count.diff < 0
            ? `−${fmtInt(-r.count.diff)}`
            : '0',
      tone: toneOf(r.count.direction),
    },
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

  // 1. Arizalar
  {
    const c = changeNote(preset, totA.count, totB.count);
    const top = methods.filter((m) => m.a > 0).slice(0, 5);
    const max = top[0]?.a || 1;
    scenes.push({
      key: 'apps',
      tab: 'Arizalar',
      title: `${when} tushgan arizalar`,
      value: { n: totA.count, format: 'count' },
      note: totA.count === 0 && totB.count === 0 ? 'Bu davrda ariza tushmadi.' : c.text,
      tone: toneOf(c.dir),
      listTitle: 'Usullar',
      list: top.map((m) => ({ label: m.name, value: fmtInt(m.a), bar: (m.a / max) * 100 })),
      map: countMap,
      link: appsLink,
    });
  }

  // 2. Tumanlar — barcha tumanlar ro'yxati (tuman tanlansa — uning mahallalari)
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
      title: 'Mahallalar bo‘yicha arizalar',
      big: top && top.count.current > 0 ? top.name : 'Ariza yo‘q',
      note: [
        active
          ? `${fmtInt(active)} ta mahallada ariza bor.`
          : 'Bu davrda mahallalardan ariza yo‘q.',
        place ? `Tuman viloyatda ${place.rank}-o‘rinda (${fmtInt(place.of)} ta hududdan).` : '',
        growthNote(rows),
      ]
        .filter(Boolean)
        .join(' '),
      tone: active ? 'bad' : 'good',
      listTitle: `${sel} mahallalari`,
      list,
      scroll: true,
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
      title: 'Tumanlar bo‘yicha arizalar',
      big: has ? top.name : 'Ariza yo‘q',
      note: has
        ? `Eng ko‘p ariza: ${fmtInt(top.count.current)} ta. ${growthNote(rows)}`.trim()
        : 'Bu davrda ariza tushmadi.',
      tone: rows.some((r) => r.count.diff > 0) ? 'bad' : 'good',
      listTitle: 'Barcha tumanlar',
      list,
      scroll: true,
      map: countMap,
      highlight: has ? top.name : null,
      link: districtId ? listLink('/applications', primary, { district_id: districtId }) : appsLink,
    });
  }

  // 3. Zarar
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

  // 4. Takroriy murojaatlar — avval ham murojaat qilgan fuqarolar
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
      tab: 'Takroriy',
      title: 'Takroriy murojaatlar',
      value: { n: nA, format: 'count' },
      note:
        nA === 0 && nB === 0
          ? 'Takroriy murojaat qayd etilmagan.'
          : `${total ? `${fmtInt(total)} ta arizadan ${Math.round((nA / total) * 100)}%. ` : ''}${c.text}`,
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

  // 5. Usullar — eng ko'p ishlatilgan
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
          : 'Bu davrda usul ko‘rsatilgan ariza yo‘q.',
      tone: top && top.a > 0 ? toneOf(computeDelta(top.a, top.b).direction) : 'same',
      listTitle: 'Barcha usullar',
      list: list.map((m) => ({ label: m.name, value: fmtInt(m.a), bar: (m.a / max) * 100 })),
      map: mapFrom(rows, 'count'),
      link: appsLink,
    });
  }

  // 6. Jinoyat ishlari
  {
    const ccA = totalsFor(a.criminal_cases, 'all', sel).count;
    const ccB = totalsFor(b.criminal_cases, 'all', sel).count;
    const dcA = totalsFor(a.detected_crimes, 'all', sel).count;
    const c = changeNote(preset, ccA, ccB);
    const rows = (a.criminal_cases?.byDistrict ?? []).map((d) => ({
      name: d.name,
      value: Number(d.count) || 0,
    }));
    scenes.push({
      key: 'cases',
      tab: 'Jinoyatlar',
      title: 'Qo‘zg‘atilgan jinoyat ishlari',
      value: { n: ccA, format: 'count' },
      note: `${ccA === 0 && ccB === 0 ? 'Bu davrda jinoyat ishi qo‘zg‘atilmadi.' : c.text} Aniqlangan jinoyatlar: ${fmtInt(dcA)} ta.`,
      tone: toneOf(c.dir),
      listTitle: 'Hududlar',
      list: topList(rows, 'count', 5, sel),
      map: mapFrom(rows, 'count'),
      link: listLink('/criminal-cases', primary, selId ? { district_id: selId } : undefined),
    });
  }

  // 7. Natija — hal qilingan arizalar ulushi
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
      title: 'Hal qilingan arizalar',
      value: { n: rA, format: 'percent' },
      note:
        total === 0 && rA === 0
          ? 'Bu davrda ariza yo‘q.'
          : `${fmtInt(total)} ta arizadan ${fmtInt(resolved)} tasi hal qilingan.${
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

  // 8. Kasb toifalari — jabrlanuvchilar kim (tuman tanlansa — shu tuman bo'yicha)
  {
    const inScope = (o: OccupationStat) => !sel || (selId ? o.district_id === selId : false);
    const sum = (list: readonly OccupationStat[] | undefined) => {
      const m = new Map<string, number>();
      for (const o of list ?? []) if (inScope(o)) m.set(o.name, (m.get(o.name) ?? 0) + o.count);
      return [...m].map(([name, count]) => ({ name, count }));
    };
    const { list, rows } = fullList(sum(input.occupationsA), sum(input.occupationsB));
    // "Ko'rsatilmagan" — ro'yxat oxirida, eng ko'p toifa deb ko'rsatilmaydi
    const known = rows.filter((r) => r.name !== UNSPECIFIED_OCCUPATION && r.count.current > 0);
    const unknown = rows.find((r) => r.name === UNSPECIFIED_OCCUPATION)?.count.current ?? 0;
    const total = rows.reduce((n, r) => n + r.count.current, 0);
    const top = known[0];
    const iconOf = new Map<string, string>();
    for (const o of [...(input.occupationsA ?? []), ...(input.occupationsB ?? [])])
      if (o.icon && !iconOf.has(o.name)) iconOf.set(o.name, o.icon);
    const ranked = list
      .filter((i) => i.label !== UNSPECIFIED_OCCUPATION)
      .map((i, n) => ({
        ...i,
        rank: n + 1,
        hot: n === 0 && Boolean(top),
        icon: iconOf.get(i.label) ?? null,
      }));
    // Eng ko'p toifalar — xarita ostida kartochka; qolganlari chapdagi ro'yxatda
    const tileCount = Math.min(SCENE_TILE_LIMIT, known.length);
    const tiles: SceneTile[] = ranked.slice(0, tileCount).map((i) => {
      const n = rows.find((r) => r.name === i.label)?.count.current ?? 0;
      return {
        label: i.label,
        value: i.value,
        share: total ? Math.round((n / total) * 100) : 0,
        icon: i.icon,
        rank: i.rank,
        hot: i.hot,
        delta: i.delta,
      };
    });
    const ordered = [
      ...ranked.slice(tileCount),
      ...list
        .filter((i) => i.label === UNSPECIFIED_OCCUPATION)
        .map((i) => ({ ...i, hot: false, rank: undefined, icon: null })),
    ];
    // Xaritada — eng ko'p toifadagi jabrlanuvchilar soni tumanlar bo'yicha
    const nameById = new Map(appsA.map((d) => [d.id, d.name]));
    const perDistrict = new Map<string, number>();
    if (top)
      for (const o of input.occupationsA ?? []) {
        const name = o.district_id ? nameById.get(o.district_id) : undefined;
        if (name && o.name === top.name)
          perDistrict.set(name, (perDistrict.get(name) ?? 0) + o.count);
      }
    const mapRows = [...perDistrict].map(([name, value]) => ({ name, value }));
    scenes.push({
      key: 'occupations',
      tab: 'Kasblar',
      title: 'Jabrlanuvchilarning kasb toifasi',
      big: top ? top.name : 'Ma’lumot yo‘q',
      note: top
        ? [
            `${fmtInt(total)} ta arizadan ${fmtInt(top.count.current)} tasi (${Math.round((top.count.current / total) * 100)}%).`,
            unknown ? `Kasbi ko‘rsatilmagan: ${fmtInt(unknown)} ta.` : '',
          ]
            .filter(Boolean)
            .join(' ')
        : total
          ? 'Arizalarda fuqaroning kasb toifasi ko‘rsatilmagan.'
          : 'Bu davrda ariza yo‘q.',
      tone: 'same',
      listTitle: tiles.length ? 'Boshqa toifalar' : 'Kasb toifalari',
      list: ordered,
      tiles,
      scroll: true,
      map: mapFrom(mapRows, 'count'),
      link: appsLink,
    });
  }

  // Tanlangan tuman barcha sahnalarda xaritada ajralib turadi
  return sel ? scenes.map((s) => ({ ...s, highlight: sel })) : scenes;
}
