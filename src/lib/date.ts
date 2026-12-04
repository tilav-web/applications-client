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

export function getSelectableYears(currentYear: number, minYear = 2020): number[] {
  const maxYear = Math.max(currentYear, 2026);
  const years: number[] = [];
  for (let y = maxYear; y >= minYear; y -= 1) {
    years.push(y);
  }
  return years;
}

export function formatDateBadge(iso?: string): string {
  if (!iso) return '—';
  const ymd = iso.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return ymd;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toISOString().slice(0, 10);
}

export function resolveCalendarPeriodParams(options: {
  period: CalendarPeriodKey;
  selectedYear: number;
  selectedMonth: number;
  customStartDate?: string;
  customEndDate?: string;
}): { period: CalendarPeriodKey; startDate?: string; endDate?: string } {
  const { period, selectedYear, selectedMonth, customStartDate, customEndDate } = options;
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
