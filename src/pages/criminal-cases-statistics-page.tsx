import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  Gavel,
  Link2,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import {
  PLATFORM_LABELS,
  PROCEDURAL_STAGE_META,
} from '@/components/criminal-cases/criminal-case-badges';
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
  crimeMethodsApi,
  crimesApi,
  type CriminalCaseDistrictReportCrimeMeta,
  type CriminalCaseDistrictReportRow,
  criminalCasesApi,
} from '@/lib/api';
import { type CalendarPeriodKey, resolveCalendarPeriodParams } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

type SortField =
  | 'default'
  | 'districtName'
  | 'totalCount'
  | 'solvedCount'
  | 'solvedRate'
  | 'sentToCourtCount'
  | 'inInvestigationCount'
  | 'suspendedCount'
  | 'linkedCount'
  | 'totalLoss'
  | `crime:${string}`;

const PERIOD_STORAGE_KEY = 'uvd_cc_district_report_period';
const VALID_STORED_PERIODS: CalendarPeriodKey[] = ['today', 'week', 'month', 'year', 'all'];

function formatNumber(val?: number | null): string {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(val || 0));
}

function formatCurrency(val?: number | null): string {
  if (!val) return '0 UZS';
  return `${formatNumber(val)} UZS`;
}

export function CriminalCasesStatisticsPage() {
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
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(nowRef.getMonth());
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [searchDistrict, setSearchDistrict] = useState('');

  // Qaysi tuman qatori pastga kengaytirilgan (accordion ichidagi usullar tahlili)
  const [expandedRowIds, setExpandedRowIds] = useState<string[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const [sortField, setSortField] = useState<SortField>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Statistika filtrlari
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [crimeId, setCrimeId] = useState('');
  const [crimeMethodId, setCrimeMethodId] = useState('');
  const [proceduralStage, setProceduralStage] = useState('');
  const [platform, setPlatform] = useState('');
  const [isSolved, setIsSolved] = useState('');
  const [linkState, setLinkState] = useState<'' | 'linked' | 'unlinked'>('');

  const { data: crimesRes } = useQuery({
    queryKey: ['crimes-filter-all', 'CRIMINAL_CODE'],
    queryFn: () => crimesApi.getAll({ limit: 500, scope: 'CRIMINAL_CODE' }),
    staleTime: 5 * 60_000,
  });
  const criminalCrimes = crimesRes?.items ?? EMPTY_CRIMES_LIST;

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
    });
    return {
      ...base,
      min_amount: parseFilterAmountInput(minAmount),
      max_amount: parseFilterAmountInput(maxAmount),
      crime_id: crimeId || undefined,
      crime_method_id: crimeMethodId || undefined,
      procedural_stage: proceduralStage || undefined,
      platform: platform || undefined,
      is_solved: isSolved || undefined,
      link_state: linkState || undefined,
    };
  }, [
    period,
    selectedYear,
    selectedMonth,
    customStartDate,
    customEndDate,
    minAmount,
    maxAmount,
    crimeId,
    crimeMethodId,
    proceduralStage,
    platform,
    isSolved,
    linkState,
  ]);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: queryKeys.criminalCases.districtReport(queryParams),
    queryFn: () => criminalCasesApi.getDistrictReport(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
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

  const toggleExpandRow = (districtId: string) => {
    setExpandedRowIds((prev) =>
      prev.includes(districtId) ? prev.filter((id) => id !== districtId) : [...prev, districtId],
    );
  };

  const crimeCatalog = useMemo(() => data?.crimeCatalog || [], [data?.crimeCatalog]);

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
    const rawRows = data?.rows || [];
    const q = searchDistrict.trim().toLowerCase();
    const filtered = q
      ? rawRows.filter((r) => r.districtName.toLowerCase().includes(q))
      : [...rawRows];

    if (sortField === 'default') return filtered;

    const getVal = (row: CriminalCaseDistrictReportRow): number | string => {
      if (sortField === 'districtName') return row.districtName.toLowerCase();
      if (sortField.startsWith('crime:')) {
        const cid = sortField.slice('crime:'.length);
        return row.crimeCounts[cid] || 0;
      }
      return row[sortField as keyof CriminalCaseDistrictReportRow] as number;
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

  const navigateToCases = (extra: {
    districtId?: string;
    crimeId?: string;
    crimeMethodId?: string;
    proceduralStage?: string;
    isSolved?: 'true' | 'false';
    linkState?: 'linked' | 'unlinked';
  }) => {
    const params = new URLSearchParams();
    if (extra.districtId && extra.districtId !== '__UNASSIGNED__') {
      params.set('district_id', extra.districtId);
    }
    const effectiveCrimeId = extra.crimeId ?? crimeId;
    const effectiveMethodId = extra.crimeMethodId ?? crimeMethodId;
    const effectiveStage = extra.proceduralStage ?? proceduralStage;
    const effectiveSolved = extra.isSolved ?? isSolved;
    const effectiveLinkState = extra.linkState ?? linkState;

    if (effectiveCrimeId) params.set('crime_id', effectiveCrimeId);
    if (effectiveMethodId) params.set('crime_method_id', effectiveMethodId);
    if (effectiveStage) params.set('procedural_stage', effectiveStage);
    if (platform) params.set('platform', platform);
    if (effectiveSolved) params.set('is_solved', effectiveSolved);
    if (effectiveLinkState) params.set('link_state', effectiveLinkState);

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
    navigate(qs ? `/criminal-cases?${qs}` : '/criminal-cases');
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
      const c = criminalCrimes.find((item) => item.id === crimeId);
      chips.push({
        key: 'crime',
        label: `Modda: ${c ? c.article || c.title : crimeId}`,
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
    if (proceduralStage) {
      const meta = PROCEDURAL_STAGE_META[proceduralStage as keyof typeof PROCEDURAL_STAGE_META];
      chips.push({
        key: 'stage',
        label: `Bosqich: ${meta?.label || proceduralStage}`,
        onClear: () => setProceduralStage(''),
      });
    }
    if (platform) {
      const label = PLATFORM_LABELS[platform as keyof typeof PLATFORM_LABELS] || platform;
      chips.push({
        key: 'platform',
        label: `Platforma: ${label}`,
        onClear: () => setPlatform(''),
      });
    }
    if (isSolved) {
      chips.push({
        key: 'solved',
        label: isSolved === 'true' ? 'Fosh etilgan' : 'Fosh etilmagan',
        onClear: () => setIsSolved(''),
      });
    }
    if (linkState) {
      chips.push({
        key: 'link_state',
        label: linkState === 'linked' ? 'Ariza bog‘langan' : 'Ariza bog‘lanmagan',
        onClear: () => setLinkState(''),
      });
    }
    return chips;
  }, [
    minAmount,
    maxAmount,
    crimeId,
    crimeMethodId,
    proceduralStage,
    platform,
    isSolved,
    linkState,
    criminalCrimes,
    crimeMethods,
  ]);

  const clearAllReportFilters = () => {
    setMinAmount('');
    setMaxAmount('');
    setCrimeId('');
    setCrimeMethodId('');
    setProceduralStage('');
    setPlatform('');
    setIsSolved('');
    setLinkState('');
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      toast.info('Excel hisoboti shakllantirilmoqda...');
      const blob = await criminalCasesApi.exportDistrictReportExcel({
        ...queryParams,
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
      const today = new Date().toISOString().slice(0, 10);
      a.download = `Jinoyat_Ishlari_Tumanlar_Statistikasi_${periodTag}_${today}.xlsx`;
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
  const topCrimesForKpi = crimeCatalog.slice(0, 3);
  const showUnspecifiedCrimeCol = (summary?.unspecifiedCrimeCount || 0) > 0;
  const displayedStartDate = queryParams.startDate || data?.startDate;
  const displayedEndDate = queryParams.endDate || data?.endDate;

  return (
    <div
      className={cn(
        'w-full space-y-4',
        isFullscreen && 'fixed inset-0 z-50 bg-background p-4 sm:p-6 overflow-y-auto',
      )}
    >
      {/* 1. YUQORI BOSHQARUV PANELI: SANA FILTRI, QIDIRUV VA EKSPORT */}
      <Card className="p-3 sm:p-4 gap-3 border-border/80 bg-card/95 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <PeriodFilterControl
            period={period}
            selectedYear={selectedYear}
            selectedMonth={selectedMonth}
            currentYear={currentYear}
            displayedStartDate={displayedStartDate}
            displayedEndDate={displayedEndDate}
            onPeriodChange={handlePeriodChange}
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
                id="cc-district-report-search"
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
                htmlFor="cc-report-date-from"
                className="text-xs font-medium text-muted-foreground"
              >
                Boshlanish:
              </label>
              <Input
                id="cc-report-date-from"
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="h-8 w-40 text-xs font-mono"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="cc-report-date-to"
                className="text-xs font-medium text-muted-foreground"
              >
                Tugash:
              </label>
              <Input
                id="cc-report-date-to"
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="h-8 w-40 text-xs font-mono"
              />
            </div>
          </div>
        )}

        <DistrictReportFiltersBar
          idPrefix="cc-report"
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
          crimes={criminalCrimes}
          crimeMethods={crimeMethods}
          crimeLabelMode="article"
          activeChips={activeFilterChips}
          onClearAll={clearAllReportFilters}
        >
          <ReportFilterSelect
            id="cc-report-stage"
            label="Protsessual bosqich"
            value={proceduralStage}
            onChange={setProceduralStage}
          >
            <option value="">Barchasi</option>
            {Object.entries(PROCEDURAL_STAGE_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </ReportFilterSelect>

          <ReportFilterSelect
            id="cc-report-platform"
            label="Platforma"
            value={platform}
            onChange={setPlatform}
          >
            <option value="">Barchasi</option>
            {Object.entries(PLATFORM_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </ReportFilterSelect>

          <ReportFilterSelect
            id="cc-report-solved"
            label="Fosh etilganlik"
            value={isSolved}
            onChange={setIsSolved}
          >
            <option value="">Barchasi</option>
            <option value="true">Fosh etilgan</option>
            <option value="false">Fosh etilmagan</option>
          </ReportFilterSelect>

          <ReportFilterSelect
            id="cc-report-link-state"
            label="Ariza bog‘lanishi"
            value={linkState}
            onChange={(val) => setLinkState(val === 'linked' || val === 'unlinked' ? val : '')}
          >
            <option value="">Barchasi</option>
            <option value="linked">Ariza bog‘langan</option>
            <option value="unlinked">Ariza bog‘lanmagan</option>
          </ReportFilterSelect>
        </DistrictReportFiltersBar>
      </Card>

      {/* 2. VILOYAT BO'YICHA QISQACHA KPI KARTALARI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <Card className="p-3.5 gap-2 border-border/80 bg-card shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Jami Jinoyat Ishlari
            </span>
            <Gavel className="h-4 w-4 text-primary" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold font-mono text-foreground">
              {formatNumber(summary?.totalCount)}
            </span>
            <span className="text-[11px] text-muted-foreground">
              {(data?.rows || []).length} ta hudud
            </span>
          </div>
          <div className="flex flex-wrap gap-1 pt-0.5">
            {topCrimesForKpi.map((c) => (
              <Badge
                key={c.id}
                variant="secondary"
                className="text-[10px] font-mono bg-primary/8 text-primary border-primary/20"
              >
                {c.article}: {formatNumber(c.count)}
              </Badge>
            ))}
          </div>
        </Card>

        <Card className="p-3.5 gap-2 border-border/80 bg-card shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Fosh Etilganligi
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
              {formatNumber(summary?.solvedCount)}
            </span>
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-mono text-[11px]">
              {summary?.solvedRate || 0}% fosh etilgan
            </Badge>
          </div>
          <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground font-mono">
            <span>Sudga: {formatNumber(summary?.sentToCourtCount)}</span>
            <span>·</span>
            <span>Tergovda: {formatNumber(summary?.inInvestigationCount)}</span>
            <span>·</span>
            <span>To‘xtatilgan: {formatNumber(summary?.suspendedCount)}</span>
          </div>
        </Card>

        <Card className="p-3.5 gap-2 border-border/80 bg-card shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Ariza Bog‘lanishi
            </span>
            <Link2 className="h-4 w-4 text-blue-500" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold font-mono text-foreground">
              {formatNumber(summary?.linkedCount)}
            </span>
            <Badge className="bg-blue-500/12 text-blue-700 dark:text-blue-300 border-blue-500/30 font-mono text-[11px]">
              {summary?.linkedPercent || 0}% bog‘langan
            </Badge>
          </div>
          <div className="flex items-center gap-2.5 text-[11px] text-muted-foreground font-mono">
            <span>Bog‘lanmagan: {formatNumber(summary?.unlinkedCount)}</span>
            <span>·</span>
            <span>Tugatilgan: {formatNumber(summary?.terminatedCount)}</span>
          </div>
        </Card>

        <Card className="p-3.5 gap-2 border-border/80 bg-card shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Yetkazilgan Zarar (UZS)
            </span>
            <Wallet className="h-4 w-4 text-rose-500" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xl font-extrabold font-mono text-rose-600 dark:text-rose-400 truncate">
              {formatCurrency(summary?.totalLoss)}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
            <span>Fosh etilgan: {formatCurrency(summary?.resolvedLoss)}</span>
            <span>O‘rtacha: {formatNumber(summary?.avgLoss)}</span>
          </div>
        </Card>
      </div>

      {/* 3. ASOSIY TUMANLAR KESIMIDAGI STATISTIKA JADVALI */}
      <Card className="p-0 gap-0 border-border/80 bg-card shadow-2xs overflow-hidden">
        {isLoading && !data ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="text-xs">Tumanlar kesimidagi jinoyat ishlari hisoblanmoqda...</span>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-xs text-center">
              <thead className="sticky top-0 z-30 bg-muted/95 backdrop-blur-sm">
                {/* 1-sarlavha qatori: Guruhlar */}
                <tr className="border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-40 bg-muted/95 border-r border-border w-9 px-1"
                    title="Tumanning jinoyat usullarini yoyish"
                  />
                  <th
                    rowSpan={2}
                    onClick={() => handleSort('districtName')}
                    className="sticky left-9 z-40 bg-muted/95 border-r border-border px-3 py-2.5 text-left min-w-[175px] cursor-pointer hover:bg-muted select-none"
                  >
                    <div className="flex items-center gap-1.5 text-foreground text-xs">
                      <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>Shahar / Tuman</span>
                      {renderSortIcon('districtName')}
                    </div>
                  </th>

                  <th
                    colSpan={2}
                    className="border-r border-border bg-blue-500/10 text-blue-700 dark:text-blue-300 py-1.5 px-2 whitespace-nowrap"
                  >
                    Umumiy
                  </th>

                  <th
                    colSpan={crimeCatalog.length + (showUnspecifiedCrimeCol ? 1 : 0)}
                    className="border-r border-border bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 py-1.5 px-2 whitespace-nowrap"
                  >
                    Jinoyat Moddalari (JK)
                  </th>

                  <th
                    colSpan={6}
                    className="border-r border-border bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 py-1.5 px-2 whitespace-nowrap"
                  >
                    Ijro va Bog‘lanish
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
                    onClick={() => handleSort('totalCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                  >
                    <span className="inline-flex items-center gap-1">
                      Jami {renderSortIcon('totalCount')}
                    </span>
                  </th>
                  <th className="border-r border-border px-2 py-2 whitespace-nowrap text-muted-foreground">
                    Ulush %
                  </th>

                  {crimeCatalog.map((crime) => (
                    <th
                      key={`sub-${crime.id}`}
                      onClick={() => handleSort(`crime:${crime.id}`)}
                      title={
                        crime.title && crime.title !== crime.article
                          ? `${crime.article} — ${crime.title}`
                          : crime.article
                      }
                      className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                    >
                      <span className="inline-flex items-center gap-1">
                        {crime.article} {renderSortIcon(`crime:${crime.id}`)}
                      </span>
                    </th>
                  ))}

                  {showUnspecifiedCrimeCol && (
                    <th className="border-r border-border px-2.5 py-2 whitespace-nowrap text-muted-foreground">
                      Belgilanmagan
                    </th>
                  )}

                  <th
                    onClick={() => handleSort('solvedCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Fosh etilgan {renderSortIcon('solvedCount')}
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort('solvedRate')}
                    className="border-r border-border px-2 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Fosh % {renderSortIcon('solvedRate')}
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort('sentToCourtCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Sudga {renderSortIcon('sentToCourtCount')}
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort('inInvestigationCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Tergovda {renderSortIcon('inInvestigationCount')}
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort('suspendedCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      To‘xtatilgan {renderSortIcon('suspendedCount')}
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort('linkedCount')}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Ariza bog‘l. {renderSortIcon('linkedCount')}
                    </span>
                  </th>

                  <th
                    onClick={() => handleSort('totalLoss')}
                    className="border-r border-border px-3 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                  >
                    <span className="inline-flex items-center gap-1">
                      Jami zarar {renderSortIcon('totalLoss')}
                    </span>
                  </th>
                  <th className="border-r border-border px-3 py-2 whitespace-nowrap text-muted-foreground">
                    Fosh etilgan zarar
                  </th>
                  <th className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                    O‘rtacha zarar
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border/70">
                {filteredSortedRows.length === 0 ? (
                  <tr>
                    <td colSpan={40} className="py-10 text-center text-muted-foreground">
                      Mos tuman topilmadi
                    </td>
                  </tr>
                ) : (
                  filteredSortedRows.map((row) => {
                    const isRowExpanded = expandedRowIds.includes(row.districtId);
                    const totalColSpan =
                      13 + crimeCatalog.length + (showUnspecifiedCrimeCol ? 1 : 0);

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
                              aria-label={`${row.districtName} usullarini ochish`}
                              className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              {isRowExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-primary" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </td>

                          {/* Tuman nomi */}
                          <td className="sticky left-9 z-20 bg-card border-r border-border px-3 py-2 text-left font-semibold text-foreground whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => toggleExpandRow(row.districtId)}
                              className="hover:text-primary transition-colors text-left cursor-pointer flex items-center gap-1.5"
                            >
                              <span>{row.districtName}</span>
                            </button>
                          </td>

                          {/* Umumiy: Jami + Ulush % */}
                          <td className="border-r border-border px-2.5 py-2 font-mono font-bold">
                            {row.totalCount > 0 ? (
                              <button
                                type="button"
                                onClick={() => navigateToCases({ districtId: row.districtId })}
                                className="text-primary hover:underline cursor-pointer"
                              >
                                {formatNumber(row.totalCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/50">0</span>
                            )}
                          </td>
                          <td className="border-r border-border px-2 py-2 font-mono text-[11px] text-muted-foreground">
                            {row.sharePercent}%
                          </td>

                          {/* JK Moddalari */}
                          {crimeCatalog.map((crime) => {
                            const cnt = row.crimeCounts[crime.id] || 0;
                            return (
                              <td
                                key={`cell-${row.districtId}-${crime.id}`}
                                className="border-r border-border px-2.5 py-2 font-mono font-semibold"
                              >
                                {cnt > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigateToCases({
                                        districtId: row.districtId,
                                        crimeId: crime.id,
                                      })
                                    }
                                    className="text-foreground hover:text-primary hover:underline cursor-pointer"
                                  >
                                    {formatNumber(cnt)}
                                  </button>
                                ) : (
                                  <span className="text-muted-foreground/40">0</span>
                                )}
                              </td>
                            );
                          })}

                          {showUnspecifiedCrimeCol && (
                            <td className="border-r border-border px-2.5 py-2 font-mono text-muted-foreground">
                              {row.unspecifiedCrimeCount > 0
                                ? formatNumber(row.unspecifiedCrimeCount)
                                : '0'}
                            </td>
                          )}

                          {/* Ijro va Bog'lanish */}
                          <td className="border-r border-border px-2.5 py-2 font-mono font-semibold">
                            {row.solvedCount > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToCases({
                                    districtId: row.districtId,
                                    isSolved: 'true',
                                  })
                                }
                                className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                {formatNumber(row.solvedCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/40">0</span>
                            )}
                          </td>
                          <td className="border-r border-border px-2 py-2 font-mono">
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded text-[10px] font-semibold',
                                row.solvedRate >= 50
                                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                                  : row.solvedRate > 0
                                    ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
                                    : 'text-muted-foreground/60',
                              )}
                            >
                              {row.solvedRate}%
                            </span>
                          </td>
                          <td className="border-r border-border px-2.5 py-2 font-mono">
                            {row.sentToCourtCount > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToCases({
                                    districtId: row.districtId,
                                    proceduralStage: 'SENT_TO_COURT',
                                  })
                                }
                                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                              >
                                {formatNumber(row.sentToCourtCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/40">0</span>
                            )}
                          </td>
                          <td className="border-r border-border px-2.5 py-2 font-mono">
                            {row.inInvestigationCount > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToCases({
                                    districtId: row.districtId,
                                    proceduralStage: 'IN_INVESTIGATION',
                                  })
                                }
                                className="text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                              >
                                {formatNumber(row.inInvestigationCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/40">0</span>
                            )}
                          </td>
                          <td className="border-r border-border px-2.5 py-2 font-mono">
                            {row.suspendedCount > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToCases({
                                    districtId: row.districtId,
                                    proceduralStage: 'SUSPENDED_UNKNOWN',
                                  })
                                }
                                className="text-muted-foreground hover:text-foreground hover:underline cursor-pointer"
                              >
                                {formatNumber(row.suspendedCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/40">0</span>
                            )}
                          </td>
                          <td className="border-r border-border px-2.5 py-2 font-mono">
                            {row.linkedCount > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToCases({
                                    districtId: row.districtId,
                                    linkState: 'linked',
                                  })
                                }
                                className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                              >
                                {formatNumber(row.linkedCount)}
                              </button>
                            ) : (
                              <span className="text-muted-foreground/40">0</span>
                            )}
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
                            <td colSpan={totalColSpan} className="p-0 text-left">
                              <CriminalCaseExpandedMethodsDrawer
                                row={row}
                                crimeCatalog={crimeCatalog}
                                onOpenFiltered={(crimeId, crimeMethodId) =>
                                  navigateToCases({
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
                    <td className="sticky left-9 z-40 bg-muted border-r border-border px-3 py-2.5 text-left whitespace-nowrap">
                      JAMI (Viloyat)
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono text-primary">
                      {formatNumber(summary.totalCount)}
                    </td>
                    <td className="border-r border-border px-2 py-2.5 font-mono">100%</td>

                    {crimeCatalog.map((crime) => (
                      <td
                        key={`sum-${crime.id}`}
                        className="border-r border-border px-2.5 py-2.5 font-mono"
                      >
                        {formatNumber(summary.crimeCounts[crime.id] || 0)}
                      </td>
                    ))}

                    {showUnspecifiedCrimeCol && (
                      <td className="border-r border-border px-2.5 py-2.5 font-mono">
                        {formatNumber(summary.unspecifiedCrimeCount)}
                      </td>
                    )}

                    <td className="border-r border-border px-2.5 py-2.5 font-mono text-emerald-600 dark:text-emerald-400">
                      {formatNumber(summary.solvedCount)}
                    </td>
                    <td className="border-r border-border px-2 py-2.5 font-mono">
                      {summary.solvedRate}%
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono text-blue-600 dark:text-blue-400">
                      {formatNumber(summary.sentToCourtCount)}
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono text-amber-600 dark:text-amber-400">
                      {formatNumber(summary.inInvestigationCount)}
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono">
                      {formatNumber(summary.suspendedCount)}
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono text-indigo-600 dark:text-indigo-400">
                      {formatNumber(summary.linkedCount)}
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
          </div>
        )}
      </Card>
    </div>
  );
}

interface CriminalCaseExpandedMethodsDrawerProps {
  row: CriminalCaseDistrictReportRow;
  crimeCatalog: CriminalCaseDistrictReportCrimeMeta[];
  onOpenFiltered: (crimeId: string, crimeMethodId?: string) => void;
}

function CriminalCaseExpandedMethodsDrawer({
  row,
  crimeCatalog,
  onOpenFiltered,
}: CriminalCaseExpandedMethodsDrawerProps) {
  const blocks = crimeCatalog
    .map((crime) => {
      const crimeCount = row.crimeCounts[crime.id] || 0;
      const distMethodCounts = row.methodCounts[crime.id] || {};
      const activeMethods = crime.methods
        .map((m) => ({
          id: m.id,
          name: m.name,
          group_name: m.group_name,
          count: distMethodCounts[m.id] || 0,
        }))
        .filter((m) => m.count > 0)
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

      const unspecifiedCount = distMethodCounts.__unspecified || 0;

      return {
        crime,
        crimeCount,
        activeMethods,
        unspecifiedCount,
      };
    })
    .filter((b) => b.crimeCount > 0 || b.activeMethods.length > 0);

  if (blocks.length === 0) {
    return (
      <div className="px-10 py-4 text-xs text-muted-foreground">
        Ushbu hududda tanlangan davrda qo‘zg‘atilgan jinoyat ishlari qayd etilmagan.
      </div>
    );
  }

  return (
    <div className="px-6 py-3.5 border-y border-border/70 bg-gradient-to-r from-muted/30 via-card/60 to-muted/30">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-semibold text-xs bg-card">
            {row.districtName} — Usullar kesimi
          </Badge>
          <span className="text-[11px] text-muted-foreground">
            Jami {formatNumber(row.totalCount)} ta jinoyat ishi · {formatCurrency(row.totalLoss)}{' '}
            zarar
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onOpenFiltered('', undefined)}
          className="h-7 text-[11px] gap-1 text-primary cursor-pointer"
        >
          <span>Ro‘yxatda ochish</span>
          <ExternalLink className="h-3 w-3" />
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {blocks.map(({ crime, crimeCount, activeMethods, unspecifiedCount }) => (
          <div
            key={`drawer-${row.districtId}-${crime.id}`}
            className="rounded-lg border border-border/80 bg-card p-3 space-y-2 shadow-2xs"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/60">
              <div className="min-w-0">
                <span className="font-semibold text-xs text-foreground truncate block">
                  {crime.article}
                  {crime.title && crime.title !== crime.article ? ` — ${crime.title}` : ''}
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  Zarar: {formatCurrency(row.crimeLoss[crime.id] || 0)}
                </span>
              </div>
              <Badge
                variant="secondary"
                className="font-mono text-[11px] bg-primary/10 text-primary border-primary/20 shrink-0"
              >
                {formatNumber(crimeCount)} ta
              </Badge>
            </div>

            {activeMethods.length === 0 && unspecifiedCount === 0 ? (
              <p className="text-[11px] text-muted-foreground py-1">Usullar belgilanmagan</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {activeMethods.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenFiltered(crime.id, m.id)}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-border/80 bg-muted/40 hover:bg-primary/10 hover:border-primary/40 text-[11px] transition-colors cursor-pointer"
                  >
                    <span className="text-foreground">{m.name}</span>
                    <span className="font-mono font-bold text-primary">{m.count}</span>
                  </button>
                ))}
                {unspecifiedCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-dashed border-border text-[11px] text-muted-foreground">
                    <span>Usul belgilanmagan</span>
                    <span className="font-mono font-semibold">{unspecifiedCount}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
