import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  applyWeekDayClick,
  type CalendarPeriodKey,
  formatDateBadge,
  formatLocalDateISO,
  formatWeekSelectionLabel,
  getSelectableYears,
  getWeekDayDates,
  getWeekStartISO,
  isFullWeekSelection,
  MONTH_NAMES_UZ,
  shiftWeekISO,
  WEEKDAY_NAMES_UZ,
  type WeekSelection,
} from '@/lib/date';
import { cn } from '@/lib/utils';

interface PeriodFilterControlProps {
  period: CalendarPeriodKey;
  selectedYear: number;
  selectedMonth: number;
  currentYear?: number;
  displayedStartDate?: string;
  displayedEndDate?: string;
  onPeriodChange: (period: CalendarPeriodKey) => void;
  onSelectMonth: (year: number, monthIndex: number) => void;
  onSelectYear: (year: number) => void;
  onYearAdjust?: (year: number) => void;
  /** Berilsa, "Hafta" tugmasi kunlar tanlanadigan popoverga aylanadi. */
  week?: WeekSelection;
  onSelectWeek?: (week: WeekSelection) => void;
  weekLabel?: string;
  customLabel?: string;
  showDateBadge?: boolean;
  /** "below" — sana oralig'i tugmalar ostida, filtr bilan bitta ramkada ko'rsatiladi. */
  dateBadgePosition?: 'inline' | 'below';
  portalContainer?: HTMLElement | null;
  className?: string;
}

export function PeriodFilterControl({
  period,
  selectedYear,
  selectedMonth,
  currentYear = new Date().getFullYear(),
  displayedStartDate,
  displayedEndDate,
  onPeriodChange,
  onSelectMonth,
  onSelectYear,
  onYearAdjust,
  week,
  onSelectWeek,
  weekLabel = 'Hafta',
  customLabel = 'Maxsus sana',
  showDateBadge = true,
  dateBadgePosition = 'inline',
  portalContainer,
  className,
}: PeriodFilterControlProps) {
  const [monthPopoverOpen, setMonthPopoverOpen] = useState(false);
  const [yearPopoverOpen, setYearPopoverOpen] = useState(false);
  const [weekPopoverOpen, setWeekPopoverOpen] = useState(false);
  const currentWeekStart = useMemo(() => getWeekStartISO(), []);
  const weekDayDates = useMemo(() => (week ? getWeekDayDates(week.weekStart) : []), [week]);
  const todayISO = formatLocalDateISO();

  const selectableYears = useMemo(() => getSelectableYears(currentYear), [currentYear]);
  const maxSelectableYear = selectableYears[0] || currentYear;
  const minSelectableYear = selectableYears[selectableYears.length - 1] || 2020;

  const hasDateRange = Boolean(showDateBadge && displayedStartDate && displayedEndDate);
  const dateBelow = dateBadgePosition === 'below';
  const barClass =
    'inline-flex flex-wrap items-center gap-1 rounded-lg bg-muted/60 p-1 border border-border/60';

  const mainButtons = (
    <>
      <button
        type="button"
        onClick={() => onPeriodChange('today')}
        className={cn(
          'px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
          period === 'today'
            ? 'bg-primary text-primary-foreground shadow-2xs'
            : 'text-muted-foreground hover:text-foreground hover:bg-background/70',
        )}
      >
        Bugun
      </button>

      {week && onSelectWeek ? (
        <Popover open={weekPopoverOpen} onOpenChange={setWeekPopoverOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              onClick={() => onPeriodChange('week')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
                period === 'week'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-background/70',
              )}
            >
              <span>
                {period === 'week'
                  ? formatWeekSelectionLabel(week, currentWeekStart, weekLabel)
                  : weekLabel}
              </span>
              <ChevronDown className="h-3 w-3 opacity-80" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" portalContainer={portalContainer} className="w-72 p-3">
            <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-border/60">
              <button
                type="button"
                onClick={() =>
                  onSelectWeek({
                    weekStart: shiftWeekISO(week.weekStart, -1),
                    fromDay: 0,
                    toDay: 6,
                  })
                }
                className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/60 cursor-pointer"
                aria-label="Oldingi hafta"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-bold text-foreground font-mono">
                {formatDateBadge(weekDayDates[0])} — {formatDateBadge(weekDayDates[6])}
              </span>
              <button
                type="button"
                disabled={week.weekStart >= currentWeekStart}
                onClick={() =>
                  onSelectWeek({
                    weekStart: shiftWeekISO(week.weekStart, 1),
                    fromDay: 0,
                    toDay: 6,
                  })
                }
                className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-40 cursor-pointer"
                aria-label="Keyingi hafta"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {WEEKDAY_NAMES_UZ.map((dayName, idx) => {
                const date = weekDayDates[idx];
                const selected = period === 'week' && idx >= week.fromDay && idx <= week.toDay;
                const isFuture = date > todayISO;
                return (
                  <button
                    key={dayName}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectWeek(applyWeekDayClick(week, idx))}
                    className={cn(
                      'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer',
                      selected
                        ? 'bg-primary text-primary-foreground font-semibold'
                        : 'hover:bg-muted text-foreground',
                      isFuture && !selected && 'text-muted-foreground',
                    )}
                  >
                    <span>{dayName}</span>
                    <span className="font-mono text-[11px] opacity-80">
                      {date ? `${date.slice(8, 10)}.${date.slice(5, 7)}` : ''}
                      {date === todayISO ? ' · bugun' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 pt-2 border-t border-border/60 flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-muted-foreground leading-tight">
                Kunni bosing: ketma-ket kunlar oralig‘i tanlanadi
              </span>
              <button
                type="button"
                disabled={isFullWeekSelection(week) && week.weekStart === currentWeekStart}
                onClick={() => onSelectWeek({ weekStart: currentWeekStart, fromDay: 0, toDay: 6 })}
                className="shrink-0 px-2 py-1 rounded-md text-[11px] font-semibold border border-border hover:bg-muted disabled:opacity-40 cursor-pointer"
              >
                Joriy hafta
              </button>
            </div>
          </PopoverContent>
        </Popover>
      ) : (
        <button
          type="button"
          onClick={() => onPeriodChange('week')}
          className={cn(
            'px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
            period === 'week'
              ? 'bg-primary text-primary-foreground shadow-2xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-background/70',
          )}
        >
          {weekLabel}
        </button>
      )}

      <Popover open={monthPopoverOpen} onOpenChange={setMonthPopoverOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            onClick={() => onPeriodChange('month')}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
              period === 'month'
                ? 'bg-primary text-primary-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-background/70',
            )}
          >
            <span>
              {selectedYear !== currentYear
                ? `${MONTH_NAMES_UZ[selectedMonth]} ${selectedYear}`
                : MONTH_NAMES_UZ[selectedMonth]}
            </span>
            <ChevronDown className="h-3 w-3 opacity-80" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" portalContainer={portalContainer} className="w-72 p-3">
          <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-border/60">
            <button
              type="button"
              disabled={selectedYear <= minSelectableYear}
              onClick={() => {
                const next = Math.max(minSelectableYear, selectedYear - 1);
                (onYearAdjust || onSelectYear)(next);
              }}
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-40 cursor-pointer"
              aria-label="Oldingi yil"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="text-xs font-bold text-foreground font-mono">{selectedYear}-yil</span>
            <button
              type="button"
              disabled={selectedYear >= maxSelectableYear}
              onClick={() => {
                const next = Math.min(maxSelectableYear, selectedYear + 1);
                (onYearAdjust || onSelectYear)(next);
              }}
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground hover:bg-muted/60 disabled:opacity-40 cursor-pointer"
              aria-label="Keyingi yil"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {MONTH_NAMES_UZ.map((monthName, idx) => {
              const isActiveMonth = period === 'month' && selectedMonth === idx;
              return (
                <button
                  key={monthName}
                  type="button"
                  onClick={() => {
                    onSelectMonth(selectedYear, idx);
                    setMonthPopoverOpen(false);
                  }}
                  className={cn(
                    'px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer text-center',
                    isActiveMonth
                      ? 'bg-primary text-primary-foreground font-semibold'
                      : 'hover:bg-muted text-foreground',
                  )}
                >
                  {monthName}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      <Popover open={yearPopoverOpen} onOpenChange={setYearPopoverOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            onClick={() => onPeriodChange('year')}
            className={cn(
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer font-mono',
              period === 'year'
                ? 'bg-primary text-primary-foreground shadow-2xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-background/70',
            )}
          >
            <span>{selectedYear}</span>
            <ChevronDown className="h-3 w-3 opacity-80" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" portalContainer={portalContainer} className="w-48 p-2.5">
          <p className="text-[11px] font-semibold text-muted-foreground mb-2 px-1">Yilni tanlang</p>
          <div className="grid grid-cols-2 gap-1.5">
            {selectableYears.map((yr) => {
              const isActiveYear = period === 'year' && selectedYear === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    onSelectYear(yr);
                    setYearPopoverOpen(false);
                  }}
                  className={cn(
                    'px-2 py-1.5 rounded-md text-xs font-mono font-medium transition-colors cursor-pointer text-center',
                    isActiveYear
                      ? 'bg-primary text-primary-foreground font-semibold'
                      : 'hover:bg-muted text-foreground',
                  )}
                >
                  {yr}
                </button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );

  const tailButtons = (
    <>
      <button
        type="button"
        onClick={() => onPeriodChange('all')}
        className={cn(
          'px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
          period === 'all'
            ? 'bg-primary text-primary-foreground shadow-2xs'
            : 'text-muted-foreground hover:text-foreground hover:bg-background/70',
        )}
      >
        Barchasi
      </button>

      <button
        type="button"
        onClick={() => onPeriodChange('custom')}
        className={cn(
          'px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
          period === 'custom'
            ? 'bg-primary text-primary-foreground shadow-2xs'
            : 'text-muted-foreground hover:text-foreground hover:bg-background/70',
        )}
      >
        {customLabel}
      </button>
    </>
  );

  // "below" rejimi — har bir qism alohida div (CSS berish oson):
  //   period-filter                     (2 ustun × 3 qator to'r, to'liq ramka)
  //   ├─ period-filter__main            chap ustun, 3 qator bo'yi — yozuvlar o'rtada
  //   ├─ period-filter__tail            o'ng ustun, o'rta qator: Barchasi / Maxsus sana (o'rtada)
  //   └─ period-filter__date-cell       o'ng ustun, pastki qator
  //       └─ period-filter__date        sana kartasi
  //   Yuqori va pastki qatorlar bir xil balandlikda — shuning uchun o'rta qator ramka o'rtasida turadi.
  if (dateBelow && hasDateRange) {
    return (
      <div
        className={cn(
          'period-filter inline-grid grid-cols-[auto_auto] grid-rows-[18px_auto_18px] rounded-lg border-t border-l border-border/60 bg-muted/60',
          className,
        )}
      >
        {/* chap: Bugun / Hafta / Oy / Yil — butun balandlik, vertikal o'rtada */}
        <div className="period-filter__main col-start-1 row-span-3 row-start-1 flex items-center gap-1 border-b border-border/60 px-1">
          {mainButtons}
        </div>

        {/* o'ng, o'rta qator: Barchasi / Maxsus sana — chap yozuvlar bilan bir chiziqda */}
        <div className="period-filter__tail col-start-2 row-span-2 row-start-1 flex items-end gap-1 border-r border-b border-border/60 pr-1">
          {tailButtons}
        </div>

        {/* o'ng, pastki qator: sana kartasi */}
        <div className="period-filter__date-cell col-start-2 row-start-3 flex items-end border-l border-border/60 pl-1">
          <div className="period-filter__date flex h-[18px] items-center gap-1.5 rounded-md border border-border/60 bg-background/70 px-2 font-mono text-[11px] font-medium leading-4 text-muted-foreground whitespace-nowrap">
            <CalendarDays className="h-3 w-3 opacity-70" />
            {formatDateBadge(displayedStartDate!)} — {formatDateBadge(displayedEndDate!)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <div className={barClass}>
        {mainButtons}
        {tailButtons}
      </div>

      {hasDateRange && !dateBelow && (
        <Badge
          variant="outline"
          className="font-mono text-[11px] bg-background/70 text-muted-foreground ml-1"
        >
          {formatDateBadge(displayedStartDate)} — {formatDateBadge(displayedEndDate)}
        </Badge>
      )}
    </div>
  );
}
