/**
 * Mahalliy vaqt mintaqasi (masalan, Asia/Tashkent UTC+5) bo'yicha YYYY-MM-DD formatini qaytaradi.
 * `Date.prototype.toISOString().slice(0, 10)` dan farqli o'laroq, yarim tundan keyin 1 kun orqaga surilmaydi.
 */
export function formatLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// ─── Yagona ko'rsatish formati: kun.oy.yil ───────────────────────────────────

const pad2 = (n: number) => String(n).padStart(2, '0');

function toValidDate(value: string | number | Date): Date | null {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Sana: `dd.mm.yyyy` (masalan, 05.12.2026). Noto'g'ri qiymat o'zgarishsiz qaytadi. */
export function formatDateDMY(value?: string | number | Date | null, empty = '—'): string {
  if (value === null || value === undefined || value === '') return empty;
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (m) return `${m[3]}.${m[2]}.${m[1]}`;
    // ISO bo'lmagan matn (masalan, karta muddati '12/28') o'zgarishsiz qoladi
    if (!/^\d{4}-\d{2}-\d{2}[T ]/.test(value.trim())) return value;
  }
  const d = toValidDate(value);
  if (!d) return String(value);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Sana va vaqt: `dd.mm.yyyy HH:mm` (yoki `:ss` bilan). */
export function formatDateTimeDMY(
  value?: string | number | Date | null,
  options: { seconds?: boolean; empty?: string } = {},
): string {
  const { seconds = false, empty = '—' } = options;
  if (value === null || value === undefined || value === '') return empty;
  const d = toValidDate(value);
  if (!d) return String(value);
  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}${seconds ? `:${pad2(d.getSeconds())}` : ''}`;
  return `${formatDateDMY(d)} ${time}`;
}

/** Yilsiz qisqa: `dd.mm HH:mm`. */
export function formatDayMonthTime(value?: string | number | Date | null, empty = '—'): string {
  if (value === null || value === undefined || value === '') return empty;
  const d = toValidDate(value);
  if (!d) return String(value);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * ISO string yoki Date qiymatini `<input type="date" />` uchun mahalliy YYYY-MM-DD satriga aylantiradi.
 */
export function toLocalDateInputValue(value?: string | Date | null): string {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return formatLocalDateISO(d);
}

const TASHKENT_YMD_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tashkent',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * ISO vaqt (yoki Date) ning Asia/Tashkent bo'yicha kalendar sanasi (YYYY-MM-DD), `<input type="date">` uchun.
 * Brauzer vaqt mintaqasiga va `toISOString()` (UTC) ga bog'liq emas.
 */
export function toTashkentDateInput(value?: string | Date | null): string {
  if (!value) return '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return TASHKENT_YMD_FORMATTER.format(d);
}

/** YYYY-MM-DD ni Toshkent yarim tuni (ISO, +05:00) ga aylantiradi. */
export function tashkentDateToIso(ymd: string): string {
  return `${ymd}T00:00:00+05:00`;
}

/**
 * Sana maydonini saqlash uchun: qiymat yuklangandagidan o'zgarmagan bo'lsa `undefined` (yuborilmaydi,
 * shunda import qilingan vaqt qismi yo'qolmaydi), o'zgargan bo'lsa Toshkent yarim tuni ISO yoki `null`.
 */
export function changedDateFieldPayload(
  current: string,
  original: string,
): string | null | undefined {
  if (current === original) return undefined;
  return current ? tashkentDateToIso(current) : null;
}

export type CalendarPeriodKey = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';

export const MONTH_NAMES_UZ = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentabr',
  'Oktabr',
  'Noyabr',
  'Dekabr',
] as const;

export function getMonthDateRange(
  year: number,
  monthIndex: number,
): { startDate: string; endDate: string } {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const dd = String(lastDay).padStart(2, '0');
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${dd}`,
  };
}

export function getYearDateRange(year: number): { startDate: string; endDate: string } {
  return {
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
  };
}

export const WEEKDAY_NAMES_UZ = [
  'Dushanba',
  'Seshanba',
  'Chorshanba',
  'Payshanba',
  'Juma',
  'Shanba',
  'Yakshanba',
] as const;

export const WEEKDAY_SHORT_UZ = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'] as const;

/**
 * Hafta filtri: dushanbadan boshlanadigan kalendar hafta va undagi ketma-ket kunlar oralig'i
 * (0 = dushanba … 6 = yakshanba). Backend sana oralig'ini qabul qilgani uchun kunlar uzluksiz.
 */
export interface WeekSelection {
  weekStart: string;
  fromDay: number;
  toDay: number;
}

function parseLocalISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Berilgan sana tushgan haftaning dushanbasi (YYYY-MM-DD). */
export function getWeekStartISO(date: Date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (d.getDay() + 6) % 7; // dushanba = 0
  d.setDate(d.getDate() - offset);
  return formatLocalDateISO(d);
}

export function shiftWeekISO(weekStart: string, deltaWeeks: number): string {
  const d = parseLocalISO(weekStart);
  d.setDate(d.getDate() + deltaWeeks * 7);
  return formatLocalDateISO(d);
}

/** Haftaning 7 kuni sanalari (dushanbadan yakshanbagacha). */
export function getWeekDayDates(weekStart: string): string[] {
  const start = parseLocalISO(weekStart);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return formatLocalDateISO(d);
  });
}

export function createDefaultWeekSelection(now: Date = new Date()): WeekSelection {
  return { weekStart: getWeekStartISO(now), fromDay: 0, toDay: 6 };
}

export function isFullWeekSelection(sel: WeekSelection): boolean {
  return sel.fromDay === 0 && sel.toDay === 6;
}

export function getWeekSelectionRange(sel: WeekSelection): { startDate: string; endDate: string } {
  const days = getWeekDayDates(sel.weekStart);
  return { startDate: days[sel.fromDay], endDate: days[sel.toDay] };
}

/**
 * Kun bosilganda oraliqni yangilaydi:
 *  - butun hafta tanlangan bo'lsa — faqat shu kun qoladi;
 *  - oraliqdan tashqaridagi kun — oraliq shu kungacha kengayadi (masalan Du + Se);
 *  - oraliq chetidagi kun — u olib tashlanadi; o'rtadagi kun — faqat o'zi qoladi;
 *  - yagona tanlangan kun qayta bosilsa — butun haftaga qaytadi.
 */
export function applyWeekDayClick(sel: WeekSelection, day: number): WeekSelection {
  const { fromDay, toDay } = sel;
  if (isFullWeekSelection(sel)) return { ...sel, fromDay: day, toDay: day };
  if (fromDay === toDay && day === fromDay) return { ...sel, fromDay: 0, toDay: 6 };
  if (day < fromDay) return { ...sel, fromDay: day };
  if (day > toDay) return { ...sel, toDay: day };
  if (day === fromDay) return { ...sel, fromDay: fromDay + 1 };
  if (day === toDay) return { ...sel, toDay: toDay - 1 };
  return { ...sel, fromDay: day, toDay: day };
}

/** Tugma uchun qisqa yozuv: "Hafta", "Du–Se", "Ju" yoki boshqa hafta uchun "07.12–13.12". */
export function formatWeekSelectionLabel(
  sel: WeekSelection,
  currentWeekStart: string,
  fullLabel = 'Hafta',
): string {
  const full = isFullWeekSelection(sel);
  if (sel.weekStart === currentWeekStart) {
    if (full) return fullLabel;
    return sel.fromDay === sel.toDay
      ? WEEKDAY_SHORT_UZ[sel.fromDay]
      : `${WEEKDAY_SHORT_UZ[sel.fromDay]}–${WEEKDAY_SHORT_UZ[sel.toDay]}`;
  }
  const { startDate, endDate } = getWeekSelectionRange(sel);
  const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  return startDate === endDate ? short(startDate) : `${short(startDate)}–${short(endDate)}`;
}

export function getSelectableYears(currentYear: number, minYear = 2020): number[] {
  const maxYear = Math.max(currentYear, 2026);
  const years: number[] = [];
  for (let y = maxYear; y >= minYear; y -= 1) {
    years.push(y);
  }
  return years;
}

/** Davr filtri sana kartasi uchun: kun.oy.yil (masalan, 12.12.2026). */
export function formatDateBadge(iso?: string): string {
  if (!iso) return '—';
  let ymd = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return ymd;
    ymd = d.toISOString().slice(0, 10);
  }
  const [y, m, d] = ymd.split('-');
  return `${d}.${m}.${y}`;
}

export function resolveCalendarPeriodParams(options: {
  period: CalendarPeriodKey;
  selectedYear: number;
  selectedMonth: number;
  customStartDate?: string;
  customEndDate?: string;
  /** Berilsa, "week" davri oxirgi 7 kun emas, shu kalendar hafta (kunlar oralig'i) bo'ladi. */
  week?: WeekSelection;
}): { period: CalendarPeriodKey; startDate?: string; endDate?: string } {
  const { period, selectedYear, selectedMonth, customStartDate, customEndDate, week } = options;
  if (period === 'week' && week) {
    const { startDate, endDate } = getWeekSelectionRange(week);
    return { period: 'custom', startDate, endDate };
  }
  if (period === 'month') {
    const { startDate, endDate } = getMonthDateRange(selectedYear, selectedMonth);
    return { period: 'custom', startDate, endDate };
  }
  if (period === 'year') {
    const { startDate, endDate } = getYearDateRange(selectedYear);
    return { period: 'custom', startDate, endDate };
  }
  return {
    period,
    startDate: period === 'custom' && customStartDate ? customStartDate : undefined,
    endDate: period === 'custom' && customEndDate ? customEndDate : undefined,
  };
}
