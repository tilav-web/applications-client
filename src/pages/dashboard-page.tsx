import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  GitCompareArrows,
  LayoutList,
  Loader2,
  MapPin,
  Megaphone,
  Radar,
  Scale,
  ShieldAlert,
  Table as TableIcon,
  TrendingUp,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { ComparePeriodBar, type ComparePresetKey } from '@/components/dashboard/compare-period-bar';
import { DashboardStatsPanel } from '@/components/dashboard/dashboard-stats-panel';
import { buildDashboardStatsPanelSummary } from '@/components/dashboard/dashboard-stats-summary';
import {
  type DistrictStat,
  type NeighborhoodStat,
  QashqadaryoYandexMap,
} from '@/components/dashboard/qashqadaryo-yandex-map';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DashboardAnalyticsSkeleton } from '@/components/ui/page-skeletons';
import { PeriodFilterControl } from '@/components/ui/period-filter-control';
import { useDashboardRealtime } from '@/hooks/use-dashboard-realtime';
import { usePeriodSelection } from '@/hooks/use-period-selection';
import { useAgentPageController } from '@/lib/agent/page-registry';
import { applicationsApi, criminalCasesApi, detectedCrimesApi } from '@/lib/api';
import {
  type CalendarPeriodKey,
  createDefaultWeekSelection,
  formatDateDMY,
  formatDateTimeDMY,
  formatLocalDateISO,
  MONTH_NAMES_UZ,
  resolveCalendarPeriodParams,
  type WeekSelection,
} from '@/lib/date';
import {
  type CompareMode,
  type DateRange,
  describeRange,
  resolveComparison,
} from '@/lib/period-compare';
import { queryKeys } from '@/lib/query-keys';
import { useThemeTokens } from '@/lib/theme/tokens';

const loadAnalyticalReportDialog = () => import('@/components/dashboard/analytical-report-dialog');
const AnalyticalReportDialog = lazy(loadAnalyticalReportDialog);
const loadPeriodComparisonPanel = () => import('@/components/dashboard/period-comparison-panel');
const PeriodComparisonPanel = lazy(loadPeriodComparisonPanel);

/** Solishtirish uchun bitta davr bo'yicha 3 ta ob'ektning yengil xarita statistikasi */
function useCompareMapStats(range: DateRange | null, crimeMethodId: string | null) {
  const params = useMemo(
    () =>
      range
        ? {
            period: 'custom',
            startDate: range.startDate,
            endDate: range.endDate,
            ...(crimeMethodId ? { crime_method_id: crimeMethodId } : {}),
          }
        : null,
    [range, crimeMethodId],
  );
  const enabled = Boolean(params);
  const app = useQuery({
    queryKey: [...queryKeys.applications.mapStats, params],
    queryFn: () => applicationsApi.getMapStats(params ?? undefined),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });
  const cc = useQuery({
    queryKey: [...queryKeys.criminalCases.mapStats, params],
    queryFn: () => criminalCasesApi.getMapStats(params ?? undefined),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });
  const dc = useQuery({
    queryKey: [...queryKeys.detectedCrimes.mapStats, params],
    queryFn: () => detectedCrimesApi.getMapStats(params ?? undefined),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });
  const set = useMemo(
    () => ({
      applications: app.data,
      criminal_cases: cc.data,
      detected_crimes: dc.data,
    }),
    [app.data, cc.data, dc.data],
  );
  return {
    set,
    isFetching: app.isFetching || cc.isFetching || dc.isFetching,
  };
}

const formatCurrency = (amount?: number | null) => {
  if (amount === undefined || amount === null) return '0 UZS';
  return new Intl.NumberFormat('uz-UZ').format(Math.round(amount)) + ' UZS';
};

const formatDate = (dateStr?: string | null) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return formatDateTimeDMY(d);
  } catch {
    return dateStr;
  }
};

const EMPTY_DISTRICTS: DistrictStat[] = [];
const EMPTY_NEIGHBORHOODS: NeighborhoodStat[] = [];

const STATUS_CONFIG: Record<string, { label: string; color: string; badgeClass: string }> = {
  YANGI: {
    label: 'Yangi',
    color: 'var(--primary)',
    badgeClass: 'bg-blue-500/10 text-blue-500 border-blue-500/30',
  },
  JARAYONDA: {
    label: 'Jarayonda',
    color: 'var(--warning)',
    badgeClass: 'bg-warning/10 text-warning border-warning/30',
  },
  HAL_QILINDI: {
    label: 'Hal qilindi',
    color: 'var(--success)',
    badgeClass: 'bg-success/10 text-success border-success/30',
  },
  RAD_ETILDI: {
    label: 'Rad etildi',
    color: 'var(--danger)',
    badgeClass: 'bg-danger/10 text-danger border-danger/30',
  },
};

export function DashboardPage() {
  const navigate = useNavigate();
  // Recharts CSS o'zgaruvchilarini tushunmaydi — mavzu ranglari HEX ko'rinishida
  const themeTokens = useThemeTokens();
  const [searchParams] = useSearchParams();

  const nowRef = useMemo(() => new Date(), []);
  const currentYear = nowRef.getFullYear();

  // Filter state
  const [period, setPeriod] = useState<CalendarPeriodKey>('month');
  const [week, setWeek] = useState<WeekSelection>(() => createDefaultWeekSelection());
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(nowRef.getMonth());
  const [showCustomRange, setShowCustomRange] = useState(false);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return formatLocalDateISO(d);
  });
  const [endDate, setEndDate] = useState(() => formatLocalDateISO());

  const queryParams = useMemo(
    () =>
      resolveCalendarPeriodParams({
        period,
        selectedYear,
        selectedMonth,
        customStartDate: startDate,
        customEndDate: endDate,
        week,
      }),
    [week, period, selectedYear, selectedMonth, startDate, endDate],
  );

  const displayedDateRange = useMemo(() => {
    if (queryParams.startDate && queryParams.endDate) {
      return { startDate: queryParams.startDate, endDate: queryParams.endDate };
    }
    if (period === 'today') {
      const today = formatLocalDateISO();
      return { startDate: today, endDate: today };
    }
    if (period === 'week') {
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - 7);
      return { startDate: formatLocalDateISO(start), endDate: formatLocalDateISO(end) };
    }
    return { startDate: undefined, endDate: undefined };
  }, [period, queryParams.startDate, queryParams.endDate]);

  // Tab view states (list vs table) for breakdown cards & map layer
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [mapTab, setMapTab] = useState<'applications' | 'criminal_cases' | 'detected_crimes'>(
    'applications',
  );
  const urlDistrict = searchParams.get('district')?.trim() || null;
  const [prevUrlDistrict, setPrevUrlDistrict] = useState<string | null>(urlDistrict);
  const [selectedDistrictName, setSelectedDistrictName] = useState<string | null>(urlDistrict);
  const [isStatsPanelOpen, setIsStatsPanelOpen] = useState<boolean>(() => {
    if (urlDistrict) return true;
    if (typeof window === 'undefined') return false;
    try {
      const raw = window.localStorage.getItem('uvd_dashboard_stats_panel_open');
      return raw === '1' || raw === 'true';
    } catch {
      return false;
    }
  });

  if (urlDistrict !== prevUrlDistrict) {
    setPrevUrlDistrict(urlDistrict);
    if (urlDistrict) {
      setSelectedDistrictName(urlDistrict);
      setIsStatsPanelOpen(true);
    }
  }

  useEffect(() => {
    const onSelectDistrict = (ev: Event) => {
      const detail = (ev as CustomEvent<{ district?: string | null }>).detail;
      const next = detail?.district?.trim() || null;
      setSelectedDistrictName(next);
      if (next) {
        setIsStatsPanelOpen(true);
      }
    };
    window.addEventListener('app:agent-select-map-district', onSelectDistrict);
    return () => window.removeEventListener('app:agent-select-map-district', onSelectDistrict);
  }, []);
  const handleNavigateMapItem = useCallback(
    (href: string) => {
      navigate(href);
    },
    [navigate],
  );

  const handleToggleStatsPanel = () => {
    setIsStatsPanelOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('uvd_dashboard_stats_panel_open', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [districtView, setDistrictView] = useState<'list' | 'table'>('list');
  const [crimeView, setCrimeView] = useState<'list' | 'table'>('list');
  const [providerView, setProviderView] = useState<'list' | 'table'>('list');
  const [selectedCrimeMethodId, setSelectedCrimeMethodId] = useState<string | null>(null);

  const mapQueryParams = useMemo(
    () =>
      selectedCrimeMethodId
        ? { ...queryParams, crime_method_id: selectedCrimeMethodId }
        : queryParams,
    [queryParams, selectedCrimeMethodId],
  );

  // ===== Davrlarni solishtirish =====
  const [isCompareOn, setIsCompareOn] = useState(false);
  const [compareMode, setCompareMode] = useState<CompareMode>('previous');
  const compareSelection = usePeriodSelection({
    period: 'month',
    year: nowRef.getMonth() === 0 ? currentYear - 1 : currentYear,
    month: (nowRef.getMonth() + 11) % 12,
  });
  const comparison = useMemo(
    () =>
      isCompareOn
        ? resolveComparison({
            primary: displayedDateRange,
            kind: period,
            mode: compareMode,
            customCompare: compareSelection.range,
          })
        : null,
    [isCompareOn, displayedDateRange, period, compareMode, compareSelection.range],
  );
  const primaryCompareStats = useCompareMapStats(
    comparison?.primary ?? null,
    selectedCrimeMethodId,
  );
  const secondaryCompareStats = useCompareMapStats(
    comparison?.compare ?? null,
    selectedCrimeMethodId,
  );
  const compareLabel = comparison ? describeRange(comparison.compare) : undefined;
  const currentWeekRange = useMemo(
    () =>
      resolveCalendarPeriodParams({
        period: 'week',
        selectedYear: currentYear,
        selectedMonth: 0,
        week: createDefaultWeekSelection(),
      }),
    [currentYear],
  );
  const activeComparePreset: ComparePresetKey | null =
    compareMode !== 'previous'
      ? null
      : period === 'today'
        ? 'day'
        : period === 'week' &&
            displayedDateRange.startDate === currentWeekRange.startDate &&
            displayedDateRange.endDate === currentWeekRange.endDate
          ? 'week'
          : period === 'month' &&
              selectedYear === currentYear &&
              selectedMonth === nowRef.getMonth()
            ? 'month'
            : period === 'year' && selectedYear === currentYear
              ? 'year'
              : null;

  // Query stats
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['dashboard-statistics', queryParams],
    queryFn: () => applicationsApi.getStatistics(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const {
    data: ccMapStats,
    isLoading: isCcMapLoading,
    isFetching: isCcMapFetching,
    refetch: refetchCcMap,
  } = useQuery({
    queryKey: [...queryKeys.criminalCases.mapStats, queryParams],
    queryFn: () => criminalCasesApi.getMapStats(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const {
    data: dcMapStats,
    isLoading: isDcMapLoading,
    isFetching: isDcMapFetching,
    refetch: refetchDcMap,
  } = useQuery({
    queryKey: [...queryKeys.detectedCrimes.mapStats, queryParams],
    queryFn: () => detectedCrimesApi.getMapStats(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const { data: filteredAppMapStats } = useQuery({
    queryKey: [...queryKeys.applications.mapStats, mapQueryParams],
    queryFn: () => applicationsApi.getMapStats(mapQueryParams),
    enabled: Boolean(selectedCrimeMethodId) && mapTab === 'applications',
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const { data: filteredCcMapStats } = useQuery({
    queryKey: [...queryKeys.criminalCases.mapStats, mapQueryParams],
    queryFn: () => criminalCasesApi.getMapStats(mapQueryParams),
    enabled: Boolean(selectedCrimeMethodId) && mapTab === 'criminal_cases',
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const { data: filteredDcMapStats } = useQuery({
    queryKey: [...queryKeys.detectedCrimes.mapStats, mapQueryParams],
    queryFn: () => detectedCrimesApi.getMapStats(mapQueryParams),
    enabled: Boolean(selectedCrimeMethodId) && mapTab === 'detected_crimes',
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const {
    data: appDistrictReport,
    isLoading: isAppReportLoading,
    isFetching: isAppReportFetching,
    refetch: refetchAppReport,
  } = useQuery({
    queryKey: queryKeys.applications.districtReport(queryParams),
    queryFn: () => applicationsApi.getDistrictReport(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const {
    data: ccDistrictReport,
    isLoading: isCcReportLoading,
    isFetching: isCcReportFetching,
    refetch: refetchCcReport,
  } = useQuery({
    queryKey: queryKeys.criminalCases.districtReport(queryParams),
    queryFn: () => criminalCasesApi.getDistrictReport(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  useDashboardRealtime();

  const statsPanelSummary = useMemo(
    () =>
      buildDashboardStatsPanelSummary({
        selectedDistrictName,
        statsData: data,
        appDistrictReport,
        ccDistrictReport,
      }),
    [selectedDistrictName, data, appDistrictReport, ccDistrictReport],
  );

  const handleRefreshAll = () => {
    void Promise.all([
      refetch(),
      refetchCcMap(),
      refetchDcMap(),
      refetchAppReport(),
      refetchCcReport(),
    ]);
  };

  useAgentPageController(
    {
      page_id: 'dashboard',
      title: 'Bosh sahifa (Dashboard)',
      available_tabs: ['applications', 'criminal_cases', 'detected_crimes'],
      available_actions: ['refresh', 'switch_tab', 'toggle_stats', 'clear_filters'],
    },
    {
      onRefresh: () => {
        handleRefreshAll();
        return true;
      },
      onSwitchTab: (tabId) => {
        if (tabId === 'applications' || tabId === 'criminal_cases' || tabId === 'detected_crimes') {
          setMapTab(tabId);
          return true;
        }
        return false;
      },
      onToggleStats: () => {
        setIsStatsPanelOpen((prev) => !prev);
        return true;
      },
      onClearFilters: () => {
        setSelectedDistrictName(null);
        return true;
      },
    },
  );

  const handlePeriodChange = (newPeriod: CalendarPeriodKey) => {
    setPeriod(newPeriod);
    if (newPeriod === 'custom') {
      setShowCustomRange(true);
    } else {
      setShowCustomRange(false);
    }
  };

  const handleSelectWeek = (next: WeekSelection) => {
    setWeek(next);
    handlePeriodChange('week');
  };

  /** Tez tanlash: 1-davrni joriy kun/hafta/oy/yilga qo'yib, 2-davrni "oldingi davr" qiladi */
  const handleComparePreset = (preset: ComparePresetKey) => {
    setCompareMode('previous');
    if (preset === 'day') {
      handlePeriodChange('today');
    } else if (preset === 'week') {
      setWeek(createDefaultWeekSelection());
      handlePeriodChange('week');
    } else if (preset === 'month') {
      setSelectedYear(currentYear);
      setSelectedMonth(nowRef.getMonth());
      handlePeriodChange('month');
    } else {
      setSelectedYear(currentYear);
      handlePeriodChange('year');
    }
  };

  const handleToggleCompare = () => {
    if (!isCompareOn && period === 'all') {
      handleComparePreset('month');
    }
    setIsCompareOn((v) => !v);
  };

  const summary = data?.summary || {
    totalApplications: 0,
    newApplications: 0,
    inProgressApplications: 0,
    resolvedApplications: 0,
    rejectedApplications: 0,
    totalLoss: 0,
    resolvedLoss: 0,
    avgLoss: 0,
    maxLoss: 0,
    resolutionRate: 0,
    comparison: {
      totalPercentChange: 0,
      lossPercentChange: 0,
    },
  };

  const timelineData = data?.timeline || [];
  const statusData = data?.byStatus || [];
  const districtData = data?.byDistrict || [];
  const nonZeroDistrictData = districtData.filter((d) => d.count > 0);
  const mahallaData = data?.byNeighborhood || [];
  const crimeData = data?.byCrime || [];
  const providerData = data?.byPaymentProvider || [];
  const recentApps = data?.recentApplications || [];

  return (
    <div className="w-full space-y-3 pb-12">
      {/* ===================================================================== */}
      {/* YAGONA BOSHQARUV QATORI: XARITA TABLARI (CHAP) + DAVR FILTRI (O'NG)   */}
      {/* ===================================================================== */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="inline-flex flex-wrap items-center rounded-xl border border-border/80 bg-card/80 p-1 shadow-sm gap-1">
          <button
            type="button"
            onClick={() => setMapTab('applications')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              mapTab === 'applications'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Arizalar</span>
            <Badge
              variant="secondary"
              className={`text-[10px] px-1.5 py-0 font-mono ${
                mapTab === 'applications' ? 'bg-primary-foreground/20 text-primary-foreground' : ''
              }`}
            >
              {isLoading && !data ? '…' : summary.totalApplications}
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => setMapTab('criminal_cases')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              mapTab === 'criminal_cases'
                ? 'bg-warning text-warning-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Qo‘zg‘atilgan jinoyatlar</span>
            <Badge
              variant="secondary"
              className={`text-[10px] px-1.5 py-0 font-mono ${
                mapTab === 'criminal_cases' ? 'bg-white/20 text-white' : ''
              }`}
            >
              {isCcMapLoading && !ccMapStats ? '…' : (ccMapStats?.total ?? 0)}
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => setMapTab('detected_crimes')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              mapTab === 'detected_crimes'
                ? 'bg-danger text-danger-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
            }`}
          >
            <Radar className="h-3.5 w-3.5" />
            <span>Aniqlangan jinoyatlar</span>
            <Badge
              variant="secondary"
              className={`text-[10px] px-1.5 py-0 font-mono ${
                mapTab === 'detected_crimes' ? 'bg-white/20 text-white' : ''
              }`}
            >
              {isDcMapLoading && !dcMapStats ? '…' : (dcMapStats?.total ?? 0)}
            </Badge>
          </button>
        </div>

        {/* PERIOD SELECTOR */}
        <div className="flex flex-wrap items-start gap-2">
          <PeriodFilterControl
            period={period}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            currentYear={currentYear}
            displayedStartDate={displayedDateRange.startDate}
            displayedEndDate={displayedDateRange.endDate}
            dateBadgePosition="below"
            onCustomRangeChange={(start, end) => {
              setStartDate(start);
              setEndDate(end);
            }}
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
          <Button
            type="button"
            variant={isCompareOn ? 'default' : 'outline'}
            size="sm"
            onClick={handleToggleCompare}
            onMouseEnter={() => void loadPeriodComparisonPanel()}
            onFocus={() => void loadPeriodComparisonPanel()}
            aria-pressed={isCompareOn}
            title="Joriy davrni boshqa davr bilan solishtirish"
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <GitCompareArrows className="h-3.5 w-3.5" />
            Davrlarni solishtirish
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsReportOpen(true)}
            onMouseEnter={() => void loadAnalyticalReportDialog()}
            onFocus={() => void loadAnalyticalReportDialog()}
            title="Tahliliy ma‘lumot (DOCX) tayyorlash"
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <FileText className="h-3.5 w-3.5" />
            Hisobot
          </Button>
        </div>
      </div>

      {isCompareOn && (
        <ComparePeriodBar
          primaryControl={
            <PeriodFilterControl
              period={period}
              selectedYear={selectedYear}
              selectedMonth={selectedMonth}
              currentYear={currentYear}
              displayedStartDate={displayedDateRange.startDate}
              displayedEndDate={displayedDateRange.endDate}
              dateBadgePosition="below"
              onCustomRangeChange={(start, end) => {
                setStartDate(start);
                setEndDate(end);
              }}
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
          }
          compareControlProps={{ ...compareSelection.controlProps, currentYear }}
          mode={compareMode}
          onModeChange={setCompareMode}
          activePreset={activeComparePreset}
          onPreset={handleComparePreset}
          comparison={comparison}
          primaryIsAll={period === 'all'}
          onClose={() => setIsCompareOn(false)}
        />
      )}

      {comparison && (
        <Suspense
          fallback={
            <div className="h-40 flex items-center justify-center rounded-xl border border-border/60 text-xs text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Solishtirish yuklanmoqda...
            </div>
          }
        >
          <PeriodComparisonPanel
            primary={primaryCompareStats.set}
            compare={secondaryCompareStats.set}
            primaryLabel={describeRange(comparison.primary)}
            compareLabel={describeRange(comparison.compare)}
            activeEntity={mapTab}
            onEntityChange={setMapTab}
            selectedDistrictName={selectedDistrictName}
            onDistrictSelect={setSelectedDistrictName}
            isLoading={primaryCompareStats.isFetching || secondaryCompareStats.isFetching}
          />
        </Suspense>
      )}

      {isReportOpen && (
        <Suspense fallback={null}>
          <AnalyticalReportDialog open={isReportOpen} onOpenChange={setIsReportOpen} />
        </Suspense>
      )}

      {/* DAVR ALMASHGANDA YUQORIDAGI NOZIK YANGILANISH CHIZIG'I (Xarita uzilmaydi) */}
      {(isFetching || isCcMapFetching || isDcMapFetching) && Boolean(data) && (
        <div className="h-0.5 w-full overflow-hidden bg-primary/15">
          <div className="h-full w-1/3 bg-primary animate-[loading-bar_1.2s_ease-in-out_infinite]" />
        </div>
      )}

      {/* ===================================================================== */}
      {/* 1. ASOSIY QASHQADARYO XARITASI + O'NG YIG'ILUVCHAN STATISTIKA PANELI  */}
      {/* ===================================================================== */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row gap-4 items-stretch min-w-0">
          {/* ASOSIY XARITA + O'NG CHEKKADAGI OCHISH/YOPISH TUGMASI */}
          <div className="relative flex-1 min-w-0">
            <QashqadaryoYandexMap
              districtsData={
                selectedCrimeMethodId
                  ? mapTab === 'applications'
                    ? (filteredAppMapStats?.byDistrict ?? EMPTY_DISTRICTS)
                    : mapTab === 'criminal_cases'
                      ? (filteredCcMapStats?.byDistrict ?? EMPTY_DISTRICTS)
                      : (filteredDcMapStats?.byDistrict ?? EMPTY_DISTRICTS)
                  : mapTab === 'applications'
                    ? districtData
                    : mapTab === 'criminal_cases'
                      ? (ccMapStats?.byDistrict ?? EMPTY_DISTRICTS)
                      : (dcMapStats?.byDistrict ?? EMPTY_DISTRICTS)
              }
              baseDistrictsData={
                mapTab === 'applications'
                  ? districtData
                  : mapTab === 'criminal_cases'
                    ? (ccMapStats?.byDistrict ?? EMPTY_DISTRICTS)
                    : (dcMapStats?.byDistrict ?? EMPTY_DISTRICTS)
              }
              neighborhoodsData={
                selectedCrimeMethodId
                  ? mapTab === 'applications'
                    ? (filteredAppMapStats?.byNeighborhood ?? EMPTY_NEIGHBORHOODS)
                    : mapTab === 'criminal_cases'
                      ? (filteredCcMapStats?.byNeighborhood ?? EMPTY_NEIGHBORHOODS)
                      : (filteredDcMapStats?.byNeighborhood ?? EMPTY_NEIGHBORHOODS)
                  : mapTab === 'applications'
                    ? mahallaData
                    : mapTab === 'criminal_cases'
                      ? (ccMapStats?.byNeighborhood ?? EMPTY_NEIGHBORHOODS)
                      : (dcMapStats?.byNeighborhood ?? EMPTY_NEIGHBORHOODS)
              }
              unassignedCount={
                (selectedCrimeMethodId
                  ? mapTab === 'applications'
                    ? filteredAppMapStats?.unassignedCount
                    : mapTab === 'criminal_cases'
                      ? filteredCcMapStats?.unassignedCount
                      : filteredDcMapStats?.unassignedCount
                  : mapTab === 'applications'
                    ? data?.unassignedCount
                    : mapTab === 'criminal_cases'
                      ? ccMapStats?.unassignedCount
                      : dcMapStats?.unassignedCount) ?? 0
              }
              allowedDistrictNames={data?.scopedDistrictNames ?? undefined}
              selectedDistrict={selectedDistrictName}
              onDistrictSelect={setSelectedDistrictName}
              mapLayer={mapTab}
              queryParams={queryParams}
              crimeMethodId={selectedCrimeMethodId}
              onCrimeMethodChange={setSelectedCrimeMethodId}
              onNavigateItem={handleNavigateMapItem}
              compareDistrictsData={
                comparison ? secondaryCompareStats.set[mapTab]?.byDistrict : undefined
              }
              compareLabel={compareLabel}
              isLoading={
                mapTab === 'applications'
                  ? isLoading && !data
                  : mapTab === 'criminal_cases'
                    ? isCcMapLoading && !ccMapStats
                    : isDcMapLoading && !dcMapStats
              }
              entityLabel={
                mapTab === 'applications'
                  ? 'Arizalar'
                  : mapTab === 'criminal_cases'
                    ? 'Qo‘zg‘atilgan jinoyatlar'
                    : 'Aniqlangan jinoyatlar'
              }
              periodLabel={
                period === 'today'
                  ? 'Bugun'
                  : period === 'week'
                    ? `Hafta: ${formatDateDMY(displayedDateRange.startDate)} — ${formatDateDMY(displayedDateRange.endDate)}`
                    : period === 'month'
                      ? `${MONTH_NAMES_UZ[selectedMonth]} ${selectedYear}`
                      : period === 'year'
                        ? `${selectedYear}-yil`
                        : period === 'custom'
                          ? `${formatDateDMY(startDate)} — ${formatDateDMY(endDate)}`
                          : 'Barcha davr'
              }
              renderFullscreenFilter={(portalContainer) => (
                <>
                  <div className="inline-flex items-center rounded-xl border border-border bg-card/95 shadow-lg backdrop-blur-md p-0.5">
                    <PeriodFilterControl
                      period={period}
                      selectedYear={selectedYear}
                      selectedMonth={selectedMonth}
                      currentYear={currentYear}
                      displayedStartDate={displayedDateRange.startDate}
                      displayedEndDate={displayedDateRange.endDate}
                      showDateBadge={false}
                      portalContainer={portalContainer}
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
                  </div>
                  {showCustomRange && (
                    <div className="flex flex-wrap items-center gap-1.5 border border-border bg-card/95 px-2.5 py-1.5 shadow-lg backdrop-blur-md text-xs">
                      <span className="text-muted-foreground">Dan:</span>
                      <Input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="h-7 text-xs font-mono w-32 bg-background"
                      />
                      <span className="text-muted-foreground">Gacha:</span>
                      <Input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        className="h-7 text-xs font-mono w-32 bg-background"
                      />
                      <Button
                        size="sm"
                        onClick={() => handleRefreshAll()}
                        className="h-7 text-xs font-semibold px-3 cursor-pointer"
                      >
                        Ko‘rish
                      </Button>
                    </div>
                  )}
                </>
              )}
            />

            {/* O'ng tomonga biriktirilgan < / > ochish-yopish tugmasi */}
            <button
              type="button"
              onClick={handleToggleStatsPanel}
              aria-label={
                isStatsPanelOpen ? 'Statistika panelini yopish' : 'Statistika panelini ochish'
              }
              title={isStatsPanelOpen ? 'Statistikani yopish' : 'O‘ng tomonda statistikani ochish'}
              className="flex items-center justify-center absolute top-1/2 -translate-y-1/2 right-0 z-30 h-20 w-7 rounded-l-xl border border-r-0 border-border/90 bg-card/95 hover:bg-primary hover:text-primary-foreground hover:border-primary text-foreground shadow-xl backdrop-blur-md transition-all cursor-pointer group"
            >
              {isStatsPanelOpen ? (
                <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" />
              ) : (
                <ChevronLeft className="h-5 w-5 text-primary group-hover:text-primary-foreground transition-transform group-hover:-translate-x-0.5" />
              )}
            </button>
          </div>

          {/* O'NG TOMONDAGI STATISTIKA PANELI (Faqat ochilganda ko'rinadi) */}
          {isStatsPanelOpen && (
            <DashboardStatsPanel
              stats={statsPanelSummary}
              isLoading={
                (isLoading && !data) ||
                (isAppReportLoading && !appDistrictReport && isCcReportLoading && !ccDistrictReport)
              }
              isFetching={isFetching || isAppReportFetching || isCcReportFetching}
              period={period}
              dateRange={displayedDateRange}
              onClearDistrict={() => setSelectedDistrictName(null)}
              onClosePanel={handleToggleStatsPanel}
            />
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 3. DYNAMIC CHARTS (TIMELINE & STATUS PIE) */}
      {/* ===================================================================== */}
      {isLoading && !data ? (
        <DashboardAnalyticsSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* TIMELINE AREA CHART (2 COLS) */}
            <Card className="lg:col-span-2 border-border/80 bg-card/60 backdrop-blur-sm shadow-sm">
              <CardHeader className="p-5 pb-2 border-b border-border/40">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-primary" />
                      <span>Arizalar Dinamikasi va Fosh Etish Oqimi</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Vaqt kesimida kelib tushgan murojaatlar va hal qilingan ishlar statistikasi
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {timelineData.length} ta davr nuqtasi
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-5 pt-6">
                {isLoading ? (
                  <div className="h-72 flex items-center justify-center text-xs text-muted-foreground gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span>Grafik yuklanmoqda...</span>
                  </div>
                ) : timelineData.length === 0 ? (
                  <div className="h-72 flex flex-col items-center justify-center text-xs text-muted-foreground">
                    <FileText className="h-8 w-8 mb-2 opacity-40" />
                    <span>Ushbu oraliqda hech qanday ariza mavjud emas</span>
                  </div>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%" debounce={80}>
                      <AreaChart
                        data={timelineData}
                        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="totalColor" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={themeTokens.chart[0]} stopOpacity={0.4} />
                            <stop offset="95%" stopColor={themeTokens.chart[0]} stopOpacity={0.0} />
                          </linearGradient>
                          <linearGradient id="resolvedColor" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={themeTokens.success} stopOpacity={0.4} />
                            <stop offset="95%" stopColor={themeTokens.success} stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={themeTokens.border} />
                        <XAxis
                          dataKey="label"
                          stroke={themeTokens.mutedForeground}
                          fontSize={11}
                          tickLine={false}
                        />
                        <YAxis
                          stroke={themeTokens.mutedForeground}
                          fontSize={11}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: themeTokens.popover,
                            border: `1px solid ${themeTokens.border}`,
                            color: themeTokens.foreground,
                            borderRadius: '0.75rem',
                            fontSize: '12px',
                          }}
                          formatter={(value: unknown, name: unknown) => {
                            const valNum = Number(value) || 0;
                            if (name === 'total') return [`${valNum} ta ariza`, 'Jami kelgan'];
                            if (name === 'resolved') return [`${valNum} ta ariza`, 'Hal qilingan'];
                            return [valNum, String(name)];
                          }}
                        />
                        <Legend
                          verticalAlign="top"
                          align="right"
                          iconType="circle"
                          wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
                          formatter={(value) =>
                            value === 'total' ? 'Jami arizalar' : 'Hal qilinganlar'
                          }
                        />
                        <Area
                          type="monotone"
                          dataKey="total"
                          stroke={themeTokens.chart[0]}
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#totalColor)"
                        />
                        <Area
                          type="monotone"
                          dataKey="resolved"
                          stroke={themeTokens.success}
                          strokeWidth={2.5}
                          fillOpacity={1}
                          fill="url(#resolvedColor)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* STATUS DISTRIBUTION DONUT / PIE (1 COL) */}
            <Card className="border-border/80 bg-card/60 backdrop-blur-sm shadow-sm flex flex-col">
              <CardHeader className="p-5 pb-2 border-b border-border/40">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Scale className="h-4 w-4 text-primary" />
                  <span>Arizalar Holati Taqsimoti</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Murojaatlarning ijro va tergovdagi holatlari
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5 flex-1 flex flex-col justify-between">
                {summary.totalApplications === 0 ? (
                  <div className="h-64 flex flex-col items-center justify-center text-xs text-muted-foreground">
                    <ShieldAlert className="h-8 w-8 mb-2 opacity-40" />
                    <span>Holatlar bo‘yicha ma‘lumot yo‘q</span>
                  </div>
                ) : (
                  <>
                    <div className="h-48 w-full">
                      <ResponsiveContainer width="100%" height="100%" debounce={80}>
                        <PieChart>
                          <Pie
                            data={statusData}
                            cx="50%"
                            cy="50%"
                            innerRadius={50}
                            outerRadius={75}
                            paddingAngle={4}
                            dataKey="count"
                          >
                            {statusData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              backgroundColor: themeTokens.popover,
                              border: `1px solid ${themeTokens.border}`,
                              color: themeTokens.foreground,
                              borderRadius: '0.75rem',
                              fontSize: '11px',
                            }}
                            formatter={(val: unknown) => [
                              `${val} ta (${summary.totalApplications ? Math.round(((Number(val) || 0) / summary.totalApplications) * 100) : 0}%)`,
                              'Arizalar',
                            ]}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Status legends list */}
                    <div className="space-y-2 pt-2 border-t border-border/40 text-xs">
                      {statusData.map((s) => (
                        <div key={s.status} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="font-medium text-foreground">{s.label}</span>
                          </div>
                          <div className="flex items-center gap-2 font-mono">
                            <span className="font-bold text-foreground">{s.count} ta</span>
                            <span className="text-muted-foreground text-[10px]">
                              ({s.percent}%)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* ===================================================================== */}
          {/* 3. DEEP BREAKDOWNS (DISTRICTS & CRIMES & PAYMENT PROVIDERS) */}
          {/* ===================================================================== */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* A. TOP DISTRICTS */}
            <Card className="border-border/80 bg-card/60 backdrop-blur-sm shadow-sm">
              <CardHeader className="p-5 pb-3 border-b border-border/40">
                <CardTitle className="text-sm font-bold flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-primary" />
                    <span>Hududlar / Tumanlar Kesimi</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5 bg-muted/60 p-0.5 rounded-lg border border-border/50">
                      <button
                        type="button"
                        onClick={() => setDistrictView('list')}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                          districtView === 'list'
                            ? 'bg-card text-foreground shadow-xs font-semibold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                        title="Grafik / Ro‘yxat ko‘rinishi"
                      >
                        <LayoutList className="h-3 w-3" />
                        <span>Ro‘yxat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDistrictView('table')}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                          districtView === 'table'
                            ? 'bg-card text-foreground shadow-xs font-semibold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                        title="Jadval ko‘rinishi"
                      >
                        <TableIcon className="h-3 w-3" />
                        <span>Jadval</span>
                      </button>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {nonZeroDistrictData.length} ta
                    </Badge>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-3">
                {nonZeroDistrictData.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    Tumanlar bo‘yicha ma‘lumot kiritilmagan
                  </p>
                ) : districtView === 'table' ? (
                  <div className="overflow-x-auto -mx-5 -my-2">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-y border-border/40">
                        <tr>
                          <th className="py-2 px-3 w-8">#</th>
                          <th className="py-2 px-3">Tuman / Hudud</th>
                          <th className="py-2 px-3 text-right">Arizalar</th>
                          <th className="py-2 px-3 text-right">Ulush</th>
                          <th className="py-2 px-4 text-right">Zarar miqdori</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/30 font-medium">
                        {nonZeroDistrictData.map((d, idx) => (
                          <tr key={d.id || idx} className="hover:bg-muted/30 transition-colors">
                            <td className="py-2 px-3 font-mono text-[11px] text-muted-foreground">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 font-semibold text-foreground">{d.name}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-primary">
                              {d.count} ta
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-muted-foreground">
                              {d.percent}%
                            </td>
                            <td className="py-2 px-4 text-right font-mono text-[11px] font-semibold text-foreground whitespace-nowrap">
                              {formatCurrency(d.totalLoss)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  nonZeroDistrictData.map((d, idx) => (
                    <div key={d.id || idx} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          <span className="font-mono text-[10px] text-muted-foreground w-4">
                            #{idx + 1}
                          </span>
                          {d.name}
                        </span>
                        <span className="font-mono font-bold text-primary">{d.count} ta</span>
                      </div>
                      <div className="w-full bg-muted/40 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-primary h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(d.percent || 10, 100)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
                        <span>{d.percent}% ulush</span>
                        <span>Zarar: {formatCurrency(d.totalLoss)}</span>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* B. TOP CRIMES */}
            <Card className="border-border/80 bg-card/60 backdrop-blur-sm shadow-sm">
              <CardHeader className="p-5 pb-3 border-b border-border/40">
                <CardTitle className="text-sm font-bold flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-warning" />
                    <span>Jinoyat Turlari</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5 bg-muted/60 p-0.5 rounded-lg border border-border/50">
                      <button
                        type="button"
                        onClick={() => setCrimeView('list')}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                          crimeView === 'list'
                            ? 'bg-card text-foreground shadow-xs font-semibold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                        title="Grafik / Ro‘yxat ko‘rinishi"
                      >
                        <LayoutList className="h-3 w-3" />
                        <span>Ro‘yxat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCrimeView('table')}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                          crimeView === 'table'
                            ? 'bg-card text-foreground shadow-xs font-semibold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                        title="Jadval ko‘rinishi"
                      >
                        <TableIcon className="h-3 w-3" />
                        <span>Jadval</span>
                      </button>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {crimeData.length} ta
                    </Badge>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-3">
                {crimeData.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    Jinoyat moddalari kiritilmagan
                  </p>
                ) : crimeView === 'table' ? (
                  <div className="overflow-x-auto -mx-5 -my-2">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-y border-border/40">
                        <tr>
                          <th className="py-2 px-3 w-8">#</th>
                          <th className="py-2 px-3">Jinoyat moddasi / Nomi</th>
                          <th className="py-2 px-3 text-right">Arizalar</th>
                          <th className="py-2 px-4 text-right">Ulush</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/30 font-medium">
                        {crimeData.map((c, idx) => (
                          <tr key={c.id || idx} className="hover:bg-muted/30 transition-colors">
                            <td className="py-2 px-3 font-mono text-[11px] text-muted-foreground">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-foreground truncate max-w-[180px]">
                                {c.article}
                              </div>
                              {c.title && (
                                <div className="text-[10px] text-muted-foreground truncate max-w-[180px]">
                                  {c.title}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-warning whitespace-nowrap">
                              {c.count} ta
                            </td>
                            <td className="py-2 px-4 text-right font-mono text-muted-foreground">
                              {c.percent}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  crimeData.map((c, idx) => (
                    <div key={c.id || idx} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground flex items-center gap-1.5 truncate max-w-[200px]">
                          <span className="font-mono text-[10px] text-muted-foreground w-4">
                            #{idx + 1}
                          </span>
                          {c.article}
                        </span>
                        <span className="font-mono font-bold text-warning">{c.count} ta</span>
                      </div>
                      <div className="w-full bg-muted/40 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-warning h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(c.percent || 10, 100)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-muted-foreground">
                        <span className="truncate max-w-[160px]">
                          {c.title || 'Kiberjinoyat turi'}
                        </span>
                        <span className="font-mono">{c.percent}%</span>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* C. TOP PAYMENT PROVIDERS & APPS */}
            <Card className="border-border/80 bg-card/60 backdrop-blur-sm shadow-sm md:col-span-2 lg:col-span-1">
              <CardHeader className="p-5 pb-3 border-b border-border/40">
                <CardTitle className="text-sm font-bold flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-danger" />
                    <span>To‘lov Tizimlari / Ilovalar Zarari</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5 bg-muted/60 p-0.5 rounded-lg border border-border/50">
                      <button
                        type="button"
                        onClick={() => setProviderView('list')}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                          providerView === 'list'
                            ? 'bg-card text-foreground shadow-xs font-semibold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                        title="Grafik / Ro‘yxat ko‘rinishi"
                      >
                        <LayoutList className="h-3 w-3" />
                        <span>Ro‘yxat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProviderView('table')}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                          providerView === 'table'
                            ? 'bg-card text-foreground shadow-xs font-semibold'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                        title="Jadval ko‘rinishi"
                      >
                        <TableIcon className="h-3 w-3" />
                        <span>Jadval</span>
                      </button>
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {providerData.length} ta
                    </Badge>
                  </div>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-3">
                {providerData.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">
                    To‘lov tizimlari bo‘yicha ma‘lumot yo‘q
                  </p>
                ) : providerView === 'table' ? (
                  <div className="overflow-x-auto -mx-5 -my-2">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-y border-border/40">
                        <tr>
                          <th className="py-2 px-3 w-8">#</th>
                          <th className="py-2 px-3">To‘lov tizimi</th>
                          <th className="py-2 px-3 text-right">O‘tkazmalar</th>
                          <th className="py-2 px-3 text-right">Ulush</th>
                          <th className="py-2 px-4 text-right">Yetkazilgan zarar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/30 font-medium">
                        {providerData.map((p, idx) => (
                          <tr key={idx} className="hover:bg-muted/30 transition-colors">
                            <td className="py-2 px-3 font-mono text-[11px] text-muted-foreground">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 font-semibold text-foreground">
                              <span className="flex items-center gap-1.5">
                                <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                                <span>{p.name}</span>
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-foreground whitespace-nowrap">
                              {p.count} ta
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-muted-foreground">
                              {p.percent}%
                            </td>
                            <td className="py-2 px-4 text-right font-mono text-[11px] font-bold text-danger whitespace-nowrap">
                              {formatCurrency(p.totalAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  providerData.map((p, idx) => (
                    <div key={idx} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                          {p.name}
                        </span>
                        <span className="font-mono font-bold text-foreground">{p.count} ta</span>
                      </div>
                      <div className="w-full bg-muted/40 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-danger h-full rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(p.percent || 10, 100)}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
                        <span>{p.percent}% jami zarardan</span>
                        <span className="text-danger font-bold">
                          {formatCurrency(p.totalAmount)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* ===================================================================== */}
          {/* 3.5. KIBERXAVFSIZLIK TARG'IBOTI STATISTIKASI                          */}
          {/* ===================================================================== */}
          {data?.byAwarenessStatus && (
            <Card className="border-border/80 bg-card/60 backdrop-blur-sm shadow-sm">
              <CardHeader className="p-5 pb-3 border-b border-border/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <Megaphone className="h-4 w-4 text-indigo-500" />
                      <span>Kiberxavfsizlik Targ‘iboti Statistikasi</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Murojaat qilgan fuqarolarning kiberxavfsizlik bo‘yicha targ‘ibot qilinganlik
                      holati va jabrlanish sabablari kesimi
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-success/10 text-success border-success/30 font-mono text-[11px]">
                      Targ‘ibot qilingan: {data.byAwarenessStatus.informedCount} ta (
                      {data.byAwarenessStatus.informedPercent}%)
                    </Badge>
                    <Badge className="bg-warning/10 text-warning border-warning/30 font-mono text-[11px]">
                      Qilinmagan: {data.byAwarenessStatus.notInformedCount} ta
                    </Badge>
                    {data.byAwarenessStatus.unspecifiedCount > 0 && (
                      <Badge
                        variant="outline"
                        className="font-mono text-[11px] text-muted-foreground"
                      >
                        Ko‘rsatilmagan: {data.byAwarenessStatus.unspecifiedCount} ta
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-5">
                {data.byAwarenessStatus.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    Ushbu davrda targ‘ibot holati ko‘rsatilgan arizalar mavjud emas
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.byAwarenessStatus.items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-border/60 bg-background/50 p-3 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-foreground">{item.name}</span>
                            {item.source_channel && (
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                                {item.source_channel}
                              </Badge>
                            )}
                          </div>
                          <span
                            className={`font-mono font-bold whitespace-nowrap ${
                              item.is_informed ? 'text-success' : 'text-warning'
                            }`}
                          >
                            {item.count} ta ({item.percent}%)
                          </span>
                        </div>
                        <div className="w-full bg-muted/50 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              item.is_informed ? 'bg-success' : 'bg-warning'
                            }`}
                            style={{ width: `${Math.min(item.percent || 4, 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* ===================================================================== */}
          {/* 4. RECENT LIVE APPLICATIONS TABLE */}
          {/* ===================================================================== */}
          <Card className="border-border/80 bg-card/60 backdrop-blur-sm shadow-sm overflow-hidden">
            <CardHeader className="p-5 pb-3 border-b border-border/40 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Clock className="h-4 w-4 text-primary" />
                  <span>So‘nggi Qayd Etilgan Arizalar</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Tizimga kelib tushgan eng so‘nggi arizalar va ularning holati
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                data-nav-to="/applications"
                onClick={() => navigate('/applications')}
                className="text-xs gap-1 text-primary hover:text-primary font-semibold"
              >
                <span>Barchasini ko‘rish</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {recentApps.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground">
                  Arizalar ro‘yxati bo‘sh
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 border-b border-border/50 text-muted-foreground uppercase text-[10px] font-semibold">
                      <tr>
                        <th className="px-4 py-3">№ Ariza Raqami</th>
                        <th className="px-4 py-3">Murojaat / Jabrlanuvchi</th>
                        <th className="px-4 py-3">Hudud & Jinoyat Turi</th>
                        <th className="px-4 py-3">Zarar Summasi</th>
                        <th className="px-4 py-3">Holati</th>
                        <th className="px-4 py-3 text-right">Sana</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {recentApps.map((app) => {
                        const statusCfg =
                          STATUS_CONFIG[app.status || 'YANGI'] || STATUS_CONFIG.YANGI;
                        return (
                          <tr
                            key={app.id}
                            data-nav-to={`/applications/${app.id}`}
                            onClick={() => navigate(`/applications/${app.id}`)}
                            className="hover:bg-muted/40 transition-colors cursor-pointer"
                          >
                            <td className="px-4 py-3 font-mono font-bold text-primary">
                              {app.application_number || '—'}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-foreground truncate max-w-xs">
                                {app.description || 'Murojaat tafsiloti'}
                              </p>
                              {app.citizen_name && (
                                <p className="text-[11px] text-muted-foreground">
                                  {app.citizen_name}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <div className="space-y-0.5">
                                {app.district_name && (
                                  <p className="text-foreground">{app.district_name}</p>
                                )}
                                {app.crime_article && (
                                  <p className="font-mono text-[10px] text-primary">
                                    {app.crime_article}
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono font-bold text-danger">
                              {app.amount ? formatCurrency(app.amount) : '—'}
                            </td>
                            <td className="px-4 py-3">
                              <Badge className={`text-[10px] font-mono ${statusCfg.badgeClass}`}>
                                {statusCfg.label}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                              {formatDate(app.date || app.created_at)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
