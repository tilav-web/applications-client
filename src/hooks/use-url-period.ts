import { useCallback, useMemo, useState } from 'react';

import { useUrlParam } from '@/hooks/use-url-param';
import {
  type CalendarPeriodKey,
  createDefaultWeekSelection,
  formatLocalDateISO,
  type WeekSelection,
} from '@/lib/date';
import { oneOf, parseIsoDate } from '@/lib/url-parsers';

const parsePeriod = oneOf<CalendarPeriodKey>('today', 'week', 'month', 'year', 'all', 'custom');

function parseYear(raw: string): number | undefined {
  return /^20\d{2}$/.test(raw) ? Number(raw) : undefined;
}

/** URL'da oy 1–12 */
function parseMonth(raw: string): number | undefined {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 && value <= 12 ? value : undefined;
}

/** `2026-12-21.0.6` — hafta boshi va tanlangan kunlar oralig'i */
function parseWeek(raw: string): string | undefined {
  const [weekStart, from, to] = raw.split('.');
  if (!parseIsoDate(weekStart) || !/^[0-6]$/.test(from) || !/^[0-6]$/.test(to)) return undefined;
  return Number(from) <= Number(to) ? raw : undefined;
}

/** Sana maydoni uchun parametr: yil yozib bo'linmagan oraliq qiymatlar tarixda yig'ilmaydi */
export function useUrlDate(key: string, options: { resets?: readonly string[] } = {}) {
  const [value, setValue] = useUrlParam(key, '', { resets: options.resets, parse: parseIsoDate });
  // 0002-05-01 → 0020-05-01 → 2026-05-01: faqat birinchisi yangi yozuv
  const setDate = useCallback(
    (next: string) => setValue(next, { replace: value !== '' && value < '1900' }),
    [value, setValue],
  );
  return [value, setDate] as const;
}

interface UrlPeriodOptions {
  /** Bir sahifada ikkinchi davr bo'lsa, parametr nomlari oldiga qo'shiladi */
  prefix?: string;
  defaultPeriod?: CalendarPeriodKey;
  defaultYear?: number;
  /** 0–11 */
  defaultMonth?: number;
  defaultStartDate?: string;
  defaultEndDate?: string;
  /** Hodim tanlagan davr turi shu `localStorage` kalitida eslab qolinadi */
  storageKey?: string;
  /** Havola aniq sana bilan kelganda saqlangan davr turi hisobga olinmaydi */
  ignoreStored?: boolean;
  resets?: readonly string[];
}

function readStored(key: string | undefined): CalendarPeriodKey | undefined {
  if (!key) return undefined;
  try {
    const saved = window.localStorage.getItem(key) ?? '';
    // "custom" sanalarsiz tiklanmaydi
    return saved === 'custom' ? undefined : parsePeriod(saved);
  } catch {
    return undefined;
  }
}

/**
 * Davr tanlovi URL'da (`period`, `year`, `month`, `week`, `start_date`, `end_date`).
 * Standart qiymat bugungi kunga bog'liq bo'lgani uchun URL'ga yozilmaydi; hodim tanlagani yoziladi.
 */
export function useUrlPeriod(options: UrlPeriodOptions = {}) {
  const { prefix = '', resets, storageKey } = options;
  // Mount paytidagi qiymat: keyin o'zgarsa "Ortga" boshqa davrni ko'rsatib qo'yardi
  const [stored] = useState(() => readStored(storageKey));
  const [today] = useState(() => new Date());

  const [periodParam, setPeriodParam] = useUrlParam(`${prefix}period`, '', {
    resets,
    parse: parsePeriod,
  });
  const [yearParam, setYearParam] = useUrlParam(`${prefix}year`, 0, { resets, parse: parseYear });
  const [monthParam, setMonthParam] = useUrlParam(`${prefix}month`, 0, {
    resets,
    parse: parseMonth,
  });
  const [weekParam, setWeekParam] = useUrlParam(`${prefix}week`, '', { resets, parse: parseWeek });
  const [startParam, setStartDate] = useUrlDate(`${prefix}start_date`, { resets });
  const [endParam, setEndDate] = useUrlDate(`${prefix}end_date`, { resets });

  const period = (periodParam ||
    (options.ignoreStored ? undefined : stored) ||
    options.defaultPeriod ||
    'month') as CalendarPeriodKey;
  const selectedYear = yearParam || options.defaultYear || today.getFullYear();
  const selectedMonth = monthParam ? monthParam - 1 : (options.defaultMonth ?? today.getMonth());
  const week = useMemo<WeekSelection>(() => {
    if (!weekParam) return createDefaultWeekSelection(today);
    const [weekStart, from, to] = weekParam.split('.');
    return { weekStart, fromDay: Number(from), toDay: Number(to) };
  }, [weekParam, today]);
  const startDate = startParam || options.defaultStartDate || '';
  const endDate = endParam || options.defaultEndDate || '';

  const setPeriod = (next: CalendarPeriodKey) => {
    setPeriodParam(next);
    if (storageKey && next !== 'custom') {
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // ignore storage error
      }
    }
  };
  const setWeek = (next: WeekSelection) =>
    setWeekParam(`${next.weekStart}.${next.fromDay}.${next.toDay}`);
  return {
    period,
    selectedYear,
    selectedMonth,
    week,
    startDate,
    endDate,
    today: formatLocalDateISO(today),
    setPeriod,
    setStartDate,
    setEndDate,
    setYear: (year: number) => setYearParam(year),
    selectWeek: (next: WeekSelection) => {
      setWeek(next);
      setPeriod('week');
    },
    selectMonth: (year: number, monthIndex: number) => {
      setYearParam(year);
      setMonthParam(monthIndex + 1);
      setPeriod('month');
    },
    selectYear: (year: number) => {
      setYearParam(year);
      setPeriod('year');
    },
    setCustomRange: (start: string, end: string) => {
      setStartDate(start);
      setEndDate(end);
    },
  };
}
