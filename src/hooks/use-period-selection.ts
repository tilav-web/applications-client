import { useMemo } from 'react';

import { useUrlPeriod } from '@/hooks/use-url-period';
import {
  type CalendarPeriodKey,
  createDefaultWeekSelection,
  formatLocalDateISO,
  resolveCalendarPeriodParams,
  type WeekSelection,
} from '@/lib/date';

function thirtyDaysAgo() {
  const date = new Date();
  date.setDate(date.getDate() - 30);
  return formatLocalDateISO(date);
}

/**
 * Bitta mustaqil davr tanlovi (PeriodFilterControl uchun to'liq holat), URL'da saqlanadi.
 * Solishtirish sahifasida 1-davr ham, 2-davr ham shu hook bilan boshqariladi (`prefix`).
 */
export function usePeriodSelection(initial?: {
  prefix?: string;
  period?: CalendarPeriodKey;
  year?: number;
  month?: number;
}) {
  const url = useUrlPeriod({
    prefix: initial?.prefix,
    defaultPeriod: initial?.period ?? 'month',
    defaultYear: initial?.year,
    defaultMonth: initial?.month,
    defaultStartDate: thirtyDaysAgo(),
    defaultEndDate: formatLocalDateISO(),
  });
  const { period, selectedYear, selectedMonth, startDate, endDate, week } = url;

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
    onPeriodChange: url.setPeriod,
    onSelectWeek: (next: WeekSelection) => url.selectWeek(next),
    onYearAdjust: url.setYear,
    onSelectMonth: url.selectMonth,
    onSelectYear: url.selectYear,
    onCustomRangeChange: url.setCustomRange,
  };

  /** Tez tanlash va "o'rnini almashtirish" uchun to'g'ridan-to'g'ri o'rnatish */
  const actions = {
    setToday: () => url.setPeriod('today'),
    setCurrentWeek: () => url.selectWeek(createDefaultWeekSelection()),
    setMonth: url.selectMonth,
    setYear: url.selectYear,
    setCustomRange: (start: string, end: string) => {
      url.setCustomRange(start, end);
      url.setPeriod('custom');
    },
  };

  return { period, range, controlProps, actions };
}
