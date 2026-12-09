import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  type CalendarPeriodKey,
  formatDateBadge,
  getSelectableYears,
  MONTH_NAMES_UZ,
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
  weekLabel?: string;
  customLabel?: string;
  showDateBadge?: boolean;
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
  weekLabel = 'Hafta',
  customLabel = 'Maxsus sana',
  showDateBadge = true,
  portalContainer,
  className,
}: PeriodFilterControlProps) {
  const [monthPopoverOpen, setMonthPopoverOpen] = useState(false);
  const [yearPopoverOpen, setYearPopoverOpen] = useState(false);

  const selectableYears = useMemo(() => getSelectableYears(currentYear), [currentYear]);
  const maxSelectableYear = selectableYears[0] || currentYear;
  const minSelectableYear = selectableYears[selectableYears.length - 1] || 2020;

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-muted/60 p-1 border border-border/60">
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
              <span className="text-xs font-bold text-foreground font-mono">
                {selectedYear}-yil
              </span>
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
            <p className="text-[11px] font-semibold text-muted-foreground mb-2 px-1">
              Yilni tanlang
            </p>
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
      </div>

      {showDateBadge && displayedStartDate && displayedEndDate && (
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
