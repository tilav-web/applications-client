import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { Maximize2, Minimize2, RefreshCw, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { UnifiedDistrictReportTable } from '@/components/dashboard/unified-district-report-table';
import { DistrictReportFiltersBar } from '@/components/reports/district-report-filters';
import {
  type ActiveFilterChipItem,
  formatAmountChipLabel,
  parseFilterAmountInput,
} from '@/components/reports/district-report-filters.util';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PeriodFilterControl } from '@/components/ui/period-filter-control';
import {
  type CalendarPeriodKey,
  createDefaultWeekSelection,
  resolveCalendarPeriodParams,
  type WeekSelection,
} from '@/lib/date';
import { cn } from '@/lib/utils';

const PERIOD_STORAGE_KEY = 'uvd_unified_district_report_period';
const VALID_STORED_PERIODS: CalendarPeriodKey[] = ['today', 'week', 'month', 'year', 'all'];

function UnifiedRefreshButton({ onRefresh }: { onRefresh: () => void }) {
  const appFetchingCount = useIsFetching({ queryKey: ['applications-district-report'] });
  const ccFetchingCount = useIsFetching({ queryKey: ['criminal-cases-district-report'] });
  const isFetching = appFetchingCount > 0 || ccFetchingCount > 0;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onRefresh}
      disabled={isFetching}
      className="h-8 gap-1.5 text-xs cursor-pointer"
    >
      <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
      <span>Yangilash</span>
    </Button>
  );
}

export function UnifiedDistrictReportTab() {
  const queryClient = useQueryClient();
  const nowRef = useMemo(() => new Date(), []);
  const currentYear = nowRef.getFullYear();

  const [period, setPeriod] = useState<CalendarPeriodKey>(() => {
    try {
      const saved = window.localStorage.getItem(PERIOD_STORAGE_KEY) as CalendarPeriodKey | null;
      if (saved && VALID_STORED_PERIODS.includes(saved)) {
        return saved;
      }
    } catch {
      // ignore storage error
    }
    return 'month';
  });
  const [week, setWeek] = useState<WeekSelection>(() => createDefaultWeekSelection());
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(nowRef.getMonth());
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [searchDistrict, setSearchDistrict] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');

  const queryParams = useMemo(() => {
    const base = resolveCalendarPeriodParams({
      period,
      selectedYear,
      selectedMonth,
      customStartDate,
      customEndDate,
      week,
    });
    return {
      ...base,
      min_amount: parseFilterAmountInput(minAmount),
      max_amount: parseFilterAmountInput(maxAmount),
    };
  }, [
    week,
    period,
    selectedYear,
    selectedMonth,
    customStartDate,
    customEndDate,
    minAmount,
    maxAmount,
  ]);

  const dateRange = useMemo(
    () => ({ startDate: queryParams.startDate, endDate: queryParams.endDate }),
    [queryParams.startDate, queryParams.endDate],
  );

  const handlePeriodChange = (next: CalendarPeriodKey) => {
    setPeriod(next);
    if (next !== 'custom') {
      try {
        window.localStorage.setItem(PERIOD_STORAGE_KEY, next);
      } catch {
        // ignore storage error
      }
    }
  };

  const handleSelectWeek = (next: WeekSelection) => {
    setWeek(next);
    handlePeriodChange('week');
  };

  const handleRefresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['applications-district-report'] });
    void queryClient.invalidateQueries({ queryKey: ['criminal-cases-district-report'] });
  };

  const activeFilterChips = useMemo<ActiveFilterChipItem[]>(() => {
    const chips: ActiveFilterChipItem[] = [];
    const amountChip = formatAmountChipLabel(minAmount, maxAmount);
    if (amountChip) {
      chips.push({
        key: 'amount',
        label: amountChip,
        onClear: () => {
          setMinAmount('');
          setMaxAmount('');
        },
      });
    }
    return chips;
  }, [minAmount, maxAmount]);

  return (
    <div
      className={cn(
        'w-full space-y-4',
        isFullscreen && 'fixed inset-0 z-50 bg-background p-4 sm:p-6 overflow-y-auto',
      )}
    >
      <Card className="p-3 gap-2.5 border-border/80 bg-card shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <PeriodFilterControl
            period={period}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            currentYear={currentYear}
            displayedStartDate={dateRange.startDate}
            displayedEndDate={dateRange.endDate}
            onPeriodChange={handlePeriodChange}
            week={week}
            onSelectWeek={handleSelectWeek}
            onYearAdjust={setSelectedYear}
            onSelectMonth={(year, monthIndex) => {
              setSelectedYear(year);
              setSelectedMonth(monthIndex);
              handlePeriodChange('month');
            }}
            onSelectYear={(year) => {
              setSelectedYear(year);
              handlePeriodChange('year');
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                id="unified-district-report-search"
                aria-label="Tuman nomi bo‘yicha qidirish"
                value={searchDistrict}
                onChange={(e) => setSearchDistrict(e.target.value)}
                placeholder="Tuman / shahar qidirish..."
                className="h-8 pl-8 pr-7 text-xs"
              />
              {searchDistrict && (
                <button
                  type="button"
                  onClick={() => setSearchDistrict('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="Qidiruvni tozalash"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <UnifiedRefreshButton onRefresh={handleRefresh} />

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsFullscreen((v) => !v)}
              className="h-8 w-8 cursor-pointer"
              title={isFullscreen ? 'Oddiy ekran' : 'To‘liq ekran'}
              aria-label={isFullscreen ? 'Oddiy ekran' : 'To‘liq ekran'}
            >
              {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-border/60">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="unified-report-date-from"
                className="text-xs font-medium text-muted-foreground"
              >
                Boshlanish:
              </label>
              <Input
                id="unified-report-date-from"
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="h-8 w-40 text-xs font-mono"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="unified-report-date-to"
                className="text-xs font-medium text-muted-foreground"
              >
                Tugash:
              </label>
              <Input
                id="unified-report-date-to"
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="h-8 w-40 text-xs font-mono"
              />
            </div>
          </div>
        )}

        <DistrictReportFiltersBar
          idPrefix="unified-report"
          minAmount={minAmount}
          maxAmount={maxAmount}
          onAmountRangeCommit={(nextMin, nextMax) => {
            setMinAmount(nextMin);
            setMaxAmount(nextMax);
          }}
          crimeId=""
          onCrimeIdChange={() => {}}
          crimeMethodId=""
          onCrimeMethodIdChange={() => {}}
          showCrimeFilters={false}
          activeChips={activeFilterChips}
          onClearAll={() => {
            setMinAmount('');
            setMaxAmount('');
          }}
        />
      </Card>

      <UnifiedDistrictReportTable
        queryParams={queryParams}
        period={period}
        dateRange={dateRange}
        searchQuery={searchDistrict}
      />
    </div>
  );
}
export default UnifiedDistrictReportTab;
