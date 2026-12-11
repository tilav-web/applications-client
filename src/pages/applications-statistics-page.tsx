import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  Hand,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  Fragment,
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';

import {
  DistrictReportFiltersBar,
  ReportFilterSelect,
} from '@/components/reports/district-report-filters';
import {
  type ActiveFilterChipItem,
  EMPTY_CRIMES_LIST,
  EMPTY_METHODS_LIST,
  formatAmountChipLabel,
  parseFilterAmountInput,
} from '@/components/reports/district-report-filters.util';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PeriodFilterControl } from '@/components/ui/period-filter-control';
import { toast } from '@/components/ui/sonner';
import {
  applicationsApi,
  crimeMethodsApi,
  crimesApi,
  type DistrictReportCrimeMeta,
  type DistrictReportRow,
} from '@/lib/api';
import {
  type CalendarPeriodKey,
  createDefaultWeekSelection,
  formatLocalDateISO,
  resolveCalendarPeriodParams,
  type WeekSelection,
} from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

const VALID_STORED_PERIODS: CalendarPeriodKey[] = ['today', 'week', 'month', 'year', 'all'];
type SortField =
  | 'default'
  | 'districtName'
  | 'totalCount'
  | 'repeatCount'
  | 'slaOverdueCount'
  | 'informedCount'
  | 'totalLoss'
  | `crime:${string}`
  | `method:${string}:${string}`;

const EMPTY_CRIME_CATALOG: DistrictReportCrimeMeta[] = [];
const EMPTY_REPORT_ROWS: DistrictReportRow[] = [];
const PERIOD_STORAGE_KEY = 'uvd_app_district_report_period';

function formatNumber(val?: number | null): string {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(val || 0));
}

function formatCurrency(val?: number | null): string {
  if (!val) return '0 UZS';
  return `${formatNumber(val)} UZS`;
}

export function ApplicationsStatisticsPage() {
  const navigate = useNavigate();

  const nowRef = useMemo(() => new Date(), []);
  const currentYear = nowRef.getFullYear();

  const [period, setPeriod] = useState<CalendarPeriodKey>(() => {
    try {
      const saved = window.localStorage.getItem(PERIOD_STORAGE_KEY) as CalendarPeriodKey | null;
      if (saved && VALID_STORED_PERIODS.includes(saved)) {
        return saved;
      }
    } catch {
      // ignore storage failure
    }
    return 'month';
  });
  const [week, setWeek] = useState<WeekSelection>(() => createDefaultWeekSelection());
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(nowRef.getMonth());
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [searchDistrict, setSearchDistrict] = useState('');

  // Qaysi tuman qatori pastga kengaytirilgan (accordion ichidagi usullar tahlili)
  const [expandedRowIds, setExpandedRowIds] = useState<string[]>([]);
  // Qaysi jinoyat turlari ustunlari kengaytirilgan (usullari alohida ustunlarda ko'rinadi)
  const [expandedCrimeIds, setExpandedCrimeIds] = useState<string[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Jadvalni sichqoncha bilan ushlab chap/o'ngga surish (drag-to-scroll)
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const suppressClickRef = useRef(false);
  const [scrollNav, setScrollNav] = useState({
    hasOverflow: false,
    canLeft: false,
    canRight: false,
  });

  const syncTableScrollState = useCallback(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const hasOverflow = maxScroll > 2;
    const canLeft = el.scrollLeft > 2;
    const canRight = el.scrollLeft < maxScroll - 2;
    setScrollNav((prev) =>
      prev.hasOverflow === hasOverflow && prev.canLeft === canLeft && prev.canRight === canRight
        ? prev
        : { hasOverflow, canLeft, canRight },
    );
  }, []);

  const scrollTableHorizontally = useCallback((delta: number) => {
    const el = tableScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  const handleTableMouseDown = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = tableScrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select')) return;

    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
  }, []);

  const handleTableClickCapture = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const drag = dragStateRef.current;
      if (!drag.active) return;
      const el = tableScrollRef.current;
      if (!el) return;

      const dx = e.clientX - drag.startX;
      if (!drag.moved && Math.abs(dx) > 5) {
        drag.moved = true;
        window.getSelection()?.removeAllRanges();
        el.classList.add('cursor-grabbing', 'select-none');
      }
      if (drag.moved) {
        e.preventDefault();
        el.scrollLeft = drag.startScrollLeft - dx;
      }
    };

    const handleMouseUp = () => {
      const drag = dragStateRef.current;
      if (!drag.active) return;
      const el = tableScrollRef.current;
      if (drag.moved) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
      drag.active = false;
      drag.moved = false;
      el?.classList.remove('cursor-grabbing', 'select-none');
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
    };
  }, []);

  const [sortField, setSortField] = useState<SortField>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Statistika filtrlari
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [crimeId, setCrimeId] = useState('');
  const [crimeMethodId, setCrimeMethodId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [repeatType, setRepeatType] = useState('');
  const [hasCriminalCase, setHasCriminalCase] = useState('');
  const [slaFilter, setSlaFilter] = useState('');
  const [informed, setInformed] = useState('');

  const { data: crimesRes } = useQuery({
    queryKey: queryKeys.references.crimesSelect,
    queryFn: () => crimesApi.getAll({ limit: 100 }),
    staleTime: 5 * 60_000,
  });
  const applicationCrimes = useMemo(
    () =>
      (crimesRes?.items ?? EMPTY_CRIMES_LIST).filter((c) => !c.scope || c.scope === 'APPLICATION'),
    [crimesRes?.items],
  );

  const { data: crimeMethodsRes } = useQuery({
    queryKey: ['crime-methods-active', crimeId || null],
    queryFn: () => crimeMethodsApi.getAllActive(crimeId || undefined),
    staleTime: 5 * 60_000,
  });
  const crimeMethods = crimeMethodsRes ?? EMPTY_METHODS_LIST;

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
      crime_id: crimeId || undefined,
      crime_method_id: crimeMethodId || undefined,
      status: statusFilter || undefined,
      repeat_type: repeatType || undefined,
      has_criminal_case: hasCriminalCase || undefined,
      sla_filter: slaFilter || undefined,
      informed: informed || undefined,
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
    crimeId,
    crimeMethodId,
    statusFilter,
    repeatType,
    hasCriminalCase,
    slaFilter,
    informed,
  ]);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: queryKeys.applications.districtReport(queryParams),
    queryFn: () => applicationsApi.getDistrictReport(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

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

  const toggleExpandRow = (districtId: string) => {
    setExpandedRowIds((prev) =>
      prev.includes(districtId) ? prev.filter((id) => id !== districtId) : [...prev, districtId],
    );
  };

  const toggleExpandCrime = (targetCrimeId: string) => {
    setExpandedCrimeIds((prev) =>
      prev.includes(targetCrimeId)
        ? prev.filter((id) => id !== targetCrimeId)
        : [...prev, targetCrimeId],
    );
  };

  const crimeCatalog = data?.crimeCatalog ?? EMPTY_CRIME_CATALOG;

  const expandedCrimeSet = useMemo(() => {
    if (expandedCrimeIds.length === 0) return new Set<string>();
    const expandableIds = new Set(
      crimeCatalog.filter((c) => c.methods.length > 0).map((c) => c.id),
    );
    return new Set(expandedCrimeIds.filter((id) => expandableIds.has(id)));
  }, [expandedCrimeIds, crimeCatalog]);

  const hasExpandedCrime = expandedCrimeSet.size > 0;

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortDir === 'desc') {
        setSortDir('asc');
      } else {
        setSortField('default');
        setSortDir('desc');
      }
      return;
    }
    setSortField(field);
    setSortDir(field === 'districtName' ? 'asc' : 'desc');
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-40 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-primary shrink-0" />
    ) : (
      <ArrowDown className="h-3 w-3 text-primary shrink-0" />
    );
  };

  const filteredSortedRows = useMemo(() => {
    const rawRows = data?.rows ?? EMPTY_REPORT_ROWS;
    const q = searchDistrict.trim().toLowerCase();
    const filtered = q
      ? rawRows.filter((r) => r.districtName.toLowerCase().includes(q))
      : [...rawRows];

    if (sortField === 'default') return filtered;

    const getVal = (row: DistrictReportRow): number | string => {
      if (sortField === 'districtName') return row.districtName.toLowerCase();
      if (sortField.startsWith('crime:')) {
        const cid = sortField.slice('crime:'.length);
        return row.crimeCounts[cid] || 0;
      }
      if (sortField.startsWith('method:')) {
        const rest = sortField.slice('method:'.length);
        const sepIdx = rest.indexOf(':');
        if (sepIdx !== -1) {
          const cid = rest.slice(0, sepIdx);
          const mid = rest.slice(sepIdx + 1);
          return row.methodCounts[cid]?.[mid] || 0;
        }
      }
      return row[sortField as keyof DistrictReportRow] as number;
    };

    return filtered.sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === 'string' && typeof vb === 'string') {
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      const na = Number(va || 0);
      const nb = Number(vb || 0);
      return sortDir === 'asc' ? na - nb : nb - na;
    });
  }, [data?.rows, searchDistrict, sortField, sortDir]);

  const navigateToApplications = (extra: {
    districtId?: string;
    crimeId?: string;
    crimeMethodId?: string;
    status?: string;
    repeatType?: string;
    slaFilter?: string;
    hasCriminalCase?: 'true' | 'false';
  }) => {
    const params = new URLSearchParams();
    if (extra.districtId && extra.districtId !== '__UNASSIGNED__') {
      params.set('district_id', extra.districtId);
    }
    const effectiveCrimeId = extra.crimeId ?? crimeId;
    const effectiveMethodId = extra.crimeMethodId ?? crimeMethodId;
    const effectiveStatus = extra.status ?? statusFilter;
    const effectiveRepeat = extra.repeatType ?? repeatType;
    const effectiveSla = extra.slaFilter ?? slaFilter;
    const effectiveHasCc = extra.hasCriminalCase ?? hasCriminalCase;

    if (effectiveCrimeId) params.set('crime_id', effectiveCrimeId);
    if (effectiveMethodId) params.set('crime_method_id', effectiveMethodId);
    if (effectiveStatus) params.set('status', effectiveStatus);
    if (effectiveRepeat) params.set('repeat_type', effectiveRepeat);
    if (effectiveSla) params.set('sla_filter', effectiveSla);
    if (effectiveHasCc) params.set('has_criminal_case', effectiveHasCc);
    if (informed) params.set('informed', informed);

    const parsedMin = parseFilterAmountInput(minAmount);
    const parsedMax = parseFilterAmountInput(maxAmount);
    if (parsedMin !== undefined) params.set('min_amount', String(parsedMin));
    if (parsedMax !== undefined) params.set('max_amount', String(parsedMax));

    const displayedStart = queryParams.startDate || data?.startDate?.slice(0, 10);
    const displayedEnd = queryParams.endDate || data?.endDate?.slice(0, 10);
    if (period !== 'all' && displayedStart && displayedEnd) {
      params.set('date_from', displayedStart);
      params.set('date_to', displayedEnd);
    }
    const qs = params.toString();
    navigate(qs ? `/applications?${qs}` : '/applications');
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
    if (crimeId) {
      const c = applicationCrimes.find((item) => item.id === crimeId);
      chips.push({
        key: 'crime',
        label: `Jinoyat: ${c ? c.title || c.article : crimeId}`,
        onClear: () => {
          setCrimeId('');
          setCrimeMethodId('');
        },
      });
    }
    if (crimeMethodId) {
      const m = crimeMethods.find((item) => item.id === crimeMethodId);
      chips.push({
        key: 'method',
        label: `Usul: ${m ? m.name : crimeMethodId}`,
        onClear: () => setCrimeMethodId(''),
      });
    }
    if (statusFilter) {
      const statusLabels: Record<string, string> = {
        NEW: 'Yangi',
        IN_PROGRESS: 'Jarayonda',
        RESOLVED: 'Hal qilindi',
        REJECTED: 'Rad etildi',
      };
      chips.push({
        key: 'status',
        label: `Holat: ${statusLabels[statusFilter] || statusFilter}`,
        onClear: () => setStatusFilter(''),
      });
    }
    if (repeatType) {
      const repeatLabels: Record<string, string> = {
        PRIMARY: 'Birlamchi',
        ALL_REPEAT: 'Barcha takroriy',
        REPEAT: 'Takroriy',
        DUPLICATE: 'Dublikat',
        SUPPLEMENTAL: 'Qo‘shimcha',
      };
      chips.push({
        key: 'repeat',
        label: `Turi: ${repeatLabels[repeatType] || repeatType}`,
        onClear: () => setRepeatType(''),
      });
    }
    if (hasCriminalCase) {
      chips.push({
        key: 'criminal_case',
        label: hasCriminalCase === 'true' ? 'J/I: Qo‘zg‘atilgan' : 'J/I: Qo‘zg‘atilmagan',
        onClear: () => setHasCriminalCase(''),
      });
    }
    if (slaFilter === 'overdue') {
      chips.push({
        key: 'sla',
        label: 'SLA: Muddati o‘tgan',
        onClear: () => setSlaFilter(''),
      });
    }
    if (informed) {
      chips.push({
        key: 'informed',
        label: informed === 'true' ? 'Targ‘ibot: Qilingan' : 'Targ‘ibot: Qilinmagan',
        onClear: () => setInformed(''),
      });
    }
    return chips;
  }, [
    minAmount,
    maxAmount,
    crimeId,
    crimeMethodId,
    statusFilter,
    repeatType,
    hasCriminalCase,
    slaFilter,
    informed,
    applicationCrimes,
    crimeMethods,
  ]);

  const clearAllReportFilters = () => {
    setMinAmount('');
    setMaxAmount('');
    setCrimeId('');
    setCrimeMethodId('');
    setStatusFilter('');
    setRepeatType('');
    setHasCriminalCase('');
    setSlaFilter('');
    setInformed('');
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      toast.info('Excel hisoboti shakllantirilmoqda...');
      const blob = await applicationsApi.exportDistrictReportExcel({
        ...queryParams,
        expandedCrimeIds: Array.from(expandedCrimeSet),
      });
      const url = window.URL.createObjectURL(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      const periodTag =
        period === 'month'
          ? `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`
          : period === 'year'
            ? String(selectedYear)
            : period;
      const today = formatLocalDateISO(new Date());
      a.download = `Arizalar_Tumanlar_Statistikasi_${periodTag}_${today}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Excel hisoboti yuklab olindi');
    } catch (err) {
      toast.error(`Excel yuklashda xatolik: ${getErrorMessage(err)}`);
    } finally {
      setIsExporting(false);
    }
  };

  const summary = data?.summary;
  const showUnspecifiedCrimeCol = (summary?.unspecifiedCrimeCount || 0) > 0;
  const displayedStartDate = queryParams.startDate || data?.startDate;
  const displayedEndDate = queryParams.endDate || data?.endDate;

  const getCrimeColSpan = (crime: DistrictReportCrimeMeta) => {
    if (!expandedCrimeSet.has(crime.id) || crime.methods.length === 0) return 1;
    return 1 + crime.methods.length + (crime.unspecifiedMethodCount > 0 ? 1 : 0);
  };

  const crimeGroupColSpan = useMemo(
    () =>
      crimeCatalog.reduce(
        (sum, crime) =>
          sum +
          (expandedCrimeSet.has(crime.id) && crime.methods.length > 0
            ? 1 + crime.methods.length + (crime.unspecifiedMethodCount > 0 ? 1 : 0)
            : 1),
        0,
      ) + (showUnspecifiedCrimeCol ? 1 : 0),
    [crimeCatalog, expandedCrimeSet, showUnspecifiedCrimeCol],
  );

  const totalTableColSpan = 11 + crimeGroupColSpan;
  const topFixedRowSpan = hasExpandedCrime ? 3 : 2;
  const subHeaderRowSpan = hasExpandedCrime ? 2 : 1;

  useEffect(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    syncTableScrollState();
    const ro = new ResizeObserver(() => syncTableScrollState());
    ro.observe(el);
    const tableEl = el.querySelector('table');
    if (tableEl) ro.observe(tableEl);
    return () => ro.disconnect();
  }, [syncTableScrollState, crimeGroupColSpan, isFullscreen, isLoading]);

  return (
    <div
      className={cn(
        'w-full min-w-0 space-y-4',
        isFullscreen && 'fixed inset-0 z-50 bg-background p-4 sm:p-6 overflow-y-auto',
      )}
    >
      {/* 1. YUQORI BOSHQARUV PANELI: DAVR FILTRI, QIDIRUV VA EKSPORT */}
      <Card className="p-3 gap-2.5 border-border/80 bg-card shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Davr tugmalari (Bugun, Hafta, Oy, Yil, Barchasi, Maxsus sana) */}
          <PeriodFilterControl
            period={period}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            currentYear={currentYear}
            displayedStartDate={displayedStartDate}
            displayedEndDate={displayedEndDate}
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

          {/* Qidiruv, Yangilash, Excel, To'liq ekran */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                id="district-report-search"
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

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="h-8 gap-1.5 text-xs cursor-pointer"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
              <span>Yangilash</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              disabled={isExporting || isLoading}
              className="h-8 gap-1.5 text-xs border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span>Excel (.xlsx)</span>
            </Button>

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

        {/* Maxsus sana oralig'i */}
        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-border/60">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="report-date-from"
                className="text-xs font-medium text-muted-foreground"
              >
                Boshlanish:
              </label>
              <Input
                id="report-date-from"
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="h-8 w-40 text-xs font-mono"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor="report-date-to" className="text-xs font-medium text-muted-foreground">
                Tugash:
              </label>
              <Input
                id="report-date-to"
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="h-8 w-40 text-xs font-mono"
              />
            </div>
          </div>
        )}

        <DistrictReportFiltersBar
          idPrefix="app-report"
          minAmount={minAmount}
          maxAmount={maxAmount}
          onAmountRangeCommit={(nextMin, nextMax) => {
            setMinAmount(nextMin);
            setMaxAmount(nextMax);
          }}
          crimeId={crimeId}
          onCrimeIdChange={setCrimeId}
          crimeMethodId={crimeMethodId}
          onCrimeMethodIdChange={setCrimeMethodId}
          crimes={applicationCrimes}
          crimeMethods={crimeMethods}
          crimeLabelMode="title"
          activeChips={activeFilterChips}
          onClearAll={clearAllReportFilters}
        >
          <ReportFilterSelect
            id="app-report-status"
            label="Ariza holati"
            value={statusFilter}
            onChange={setStatusFilter}
          >
            <option value="">Barchasi</option>
            <option value="NEW">Yangi</option>
            <option value="IN_PROGRESS">Jarayonda</option>
            <option value="RESOLVED">Hal qilindi</option>
            <option value="REJECTED">Rad etildi</option>
          </ReportFilterSelect>

          <ReportFilterSelect
            id="app-report-repeat"
            label="Murojaat turi"
            value={repeatType}
            onChange={setRepeatType}
          >
            <option value="">Barchasi</option>
            <option value="PRIMARY">Birlamchi</option>
            <option value="ALL_REPEAT">Barcha takroriy</option>
            <option value="REPEAT">Takroriy</option>
            <option value="DUPLICATE">Dublikat</option>
            <option value="SUPPLEMENTAL">Qo‘shimcha</option>
          </ReportFilterSelect>

          <ReportFilterSelect
            id="app-report-criminal-case"
            label="Jinoyat ishi"
            value={hasCriminalCase}
            onChange={setHasCriminalCase}
          >
            <option value="">Barchasi</option>
            <option value="true">J/I qo‘zg‘atilgan</option>
            <option value="false">J/I qo‘zg‘atilmagan</option>
          </ReportFilterSelect>

          <ReportFilterSelect
            id="app-report-sla"
            label="Muddat (SLA)"
            value={slaFilter}
            onChange={setSlaFilter}
          >
            <option value="">Barchasi</option>
            <option value="overdue">Muddati o‘tganlar</option>
          </ReportFilterSelect>

          <ReportFilterSelect
            id="app-report-informed"
            label="Targ‘ibot holati"
            value={informed}
            onChange={setInformed}
          >
            <option value="">Barchasi</option>
            <option value="true">Targ‘ibot qilingan</option>
            <option value="false">Targ‘ibot qilinmagan</option>
          </ReportFilterSelect>
        </DistrictReportFiltersBar>
      </Card>

      {/* 2. ASOSIY TUMANLAR STATISTIKASI JADVALI (1-USTUN TUMANLAR, CHAPDAN O'NGGA STATISTIKA) */}
      <Card className="p-0 gap-0 overflow-hidden border-border/80 bg-card shadow-2xs">
        {scrollNav.hasOverflow && (
          <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Hand className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Jadvalni sichqoncha bilan ushlab chap/o‘ngga surishingiz mumkin</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!scrollNav.canLeft}
                onClick={() => scrollTableHorizontally(-420)}
                className="h-6 px-2 gap-1 text-[11px] cursor-pointer"
                aria-label="Chapga surish"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Chapga</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!scrollNav.canRight}
                onClick={() => scrollTableHorizontally(420)}
                className="h-6 px-2 gap-1 text-[11px] cursor-pointer"
                aria-label="O‘ngga surish"
              >
                <span>O‘ngga</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
        <div
          ref={tableScrollRef}
          onMouseDown={handleTableMouseDown}
          onClickCapture={handleTableClickCapture}
          onScroll={syncTableScrollState}
          className={cn('relative w-full overflow-x-auto', scrollNav.hasOverflow && 'cursor-grab')}
        >
          {isLoading && !data ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <span>Tumanlar statistikasi hisoblanmoqda...</span>
            </div>
          ) : (
            <table className="w-max min-w-full border-collapse text-xs text-center">
              <thead className="bg-card shadow-2xs">
                {/* 1-sarlavha qatori: Mantiqiy guruhlar */}
                <tr className="border-b border-border bg-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th
                    rowSpan={topFixedRowSpan}
                    className="sticky left-0 z-40 w-9 min-w-[36px] bg-muted border-r border-border px-1 py-2 text-center"
                    aria-label="Kengaytirish"
                  />
                  <th
                    rowSpan={topFixedRowSpan}
                    onClick={() => handleSort('districtName')}
                    className="sticky left-9 z-40 min-w-[190px] whitespace-nowrap bg-muted border-r border-border px-3.5 py-2 text-left text-foreground cursor-pointer hover:bg-muted/80 select-none shadow-[2px_0_6px_-2px_rgba(0,0,0,0.2)]"
                  >
                    <div className="flex items-center justify-between gap-2 whitespace-nowrap">
                      <span className="flex items-center gap-1.5 whitespace-nowrap">
                        <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                        Shahar / Tuman
                      </span>
                      {renderSortIcon('districtName')}
                    </div>
                  </th>

                  <th
                    colSpan={2}
                    className="border-r border-border bg-primary/10 text-primary py-1.5 px-2 whitespace-nowrap"
                  >
                    Umumiy
                  </th>

                  {(crimeCatalog.length > 0 || showUnspecifiedCrimeCol) && (
                    <th
                      colSpan={crimeGroupColSpan}
                      className="border-r border-border bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 py-1.5 px-2 whitespace-nowrap"
                    >
                      <div className="inline-flex items-center justify-center gap-2">
                        <span>Jinoyat Turlari</span>
                        {hasExpandedCrime && (
                          <button
                            type="button"
                            onClick={() => setExpandedCrimeIds([])}
                            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 transition-colors cursor-pointer"
                            title="Barcha kengaytirilgan usullarni yig‘ish"
                          >
                            <X className="h-2.5 w-2.5" />
                            <span>Yig‘ish</span>
                          </button>
                        )}
                      </div>
                    </th>
                  )}

                  <th
                    colSpan={4}
                    className="border-r border-border bg-amber-500/10 text-amber-700 dark:text-amber-300 py-1.5 px-2 whitespace-nowrap"
                  >
                    Tasnif va Nazorat
                  </th>

                  <th
                    colSpan={3}
                    className="bg-rose-500/10 text-rose-700 dark:text-rose-300 py-1.5 px-2 whitespace-nowrap"
                  >
                    Moliyaviy Zarar (UZS)
                  </th>
                </tr>

                {/* 2-sarlavha qatori: Aniq ustun nomlari */}
                <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold text-foreground">
                  <th
                    rowSpan={subHeaderRowSpan}
                    onClick={() => handleSort('totalCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                  >
                    <span className="inline-flex items-center gap-1">
                      Jami {renderSortIcon('totalCount')}
                    </span>
                  </th>
                  <th
                    rowSpan={subHeaderRowSpan}
                    className="border-r border-border px-2 py-2 whitespace-nowrap text-muted-foreground"
                  >
                    Ulush %
                  </th>

                  {crimeCatalog.map((crime) => {
                    const canExpand = crime.methods.length > 0;
                    const isExpanded = canExpand && expandedCrimeSet.has(crime.id);

                    if (isExpanded) {
                      return (
                        <th
                          key={`sub-${crime.id}`}
                          colSpan={getCrimeColSpan(crime)}
                          onClick={() => toggleExpandCrime(crime.id)}
                          title="Usullarni yig‘ish uchun bosing"
                          className="border-r border-border bg-indigo-500/15 px-3.5 py-2 text-xs font-bold whitespace-nowrap cursor-pointer hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 select-none transition-colors"
                        >
                          <span className="inline-flex items-center justify-center gap-2">
                            <ChevronDown className="h-4 w-4 shrink-0" />
                            <span>{crime.label}</span>
                            <span className="rounded bg-indigo-500/25 px-2 py-0.5 text-[11px] font-mono font-semibold">
                              {crime.methods.length} usul
                            </span>
                          </span>
                        </th>
                      );
                    }

                    return (
                      <th
                        key={`sub-${crime.id}`}
                        rowSpan={subHeaderRowSpan}
                        onClick={() =>
                          canExpand ? toggleExpandCrime(crime.id) : handleSort(`crime:${crime.id}`)
                        }
                        title={
                          canExpand
                            ? `${crime.label} usullarini ochish (${crime.methods.length} ta)`
                            : `${crime.label} bo‘yicha saralash`
                        }
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-indigo-500/10 select-none transition-colors group"
                      >
                        <span className="inline-flex items-center gap-1">
                          {canExpand && (
                            <ChevronRight className="h-3 w-3 text-indigo-500 dark:text-indigo-400 shrink-0 transition-transform group-hover:translate-x-0.5" />
                          )}
                          <span>{crime.label}</span>
                          {canExpand ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSort(`crime:${crime.id}`);
                              }}
                              className="p-0.5 -mr-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                              title={`${crime.label} bo‘yicha saralash`}
                              aria-label={`${crime.label} bo‘yicha saralash`}
                            >
                              {renderSortIcon(`crime:${crime.id}`)}
                            </button>
                          ) : (
                            renderSortIcon(`crime:${crime.id}`)
                          )}
                        </span>
                      </th>
                    );
                  })}

                  {showUnspecifiedCrimeCol && (
                    <th
                      rowSpan={subHeaderRowSpan}
                      className="border-r border-border px-2.5 py-2 whitespace-nowrap text-muted-foreground"
                    >
                      Belgilanmagan
                    </th>
                  )}

                  <th
                    rowSpan={subHeaderRowSpan}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap text-muted-foreground"
                  >
                    Birlamchi
                  </th>
                  <th
                    rowSpan={subHeaderRowSpan}
                    onClick={() => handleSort('repeatCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Takroriy {renderSortIcon('repeatCount')}
                    </span>
                  </th>
                  <th
                    rowSpan={subHeaderRowSpan}
                    onClick={() => handleSort('slaOverdueCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      SLA o‘tgan {renderSortIcon('slaOverdueCount')}
                    </span>
                  </th>
                  <th
                    rowSpan={subHeaderRowSpan}
                    onClick={() => handleSort('informedCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Targ‘ibot {renderSortIcon('informedCount')}
                    </span>
                  </th>

                  <th
                    rowSpan={subHeaderRowSpan}
                    onClick={() => handleSort('totalLoss')}
                    className="border-r border-border px-3 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Jami zarar {renderSortIcon('totalLoss')}
                    </span>
                  </th>
                  <th
                    rowSpan={subHeaderRowSpan}
                    className="border-r border-border px-3 py-2 whitespace-nowrap text-muted-foreground"
                  >
                    Fosh etilgan zarar
                  </th>
                  <th
                    rowSpan={subHeaderRowSpan}
                    className="px-3 py-2 whitespace-nowrap text-muted-foreground"
                  >
                    O‘rtacha zarar
                  </th>
                </tr>

                {/* 3-sarlavha qatori: Kengaytirilgan jinoyat turlarining sodir etish usullari */}
                {hasExpandedCrime && (
                  <tr className="border-b border-border bg-indigo-500/[0.06] text-xs font-semibold text-foreground">
                    {crimeCatalog.map((crime) => {
                      if (!expandedCrimeSet.has(crime.id) || crime.methods.length === 0) {
                        return null;
                      }
                      return (
                        <Fragment key={`methods-hdr-${crime.id}`}>
                          <th
                            onClick={() => handleSort(`crime:${crime.id}`)}
                            className="min-w-[78px] border-r border-border bg-indigo-500/12 px-3 py-2.5 whitespace-nowrap cursor-pointer hover:bg-indigo-500/20 font-bold text-indigo-700 dark:text-indigo-200 select-none"
                          >
                            <span className="inline-flex items-center gap-1">
                              Jami {renderSortIcon(`crime:${crime.id}`)}
                            </span>
                          </th>
                          {crime.methods.map((method) => {
                            const methodSortKey: SortField = `method:${crime.id}:${method.id}`;
                            return (
                              <th
                                key={`method-hdr-${crime.id}-${method.id}`}
                                onClick={() => handleSort(methodSortKey)}
                                title={method.name}
                                className="min-w-[145px] max-w-[205px] border-r border-border px-3 py-2 whitespace-normal break-words text-center leading-snug cursor-pointer hover:bg-indigo-500/15 select-none align-middle"
                              >
                                <span className="inline-flex items-center justify-center gap-1 whitespace-normal">
                                  <span className="line-clamp-4">{method.name}</span>
                                  {renderSortIcon(methodSortKey)}
                                </span>
                              </th>
                            );
                          })}
                          {crime.unspecifiedMethodCount > 0 && (
                            <th
                              onClick={() => handleSort(`method:${crime.id}:__unspecified`)}
                              title="Usul ko‘rsatilmagan"
                              className="min-w-[125px] border-r border-border px-3 py-2.5 whitespace-nowrap text-muted-foreground cursor-pointer hover:bg-indigo-500/15 select-none"
                            >
                              <span className="inline-flex items-center gap-1">
                                Ko‘rsatilmagan {renderSortIcon(`method:${crime.id}:__unspecified`)}
                              </span>
                            </th>
                          )}
                        </Fragment>
                      );
                    })}
                  </tr>
                )}
              </thead>

              <tbody className="divide-y divide-border/70">
                {filteredSortedRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={totalTableColSpan}
                      className="py-10 text-center text-muted-foreground"
                    >
                      Mos tuman topilmadi
                    </td>
                  </tr>
                ) : (
                  filteredSortedRows.map((row) => {
                    const isRowExpanded = expandedRowIds.includes(row.districtId);

                    return (
                      <Fragment key={row.districtId}>
                        <tr
                          className={cn(
                            'transition-colors hover:bg-primary/[0.04]',
                            isRowExpanded && 'bg-primary/[0.04]',
                          )}
                        >
                          {/* Kengaytirish tugmasi */}
                          <td className="sticky left-0 z-20 bg-card border-r border-border px-1 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => toggleExpandRow(row.districtId)}
                              className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                              aria-label={`${row.districtName} batafsil usullar`}
                              title="Usullar va tahlilni ochish"
                            >
                              {isRowExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-primary" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>

                          {/* 1-ustun: Tuman nomi */}
                          <td className="sticky left-9 z-20 bg-card border-r border-border px-3.5 py-2 text-left font-semibold whitespace-nowrap shadow-[2px_0_6px_-2px_rgba(0,0,0,0.2)]">
                            <button
                              type="button"
                              onClick={() => navigateToApplications({ districtId: row.districtId })}
                              className="inline-flex items-center gap-1.5 text-foreground hover:text-primary hover:underline cursor-pointer group"
                              title={`${row.districtName} arizalarini ko‘rish`}
                            >
                              <span>{row.districtName}</span>
                              <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 text-primary shrink-0" />
                            </button>
                          </td>

                          {/* Jami & Ulush */}
                          <td className="border-r border-border px-2.5 py-2 font-mono font-bold text-primary">
                            {row.totalCount > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToApplications({ districtId: row.districtId })
                                }
                                className="hover:underline cursor-pointer"
                              >
                                {formatNumber(row.totalCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/50">0</span>
                            )}
                          </td>
                          <td className="border-r border-border px-2 py-2 font-mono text-muted-foreground">
                            {row.sharePercent.toFixed(1)}%
                          </td>

                          {/* Jinoyat turlari (va kengaytirilgan bo'lsa ularning usullari) */}
                          {crimeCatalog.map((crime) => {
                            const count = row.crimeCounts[crime.id] || 0;
                            const isExpanded =
                              crime.methods.length > 0 && expandedCrimeSet.has(crime.id);
                            const distMethodMap = row.methodCounts[crime.id];

                            return (
                              <Fragment key={`${row.districtId}-${crime.id}`}>
                                <td
                                  className={cn(
                                    'border-r border-border px-2.5 py-2 font-mono',
                                    isExpanded && 'bg-indigo-500/[0.06]',
                                  )}
                                >
                                  {count > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigateToApplications({
                                          districtId: row.districtId,
                                          crimeId: crime.id,
                                        })
                                      }
                                      className="font-semibold text-foreground hover:text-primary hover:underline cursor-pointer"
                                    >
                                      {formatNumber(count)}
                                    </button>
                                  ) : (
                                    <span className="text-muted-foreground/40">0</span>
                                  )}
                                </td>

                                {isExpanded &&
                                  crime.methods.map((method) => {
                                    const mCount = distMethodMap?.[method.id] || 0;
                                    return (
                                      <td
                                        key={`${row.districtId}-${crime.id}-${method.id}`}
                                        className="border-r border-border bg-indigo-500/[0.025] px-3 py-2.5 font-mono text-[13px]"
                                      >
                                        {mCount > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              navigateToApplications({
                                                districtId: row.districtId,
                                                crimeId: crime.id,
                                                crimeMethodId: method.id,
                                              })
                                            }
                                            className="font-bold text-indigo-600 dark:text-indigo-300 hover:text-primary hover:underline cursor-pointer"
                                            title={`${row.districtName} — ${crime.label}: ${method.name}`}
                                          >
                                            {formatNumber(mCount)}
                                          </button>
                                        ) : (
                                          <span className="text-muted-foreground/35">0</span>
                                        )}
                                      </td>
                                    );
                                  })}

                                {isExpanded && crime.unspecifiedMethodCount > 0 && (
                                  <td className="border-r border-border bg-indigo-500/[0.025] px-3 py-2.5 font-mono text-[13px] text-muted-foreground">
                                    {(distMethodMap?.__unspecified || 0) > 0 ? (
                                      formatNumber(distMethodMap.__unspecified)
                                    ) : (
                                      <span className="text-muted-foreground/35">0</span>
                                    )}
                                  </td>
                                )}
                              </Fragment>
                            );
                          })}

                          {showUnspecifiedCrimeCol && (
                            <td className="border-r border-border px-2.5 py-2 font-mono text-muted-foreground">
                              {row.unspecifiedCrimeCount > 0
                                ? formatNumber(row.unspecifiedCrimeCount)
                                : '0'}
                            </td>
                          )}

                          {/* Nazorat & Tasnif */}
                          <td className="border-r border-border px-2.5 py-2 font-mono text-muted-foreground">
                            {formatNumber(row.primaryCount)}
                          </td>
                          <td className="border-r border-border px-2.5 py-2 font-mono">
                            {row.repeatCount > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToApplications({
                                    districtId: row.districtId,
                                    repeatType: 'REPEAT',
                                  })
                                }
                                className="text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                              >
                                {formatNumber(row.repeatCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/40">0</span>
                            )}
                          </td>
                          <td className="border-r border-border px-2.5 py-2 font-mono">
                            {row.slaOverdueCount > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToApplications({
                                    districtId: row.districtId,
                                    slaFilter: 'overdue',
                                  })
                                }
                                className="px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-600 dark:text-rose-400 font-bold hover:underline cursor-pointer"
                              >
                                {formatNumber(row.slaOverdueCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/40">0</span>
                            )}
                          </td>
                          <td className="border-r border-border px-2.5 py-2 font-mono text-muted-foreground">
                            {row.informedCount > 0
                              ? `${row.informedCount} (${row.awarenessRate}%)`
                              : '0'}
                          </td>

                          {/* Moliyaviy zarar */}
                          <td className="border-r border-border px-3 py-2 font-mono font-semibold text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                            {row.totalLoss > 0 ? formatNumber(row.totalLoss) : '0'}
                          </td>
                          <td className="border-r border-border px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400 text-right whitespace-nowrap">
                            {row.resolvedLoss > 0 ? formatNumber(row.resolvedLoss) : '0'}
                          </td>
                          <td className="px-3 py-2 font-mono text-muted-foreground text-right whitespace-nowrap">
                            {row.avgLoss > 0 ? formatNumber(row.avgLoss) : '0'}
                          </td>
                        </tr>

                        {/* KENGAYTIRILGAN QATOR: SHU TUMANNING BARCHA JINOYAT USULLARI KESIMI */}
                        {isRowExpanded && (
                          <tr className="bg-muted/25">
                            <td colSpan={totalTableColSpan} className="p-0 text-left">
                              <DistrictExpandedMethodsDrawer
                                row={row}
                                crimeCatalog={crimeCatalog}
                                onOpenFiltered={(crimeId, crimeMethodId) =>
                                  navigateToApplications({
                                    districtId: row.districtId,
                                    crimeId,
                                    crimeMethodId,
                                  })
                                }
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </tbody>

              {/* JAMI (VILOYAT BO'YICHA YIG'MA QATOR) */}
              {summary && (
                <tfoot className="bg-muted/95 border-t-2 border-border font-bold text-foreground shadow-inner">
                  <tr>
                    <td className="sticky left-0 z-40 bg-muted border-r border-border px-1 py-2.5" />
                    <td className="sticky left-9 z-40 bg-muted border-r border-border px-3.5 py-2.5 text-left whitespace-nowrap shadow-[2px_0_6px_-2px_rgba(0,0,0,0.2)]">
                      JAMI (Viloyat)
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono text-primary">
                      {formatNumber(summary.totalCount)}
                    </td>
                    <td className="border-r border-border px-2 py-2.5 font-mono">100%</td>

                    {crimeCatalog.map((crime) => {
                      const isExpanded = crime.methods.length > 0 && expandedCrimeSet.has(crime.id);
                      const sumMethodMap = summary.methodCounts?.[crime.id];

                      return (
                        <Fragment key={`sum-${crime.id}`}>
                          <td
                            className={cn(
                              'border-r border-border px-2.5 py-2.5 font-mono',
                              isExpanded && 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-200',
                            )}
                          >
                            {formatNumber(summary.crimeCounts[crime.id] || 0)}
                          </td>
                          {isExpanded &&
                            crime.methods.map((method) => (
                              <td
                                key={`sum-${crime.id}-${method.id}`}
                                className="border-r border-border bg-indigo-500/[0.06] px-3 py-2.5 font-mono text-[13px] text-indigo-700 dark:text-indigo-300"
                              >
                                {formatNumber(sumMethodMap?.[method.id] ?? method.count ?? 0)}
                              </td>
                            ))}
                          {isExpanded && crime.unspecifiedMethodCount > 0 && (
                            <td className="border-r border-border bg-indigo-500/[0.06] px-3 py-2.5 font-mono text-[13px] text-muted-foreground">
                              {formatNumber(
                                sumMethodMap?.__unspecified ?? crime.unspecifiedMethodCount ?? 0,
                              )}
                            </td>
                          )}
                        </Fragment>
                      );
                    })}

                    {showUnspecifiedCrimeCol && (
                      <td className="border-r border-border px-2.5 py-2.5 font-mono">
                        {formatNumber(summary.unspecifiedCrimeCount)}
                      </td>
                    )}

                    <td className="border-r border-border px-2.5 py-2.5 font-mono">
                      {formatNumber(summary.primaryCount)}
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono">
                      {formatNumber(summary.repeatCount)}
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono text-rose-600 dark:text-rose-400">
                      {formatNumber(summary.slaOverdueCount)}
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono">
                      {summary.informedCount} ({summary.awarenessRate}%)
                    </td>

                    <td className="border-r border-border px-3 py-2.5 font-mono text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                      {formatNumber(summary.totalLoss)}
                    </td>
                    <td className="border-r border-border px-3 py-2.5 font-mono text-emerald-600 dark:text-emerald-400 text-right whitespace-nowrap">
                      {formatNumber(summary.resolvedLoss)}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">
                      {formatNumber(summary.avgLoss)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}

interface DistrictExpandedMethodsDrawerProps {
  row: DistrictReportRow;
  crimeCatalog: DistrictReportCrimeMeta[];
  onOpenFiltered: (crimeId?: string, crimeMethodId?: string) => void;
}

function DistrictExpandedMethodsDrawer({
  row,
  crimeCatalog,
  onOpenFiltered,
}: DistrictExpandedMethodsDrawerProps) {
  return (
    <div className="p-3 sm:p-4 border-t border-b border-primary/20 bg-background/80 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-semibold text-primary border-primary/40">
            {row.districtName}
          </Badge>
          <span className="text-xs text-muted-foreground">
            Jami{' '}
            <strong className="font-mono text-foreground">{formatNumber(row.totalCount)}</strong> ta
            murojaat bo‘yicha jinoyat turlari va usullari kesimi
          </span>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onOpenFiltered(undefined, undefined)}
          className="h-7 gap-1.5 text-[11px] cursor-pointer"
        >
          <span>Shu tuman arizalarini ochish</span>
          <ExternalLink className="h-3 w-3" />
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {crimeCatalog.map((crime) => {
          const crimeTotal = row.crimeCounts[crime.id] || 0;
          const distMethodMap = row.methodCounts[crime.id] || {};
          const methodEntries = crime.methods
            .map((m) => ({ method: m, count: distMethodMap[m.id] || 0 }))
            .filter((x) => x.count > 0)
            .sort((a, b) => b.count - a.count);
          const unspecCount = distMethodMap.__unspecified || 0;

          return (
            <div
              key={crime.id}
              className="rounded-lg border border-border/80 bg-card p-3 space-y-2 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5">
                <button
                  type="button"
                  onClick={() => onOpenFiltered(crime.id, undefined)}
                  className="text-xs font-bold text-foreground hover:text-primary hover:underline cursor-pointer flex items-center gap-1"
                >
                  <span>{crime.label}</span>
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  {(row.crimeLoss[crime.id] || 0) > 0 && (
                    <span className="text-[10px] font-mono text-rose-600 dark:text-rose-400 font-semibold">
                      {formatCurrency(row.crimeLoss[crime.id])}
                    </span>
                  )}
                  <Badge variant="secondary" className="font-mono text-[11px] font-bold">
                    {formatNumber(crimeTotal)} ta
                  </Badge>
                </div>
              </div>

              {crimeTotal === 0 ? (
                <div className="text-[11px] text-muted-foreground italic py-1">
                  Ushbu davrda murojaat qayd etilmagan
                </div>
              ) : (
                <div className="space-y-1.5">
                  {methodEntries.map(({ method, count }) => {
                    const pct = Math.round((count / crimeTotal) * 100);
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => onOpenFiltered(crime.id, method.id)}
                        className="w-full text-left group cursor-pointer space-y-0.5 hover:bg-muted/50 rounded p-1 -mx-1 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-foreground group-hover:text-primary truncate">
                            {method.name}
                          </span>
                          <span className="font-mono font-semibold text-foreground shrink-0">
                            {formatNumber(count)}{' '}
                            <span className="text-[10px] text-muted-foreground">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full bg-indigo-500 rounded-full"
                            style={{ width: `${Math.max(3, pct)}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}

                  {unspecCount > 0 && (
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                      <span>Usul ko‘rsatilmagan</span>
                      <span className="font-mono font-semibold">{formatNumber(unspecCount)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
