import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import {
  applicationsApi,
  type DistrictReportCrimeMeta,
  type DistrictReportMethodMeta,
  type DistrictReportRow,
} from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

const PERIOD_OPTIONS = [
  { key: 'today', label: 'Bugun' },
  { key: 'week', label: 'Hafta' },
  { key: 'month', label: 'Oy' },
  { key: 'year', label: 'Yil' },
  { key: 'all', label: 'Barchasi' },
  { key: 'custom', label: 'Maxsus sana' },
] as const;

type PeriodKey = (typeof PERIOD_OPTIONS)[number]['key'];
type SortField =
  | 'default'
  | 'districtName'
  | 'totalCount'
  | 'newCount'
  | 'inProgressCount'
  | 'resolvedCount'
  | 'resolutionRate'
  | 'rejectedCount'
  | 'criminalCaseCount'
  | 'repeatCount'
  | 'slaOverdueCount'
  | 'informedCount'
  | 'totalLoss'
  | `crime:${string}`
  | `method:${string}:${string}`;

const PERIOD_STORAGE_KEY = 'uvd_app_district_report_period';

function formatNumber(val?: number | null): string {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(val || 0));
}

function formatCurrency(val?: number | null): string {
  if (!val) return '0 UZS';
  return `${formatNumber(val)} UZS`;
}

function formatDateBadge(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function ApplicationsStatisticsPage() {
  const navigate = useNavigate();

  const [period, setPeriod] = useState<PeriodKey>(() => {
    try {
      const saved = window.localStorage.getItem(PERIOD_STORAGE_KEY);
      if (saved && PERIOD_OPTIONS.some((o) => o.key === saved && o.key !== 'custom')) {
        return saved as PeriodKey;
      }
    } catch {
      // ignore storage failure
    }
    return 'month';
  });
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [searchDistrict, setSearchDistrict] = useState('');

  // Qaysi jinoyat turlari (masalan: Firibgarlik, O'g'rilik) ustun sifatida kengaytirilgan
  const [expandedCrimeIds, setExpandedCrimeIds] = useState<string[]>([]);
  // Qaysi tuman qatori pastga kengaytirilgan (batafsil usullar ko'rinishi)
  const [expandedRowIds, setExpandedRowIds] = useState<string[]>([]);

  // Qo'shimcha ustun guruhlari ko'rinishi
  const [showStatuses, setShowStatuses] = useState(true);
  const [showControls, setShowControls] = useState(true);
  const [showFinancials, setShowFinancials] = useState(true);
  const [hideZeroMethods, setHideZeroMethods] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const [sortField, setSortField] = useState<SortField>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const queryParams = useMemo(
    () => ({
      period,
      startDate: period === 'custom' && customStartDate ? customStartDate : undefined,
      endDate: period === 'custom' && customEndDate ? customEndDate : undefined,
    }),
    [period, customStartDate, customEndDate],
  );

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: queryKeys.applications.districtReport(queryParams),
    queryFn: () => applicationsApi.getDistrictReport(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const handlePeriodChange = (next: PeriodKey) => {
    setPeriod(next);
    if (next !== 'custom') {
      try {
        window.localStorage.setItem(PERIOD_STORAGE_KEY, next);
      } catch {
        // ignore storage error
      }
    }
  };

  const toggleExpandCrime = (crimeId: string) => {
    setExpandedCrimeIds((prev) =>
      prev.includes(crimeId) ? prev.filter((id) => id !== crimeId) : [...prev, crimeId],
    );
  };

  const toggleExpandRow = (districtId: string) => {
    setExpandedRowIds((prev) =>
      prev.includes(districtId) ? prev.filter((id) => id !== districtId) : [...prev, districtId],
    );
  };

  const crimeCatalog = useMemo(() => data?.crimeCatalog || [], [data?.crimeCatalog]);

  const visibleMethodsByCrime = useMemo(() => {
    const map = new Map<string, DistrictReportMethodMeta[]>();
    for (const c of crimeCatalog) {
      const methods = hideZeroMethods ? c.methods.filter((m) => m.count > 0) : c.methods;
      map.set(c.id, methods);
    }
    return map;
  }, [crimeCatalog, hideZeroMethods]);

  const allCrimeIdsExpanded = useMemo(
    () => crimeCatalog.length > 0 && crimeCatalog.every((c) => expandedCrimeIds.includes(c.id)),
    [crimeCatalog, expandedCrimeIds],
  );

  const handleToggleAllCrimes = () => {
    if (allCrimeIdsExpanded) {
      setExpandedCrimeIds([]);
    } else {
      setExpandedCrimeIds(crimeCatalog.map((c) => c.id));
    }
  };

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

    const getVal = (row: DistrictReportRow): number | string => {
      if (sortField === 'districtName') return row.districtName.toLowerCase();
      if (sortField.startsWith('crime:')) {
        const cid = sortField.slice('crime:'.length);
        return row.crimeCounts[cid] || 0;
      }
      if (sortField.startsWith('method:')) {
        const [, cid, mid] = sortField.split(':');
        return row.methodCounts[cid]?.[mid] || 0;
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
  }) => {
    const params = new URLSearchParams();
    if (extra.districtId && extra.districtId !== '__UNASSIGNED__') {
      params.set('district_id', extra.districtId);
    }
    if (extra.crimeId) params.set('crime_id', extra.crimeId);
    if (extra.crimeMethodId) params.set('crime_method_id', extra.crimeMethodId);
    if (extra.status) params.set('status', extra.status);
    if (extra.repeatType) params.set('repeat_type', extra.repeatType);
    if (extra.slaFilter) params.set('sla_filter', extra.slaFilter);
    if (period !== 'all' && data?.startDate && data?.endDate) {
      params.set('date_from', data.startDate.slice(0, 10));
      params.set('date_to', data.endDate.slice(0, 10));
    }
    const qs = params.toString();
    navigate(qs ? `/applications?${qs}` : '/applications');
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      toast.info('Excel hisoboti shakllantirilmoqda...');
      const blob = await applicationsApi.exportDistrictReportExcel({
        ...queryParams,
        expandedCrimeIds,
      });
      const url = window.URL.createObjectURL(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      const today = new Date().toISOString().slice(0, 10);
      a.download = `Arizalar_Tumanlar_Statistikasi_${period}_${today}.xlsx`;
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

  return (
    <div
      className={cn(
        'w-full space-y-4',
        isFullscreen && 'fixed inset-0 z-50 bg-background p-4 sm:p-6 overflow-y-auto',
      )}
    >
      {/* 1. YUQORI BOSHQARUV PANELI: DAVR FILTRI, QIDIRUV VA EKSPORT */}
      <Card className="p-3 sm:p-4 border-border/80 bg-card/95 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Davr tugmalari (Bugun, Hafta, Oy, Yil, Barchasi, Maxsus) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground mr-1 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-primary" />
              Davr:
            </span>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-muted/60 p-1 border border-border/60">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handlePeriodChange(opt.key)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer',
                    period === opt.key
                      ? 'bg-primary text-primary-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground hover:bg-background/70',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {data?.startDate && data?.endDate && (
              <Badge
                variant="outline"
                className="font-mono text-[11px] bg-background/70 text-muted-foreground ml-1"
              >
                {formatDateBadge(data.startDate)} — {formatDateBadge(data.endDate)}
              </Badge>
            )}
          </div>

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

        {/* Jadvalni kengaytirish va ustunlar boshqaruvi */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1 mr-1">
              <Layers className="h-3.5 w-3.5 text-primary" />
              Kengaytirish:
            </span>

            {crimeCatalog.map((crime) => {
              const isExpanded = expandedCrimeIds.includes(crime.id);
              const methodCount = (visibleMethodsByCrime.get(crime.id) || []).length;
              return (
                <button
                  key={crime.id}
                  type="button"
                  onClick={() => toggleExpandCrime(crime.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-all cursor-pointer',
                    isExpanded
                      ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                      : 'bg-background border-border hover:border-primary/50 text-foreground',
                  )}
                >
                  <span>{isExpanded ? '−' : '+'}</span>
                  <span>{crime.label} usullari</span>
                  <span
                    className={cn(
                      'px-1 py-0 rounded text-[10px] font-mono',
                      isExpanded ? 'bg-primary-foreground/20' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {methodCount}
                  </span>
                </button>
              );
            })}

            {crimeCatalog.length > 1 && (
              <button
                type="button"
                onClick={handleToggleAllCrimes}
                className="px-2.5 py-1 rounded-md border border-dashed border-border text-[11px] font-medium text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors cursor-pointer"
              >
                {allCrimeIdsExpanded ? 'Usullarni yig‘ish' : 'Barcha usullarni ochish'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setShowStatuses((v) => !v)}
              className={cn(
                'px-2 py-1 rounded border font-medium transition-colors cursor-pointer',
                showStatuses
                  ? 'bg-blue-500/10 border-blue-500/30 text-blue-600 dark:text-blue-400'
                  : 'border-border text-muted-foreground',
              )}
            >
              Holatlar & J/I
            </button>
            <button
              type="button"
              onClick={() => setShowControls((v) => !v)}
              className={cn(
                'px-2 py-1 rounded border font-medium transition-colors cursor-pointer',
                showControls
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400'
                  : 'border-border text-muted-foreground',
              )}
            >
              Nazorat & SLA
            </button>
            <button
              type="button"
              onClick={() => setShowFinancials((v) => !v)}
              className={cn(
                'px-2 py-1 rounded border font-medium transition-colors cursor-pointer',
                showFinancials
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                  : 'border-border text-muted-foreground',
              )}
            >
              Zarar summasi
            </button>
            {expandedCrimeIds.length > 0 && (
              <label className="inline-flex items-center gap-1.5 pl-2 ml-1 border-l border-border/70 text-muted-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hideZeroMethods}
                  onChange={(e) => setHideZeroMethods(e.target.checked)}
                  className="rounded border-border accent-primary cursor-pointer"
                />
                <span>Bo‘sh (0) usullarni yashirish</span>
              </label>
            )}
          </div>
        </div>
      </Card>

      {/* 2. QISQACHA VILOYAT KPI KARTALARI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <Card className="p-3.5 border-border/80 bg-card shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Jami Murojaatlar
            </span>
            <FileText className="h-4 w-4 text-primary" />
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
                className="text-[10px] font-mono font-semibold px-1.5 py-0"
              >
                {c.label}: {formatNumber(c.count)}
              </Badge>
            ))}
          </div>
        </Card>

        <Card className="p-3.5 border-border/80 bg-card shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Ijro va Hal Qilinishi
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
              {formatNumber(summary?.resolvedCount)}
            </span>
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[11px] font-mono">
              {summary?.resolutionRate || 0}% hal qilingan
            </Badge>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
            <span>Yangi: {formatNumber(summary?.newCount)}</span>
            <span>•</span>
            <span>Jarayonda: {formatNumber(summary?.inProgressCount)}</span>
            <span>•</span>
            <span>Rad: {formatNumber(summary?.rejectedCount)}</span>
          </div>
        </Card>

        <Card className="p-3.5 border-border/80 bg-card shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Nazorat va Qo‘zg‘atilgan J/I
            </span>
            <ShieldAlert className="h-4 w-4 text-amber-500" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold font-mono text-foreground">
              {formatNumber(summary?.criminalCaseCount)}
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">
              Qo‘zg‘atilgan jinoyat ishi
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
              <Clock className="h-3 w-3" />
              SLA o‘tgan: {formatNumber(summary?.slaOverdueCount)}
            </span>
            <span className="text-muted-foreground">•</span>
            <span className="text-amber-600 dark:text-amber-400">
              Takroriy: {formatNumber(summary?.repeatCount)}
            </span>
          </div>
        </Card>

        <Card className="p-3.5 border-border/80 bg-card shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Yetkazilgan Zarar (UZS)
            </span>
            <Wallet className="h-4 w-4 text-rose-500" />
          </div>
          <div className="text-xl font-extrabold font-mono text-rose-600 dark:text-rose-400 truncate">
            {formatCurrency(summary?.totalLoss)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
            <span>O‘rtacha: {formatCurrency(summary?.avgLoss)}</span>
            <span>Targ‘ibot: {summary?.awarenessRate || 0}%</span>
          </div>
        </Card>
      </div>

      {/* 3. ASOSIY TUMANLAR STATISTIKASI JADVALI (1-USTUN TUMANLAR, CHAPDAN O'NGGA STATISTIKA) */}
      <Card className="overflow-hidden border-border/80 bg-card shadow-2xs">
        <div className="px-4 py-2.5 border-b border-border/70 bg-muted/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <BarChart3 className="h-4 w-4 text-primary" />
            <span>Shahar va tumanlar kesimida arizalar statistikasi</span>
            <Badge variant="outline" className="font-mono text-[10px]">
              {filteredSortedRows.length} ta hudud
            </Badge>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Qatordagi <strong className="text-foreground">▶</strong> belgisini bosib tumanning ichki
            usullarini oching, yoki raqam ustiga bosib ro‘yxatga o‘ting
          </span>
        </div>

        <div className="relative max-h-[72vh] overflow-auto">
          {isLoading && !data ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <span>Tumanlar statistikasi hisoblanmoqda...</span>
            </div>
          ) : (
            <table className="w-full border-collapse text-xs text-center">
              <thead className="sticky top-0 z-30 bg-card shadow-2xs">
                {/* 1-sarlavha qatori: Mantiqiy guruhlar */}
                <tr className="border-b border-border bg-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th
                    rowSpan={2}
                    className="sticky left-0 z-40 w-9 min-w-[36px] bg-muted border-r border-border px-1 py-2 text-center"
                    aria-label="Kengaytirish"
                  />
                  <th
                    rowSpan={2}
                    onClick={() => handleSort('districtName')}
                    className="sticky left-9 z-40 min-w-[180px] bg-muted border-r border-border px-3 py-2 text-left text-foreground cursor-pointer hover:bg-muted/80 select-none"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5">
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

                  {crimeCatalog.map((crime) => {
                    const isExpanded = expandedCrimeIds.includes(crime.id);
                    const methods = isExpanded ? visibleMethodsByCrime.get(crime.id) || [] : [];
                    const hasExtraUnspecified =
                      isExpanded &&
                      (filteredSortedRows.some(
                        (r) => (r.methodCounts[crime.id]?.__unspecified || 0) > 0,
                      ) ||
                        (summary?.methodCounts[crime.id]?.__unspecified || 0) > 0);
                    const span = 1 + methods.length + (hasExtraUnspecified ? 1 : 0);
                    return (
                      <th
                        key={`grp-${crime.id}`}
                        colSpan={span}
                        className="border-r border-border bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 py-1.5 px-2 whitespace-nowrap"
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <span>{crime.label}</span>
                          <button
                            type="button"
                            onClick={() => toggleExpandCrime(crime.id)}
                            className={cn(
                              'px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer',
                              isExpanded
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-background/80 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/15',
                            )}
                            title={
                              isExpanded
                                ? `${crime.label} usullarini yopish`
                                : `${crime.label} ichidagi usullarni yoyish`
                            }
                          >
                            {isExpanded ? '− Yig‘ish' : '+ Usullar'}
                          </button>
                        </div>
                      </th>
                    );
                  })}

                  {showUnspecifiedCrimeCol && (
                    <th
                      rowSpan={2}
                      className="border-r border-border bg-muted/50 px-2.5 py-2 whitespace-nowrap"
                    >
                      Tur belgilanmagan
                    </th>
                  )}

                  {showStatuses && (
                    <th
                      colSpan={6}
                      className="border-r border-border bg-sky-500/10 text-sky-700 dark:text-sky-300 py-1.5 px-2 whitespace-nowrap"
                    >
                      Holatlar va J/I
                    </th>
                  )}

                  {showControls && (
                    <th
                      colSpan={4}
                      className="border-r border-border bg-amber-500/10 text-amber-700 dark:text-amber-300 py-1.5 px-2 whitespace-nowrap"
                    >
                      Tasnif va Nazorat
                    </th>
                  )}

                  {showFinancials && (
                    <th
                      colSpan={3}
                      className="bg-rose-500/10 text-rose-700 dark:text-rose-300 py-1.5 px-2 whitespace-nowrap"
                    >
                      Moliyaviy Zarar (UZS)
                    </th>
                  )}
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

                  {crimeCatalog.map((crime) => {
                    const isExpanded = expandedCrimeIds.includes(crime.id);
                    const methods = isExpanded ? visibleMethodsByCrime.get(crime.id) || [] : [];
                    const hasExtraUnspecified =
                      isExpanded &&
                      (filteredSortedRows.some(
                        (r) => (r.methodCounts[crime.id]?.__unspecified || 0) > 0,
                      ) ||
                        (summary?.methodCounts[crime.id]?.__unspecified || 0) > 0);
                    return (
                      <Fragment key={`sub-${crime.id}`}>
                        <th
                          onClick={() => handleSort(`crime:${crime.id}`)}
                          className={cn(
                            'border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none',
                            isExpanded && 'bg-indigo-500/5 font-bold',
                          )}
                        >
                          <span className="inline-flex items-center gap-1">
                            Jami {renderSortIcon(`crime:${crime.id}`)}
                          </span>
                        </th>
                        {methods.map((m) => (
                          <th
                            key={`mh-${crime.id}-${m.id}`}
                            onClick={() => handleSort(`method:${crime.id}:${m.id}`)}
                            className="border-r border-border px-2 py-2 whitespace-nowrap text-[10.5px] font-medium text-muted-foreground hover:text-foreground cursor-pointer hover:bg-muted/70 select-none max-w-[150px] truncate"
                            title={m.name}
                          >
                            <span className="inline-flex items-center gap-1">
                              <span className="truncate max-w-[120px]">{m.name}</span>
                              {renderSortIcon(`method:${crime.id}:${m.id}`)}
                            </span>
                          </th>
                        ))}
                        {hasExtraUnspecified && (
                          <th className="border-r border-border px-2 py-2 whitespace-nowrap text-[10.5px] font-medium text-muted-foreground">
                            Usulsiz
                          </th>
                        )}
                      </Fragment>
                    );
                  })}

                  {showStatuses && (
                    <>
                      <th
                        onClick={() => handleSort('newCount')}
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          Yangi {renderSortIcon('newCount')}
                        </span>
                      </th>
                      <th
                        onClick={() => handleSort('inProgressCount')}
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          Jarayonda {renderSortIcon('inProgressCount')}
                        </span>
                      </th>
                      <th
                        onClick={() => handleSort('resolvedCount')}
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          Hal qilindi {renderSortIcon('resolvedCount')}
                        </span>
                      </th>
                      <th
                        onClick={() => handleSort('resolutionRate')}
                        className="border-r border-border px-2 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          Hal % {renderSortIcon('resolutionRate')}
                        </span>
                      </th>
                      <th
                        onClick={() => handleSort('rejectedCount')}
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          Rad {renderSortIcon('rejectedCount')}
                        </span>
                      </th>
                      <th
                        onClick={() => handleSort('criminalCaseCount')}
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          Qo‘zg‘atilgan J/I {renderSortIcon('criminalCaseCount')}
                        </span>
                      </th>
                    </>
                  )}

                  {showControls && (
                    <>
                      <th className="border-r border-border px-2.5 py-2 whitespace-nowrap text-muted-foreground">
                        Birlamchi
                      </th>
                      <th
                        onClick={() => handleSort('repeatCount')}
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          Takroriy {renderSortIcon('repeatCount')}
                        </span>
                      </th>
                      <th
                        onClick={() => handleSort('slaOverdueCount')}
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          SLA o‘tgan {renderSortIcon('slaOverdueCount')}
                        </span>
                      </th>
                      <th
                        onClick={() => handleSort('informedCount')}
                        className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                      >
                        <span className="inline-flex items-center gap-1">
                          Targ‘ibot {renderSortIcon('informedCount')}
                        </span>
                      </th>
                    </>
                  )}

                  {showFinancials && (
                    <>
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
                    </>
                  )}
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
                      4 +
                      crimeCatalog.reduce((acc, c) => {
                        if (!expandedCrimeIds.includes(c.id)) return acc + 1;
                        const mCount = (visibleMethodsByCrime.get(c.id) || []).length;
                        const hasUnspec =
                          filteredSortedRows.some(
                            (r) => (r.methodCounts[c.id]?.__unspecified || 0) > 0,
                          ) || (summary?.methodCounts[c.id]?.__unspecified || 0) > 0;
                        return acc + 1 + mCount + (hasUnspec ? 1 : 0);
                      }, 0) +
                      (showUnspecifiedCrimeCol ? 1 : 0) +
                      (showStatuses ? 6 : 0) +
                      (showControls ? 4 : 0) +
                      (showFinancials ? 3 : 0);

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
                          <td className="sticky left-9 z-20 bg-card border-r border-border px-3 py-2 text-left font-semibold whitespace-nowrap">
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

                          {/* Jinoyat turlari (va kengaytirilganda ichki usullar) */}
                          {crimeCatalog.map((crime) => {
                            const count = row.crimeCounts[crime.id] || 0;
                            const isExpanded = expandedCrimeIds.includes(crime.id);
                            const methods = isExpanded
                              ? visibleMethodsByCrime.get(crime.id) || []
                              : [];
                            const hasExtraUnspecified =
                              isExpanded &&
                              (filteredSortedRows.some(
                                (r) => (r.methodCounts[crime.id]?.__unspecified || 0) > 0,
                              ) ||
                                (summary?.methodCounts[crime.id]?.__unspecified || 0) > 0);
                            const unspecCount = row.methodCounts[crime.id]?.__unspecified || 0;

                            return (
                              <Fragment key={`${row.districtId}-${crime.id}`}>
                                <td
                                  className={cn(
                                    'border-r border-border px-2.5 py-2 font-mono',
                                    isExpanded && 'bg-indigo-500/[0.04] font-bold',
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

                                {methods.map((m) => {
                                  const mc = row.methodCounts[crime.id]?.[m.id] || 0;
                                  return (
                                    <td
                                      key={`${row.districtId}-${crime.id}-${m.id}`}
                                      className="border-r border-border px-2 py-2 font-mono text-[11px]"
                                    >
                                      {mc > 0 ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            navigateToApplications({
                                              districtId: row.districtId,
                                              crimeId: crime.id,
                                              crimeMethodId: m.id,
                                            })
                                          }
                                          className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                                        >
                                          {formatNumber(mc)}
                                        </button>
                                      ) : (
                                        <span className="text-muted-foreground/35">0</span>
                                      )}
                                    </td>
                                  );
                                })}

                                {hasExtraUnspecified && (
                                  <td className="border-r border-border px-2 py-2 font-mono text-[11px] text-muted-foreground">
                                    {unspecCount > 0 ? formatNumber(unspecCount) : '0'}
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

                          {/* Holatlar & J/I */}
                          {showStatuses && (
                            <>
                              <td className="border-r border-border px-2.5 py-2 font-mono text-blue-600 dark:text-blue-400">
                                {row.newCount > 0 ? formatNumber(row.newCount) : '0'}
                              </td>
                              <td className="border-r border-border px-2.5 py-2 font-mono text-amber-600 dark:text-amber-400">
                                {row.inProgressCount > 0 ? formatNumber(row.inProgressCount) : '0'}
                              </td>
                              <td className="border-r border-border px-2.5 py-2 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                {row.resolvedCount > 0 ? formatNumber(row.resolvedCount) : '0'}
                              </td>
                              <td className="border-r border-border px-2 py-2 font-mono">
                                <span
                                  className={cn(
                                    'px-1.5 py-0.5 rounded text-[10px] font-semibold',
                                    row.resolutionRate >= 50
                                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                                      : row.resolutionRate > 0
                                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
                                        : 'text-muted-foreground/60',
                                  )}
                                >
                                  {row.resolutionRate}%
                                </span>
                              </td>
                              <td className="border-r border-border px-2.5 py-2 font-mono text-muted-foreground">
                                {row.rejectedCount > 0 ? formatNumber(row.rejectedCount) : '0'}
                              </td>
                              <td className="border-r border-border px-2.5 py-2 font-mono font-semibold text-foreground">
                                {row.criminalCaseCount > 0
                                  ? formatNumber(row.criminalCaseCount)
                                  : '0'}
                              </td>
                            </>
                          )}

                          {/* Nazorat & Tasnif */}
                          {showControls && (
                            <>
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
                            </>
                          )}

                          {/* Moliyaviy zarar */}
                          {showFinancials && (
                            <>
                              <td className="border-r border-border px-3 py-2 font-mono font-semibold text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                                {row.totalLoss > 0 ? formatNumber(row.totalLoss) : '0'}
                              </td>
                              <td className="border-r border-border px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400 text-right whitespace-nowrap">
                                {row.resolvedLoss > 0 ? formatNumber(row.resolvedLoss) : '0'}
                              </td>
                              <td className="px-3 py-2 font-mono text-muted-foreground text-right whitespace-nowrap">
                                {row.avgLoss > 0 ? formatNumber(row.avgLoss) : '0'}
                              </td>
                            </>
                          )}
                        </tr>

                        {/* KENGAYTIRILGAN QATOR: SHU TUMANNING BARCHA JINOYAT USULLARI KESIMI */}
                        {isRowExpanded && (
                          <tr className="bg-muted/25">
                            <td colSpan={totalColSpan} className="p-0 text-left">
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
                <tfoot className="sticky bottom-0 z-30 bg-muted/95 border-t-2 border-border font-bold text-foreground shadow-inner">
                  <tr>
                    <td className="sticky left-0 z-40 bg-muted border-r border-border px-1 py-2.5" />
                    <td className="sticky left-9 z-40 bg-muted border-r border-border px-3 py-2.5 text-left whitespace-nowrap">
                      JAMI (Viloyat)
                    </td>
                    <td className="border-r border-border px-2.5 py-2.5 font-mono text-primary">
                      {formatNumber(summary.totalCount)}
                    </td>
                    <td className="border-r border-border px-2 py-2.5 font-mono">100%</td>

                    {crimeCatalog.map((crime) => {
                      const isExpanded = expandedCrimeIds.includes(crime.id);
                      const methods = isExpanded ? visibleMethodsByCrime.get(crime.id) || [] : [];
                      const hasExtraUnspecified =
                        isExpanded &&
                        (filteredSortedRows.some(
                          (r) => (r.methodCounts[crime.id]?.__unspecified || 0) > 0,
                        ) ||
                          (summary.methodCounts[crime.id]?.__unspecified || 0) > 0);
                      return (
                        <Fragment key={`sum-${crime.id}`}>
                          <td
                            className={cn(
                              'border-r border-border px-2.5 py-2.5 font-mono',
                              isExpanded && 'bg-indigo-500/10',
                            )}
                          >
                            {formatNumber(summary.crimeCounts[crime.id] || 0)}
                          </td>
                          {methods.map((m) => (
                            <td
                              key={`sum-m-${crime.id}-${m.id}`}
                              className="border-r border-border px-2 py-2.5 font-mono text-[11px] text-indigo-700 dark:text-indigo-300"
                            >
                              {formatNumber(summary.methodCounts[crime.id]?.[m.id] || 0)}
                            </td>
                          ))}
                          {hasExtraUnspecified && (
                            <td className="border-r border-border px-2 py-2.5 font-mono text-[11px]">
                              {formatNumber(summary.methodCounts[crime.id]?.__unspecified || 0)}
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

                    {showStatuses && (
                      <>
                        <td className="border-r border-border px-2.5 py-2.5 font-mono text-blue-600 dark:text-blue-400">
                          {formatNumber(summary.newCount)}
                        </td>
                        <td className="border-r border-border px-2.5 py-2.5 font-mono text-amber-600 dark:text-amber-400">
                          {formatNumber(summary.inProgressCount)}
                        </td>
                        <td className="border-r border-border px-2.5 py-2.5 font-mono text-emerald-600 dark:text-emerald-400">
                          {formatNumber(summary.resolvedCount)}
                        </td>
                        <td className="border-r border-border px-2 py-2.5 font-mono">
                          {summary.resolutionRate}%
                        </td>
                        <td className="border-r border-border px-2.5 py-2.5 font-mono">
                          {formatNumber(summary.rejectedCount)}
                        </td>
                        <td className="border-r border-border px-2.5 py-2.5 font-mono">
                          {formatNumber(summary.criminalCaseCount)}
                        </td>
                      </>
                    )}

                    {showControls && (
                      <>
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
                      </>
                    )}

                    {showFinancials && (
                      <>
                        <td className="border-r border-border px-3 py-2.5 font-mono text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                          {formatNumber(summary.totalLoss)}
                        </td>
                        <td className="border-r border-border px-3 py-2.5 font-mono text-emerald-600 dark:text-emerald-400 text-right whitespace-nowrap">
                          {formatNumber(summary.resolvedLoss)}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">
                          {formatNumber(summary.avgLoss)}
                        </td>
                      </>
                    )}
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
                <Badge variant="secondary" className="font-mono text-[11px] font-bold">
                  {formatNumber(crimeTotal)} ta
                </Badge>
              </div>

              {crimeTotal === 0 ? (
                <div className="text-[11px] text-muted-foreground italic py-1">
                  Ushbu davrda murojaat qayd etilmagan
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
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
