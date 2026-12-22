import { useMemo, useState } from 'react';

import {
  type CalendarPeriodKey,
  createDefaultWeekSelection,
  formatLocalDateISO,
  resolveCalendarPeriodParams,
  type WeekSelection,
} from '@/lib/date';

/**
 * Bitta mustaqil davr tanlovi (PeriodFilterControl uchun to'liq holat).
 * Solishtirish sahifasida 1-davr ham, 2-davr ham shu hook bilan boshqariladi.
 */
export function usePeriodSelection(initial?: {
  period?: CalendarPeriodKey;
  year?: number;
  month?: number;
}) {
  const now = new Date();
  const [period, setPeriod] = useState<CalendarPeriodKey>(initial?.period ?? 'month');
  const [week, setWeek] = useState<WeekSelection>(() => createDefaultWeekSelection());
  const [selectedYear, setSelectedYear] = useState<number>(initial?.year ?? now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(initial?.month ?? now.getMonth());
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return formatLocalDateISO(d);
  });
  const [endDate, setEndDate] = useState(() => formatLocalDateISO());

  /** Aniq sana oralig'i (Barchasi → undefined) */
  const range = useMemo(() => {
    if (period === 'today') {
      const today = formatLocalDateISO();
      return { startDate: today, endDate: today };
    }
    const p = resolveCalendarPeriodParams({
      period,
      selectedYear,
      selectedMonth,
      customStartDate: startDate,
      customEndDate: endDate,
      week,
    });
    return p.startDate && p.endDate ? { startDate: p.startDate, endDate: p.endDate } : undefined;
  }, [period, selectedYear, selectedMonth, startDate, endDate, week]);

  const controlProps = {
    period,
    selectedYear,
    selectedMonth,
    displayedStartDate: range?.startDate,
    displayedEndDate: range?.endDate,
    week,
    onPeriodChange: setPeriod,
    onSelectWeek: (next: WeekSelection) => {
      setWeek(next);
      setPeriod('week');
    },
    onYearAdjust: setSelectedYear,
    onSelectMonth: (year: number, monthIndex: number) => {
      setSelectedYear(year);
      setSelectedMonth(monthIndex);
      setPeriod('month');
    },
    onSelectYear: (year: number) => {
      setSelectedYear(year);
      setPeriod('year');
    },
    onCustomRangeChange: (start: string, end: string) => {
      setStartDate(start);
      setEndDate(end);
    },
  };

  /** Tez tanlash va "o'rnini almashtirish" uchun to'g'ridan-to'g'ri o'rnatish */
  const actions = {
    setToday: () => setPeriod('today'),
    setCurrentWeek: () => {
      setWeek(createDefaultWeekSelection());
      setPeriod('week');
    },
    setMonth: (year: number, monthIndex: number) => {
      setSelectedYear(year);
      setSelectedMonth(monthIndex);
      setPeriod('month');
    },
    setYear: (year: number) => {
      setSelectedYear(year);
      setPeriod('year');
    },
    setCustomRange: (start: string, end: string) => {
      setStartDate(start);
      setEndDate(end);
      setPeriod('custom');
    },
  };

  return { period, range, controlProps, actions };
}
