import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  applicationsApi,
  type CriminalCaseDistrictReportCrimeMeta,
  type CriminalCaseDistrictReportRow,
  criminalCasesApi,
  type DistrictReportCrimeMeta,
  type DistrictReportRow,
} from '@/lib/api';
import type { CalendarPeriodKey } from '@/lib/date';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

type SortField =
  | 'default'
  | 'districtName'
  | 'appTotal'
  | 'appRepeat'
  | 'appSlaOverdue'
  | 'appInformed'
  | 'appLoss'
  | 'ccTotal'
  | 'ccSolved'
  | 'ccSolvedRate'
  | 'ccSentToCourt'
  | 'ccInInvestigation'
  | 'ccLinked'
  | 'ccLoss'
  | `appCrime:${string}`
  | `ccCrime:${string}`;

interface UnifiedDistrictReportTableProps {
  queryParams: {
    period: CalendarPeriodKey;
    startDate?: string;
    endDate?: string;
  };
  period: CalendarPeriodKey;
  dateRange: {
    startDate?: string;
    endDate?: string;
  };
}

interface MergedDistrictRow {
  districtId: string;
  districtName: string;
  app: DistrictReportRow | null;
  cc: CriminalCaseDistrictReportRow | null;
}

function formatNumber(val?: number | null): string {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(val || 0));
}

function formatCurrency(val?: number | null): string {
  if (!val) return '0 UZS';
  return `${formatNumber(val)} UZS`;
}

export function UnifiedDistrictReportTable({
  queryParams,
  period,
  dateRange,
}: UnifiedDistrictReportTableProps) {
  const navigate = useNavigate();
  const [searchDistrict, setSearchDistrict] = useState('');
  const [expandedRowIds, setExpandedRowIds] = useState<string[]>([]);
  const [sortField, setSortField] = useState<SortField>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const { data: appData, isLoading: isAppLoading } = useQuery({
    queryKey: queryKeys.applications.districtReport(queryParams),
    queryFn: () => applicationsApi.getDistrictReport(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const { data: ccData, isLoading: isCcLoading } = useQuery({
    queryKey: queryKeys.criminalCases.districtReport(queryParams),
    queryFn: () => criminalCasesApi.getDistrictReport(queryParams),
    placeholderData: keepPreviousData,
    staleTime: 45_000,
  });

  const appCrimeCatalog = useMemo(() => appData?.crimeCatalog || [], [appData?.crimeCatalog]);
  const ccCrimeCatalog = useMemo(() => ccData?.crimeCatalog || [], [ccData?.crimeCatalog]);
  const appSummary = appData?.summary;
  const ccSummary = ccData?.summary;

  const showAppUnspecifiedCrimeCol = (appSummary?.unspecifiedCrimeCount || 0) > 0;
  const showCcUnspecifiedCrimeCol = (ccSummary?.unspecifiedCrimeCount || 0) > 0;

  const mergedRows = useMemo<MergedDistrictRow[]>(() => {
    const appRows = appData?.rows || [];
    const ccRows = ccData?.rows || [];
    const ccByDistrict = new Map(ccRows.map((r) => [r.districtId, r]));
    const seen = new Set<string>();
    const list: MergedDistrictRow[] = [];

    for (const ar of appRows) {
      seen.add(ar.districtId);
      list.push({
        districtId: ar.districtId,
        districtName: ar.districtName,
        app: ar,
        cc: ccByDistrict.get(ar.districtId) || null,
      });
    }

    for (const cr of ccRows) {
      if (seen.has(cr.districtId)) continue;
      list.push({
        districtId: cr.districtId,
        districtName: cr.districtName,
        app: null,
        cc: cr,
      });
    }

    return list;
  }, [appData?.rows, ccData?.rows]);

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
    const q = searchDistrict.trim().toLowerCase();
    const filtered = q
      ? mergedRows.filter((r) => r.districtName.toLowerCase().includes(q))
      : [...mergedRows];

    if (sortField === 'default') return filtered;

    const getVal = (row: MergedDistrictRow): number | string => {
      if (sortField === 'districtName') return row.districtName.toLowerCase();
      if (sortField.startsWith('appCrime:')) {
        const cid = sortField.slice('appCrime:'.length);
        return row.app?.crimeCounts[cid] || 0;
      }
      if (sortField.startsWith('ccCrime:')) {
        const cid = sortField.slice('ccCrime:'.length);
        return row.cc?.crimeCounts[cid] || 0;
      }
      switch (sortField) {
        case 'appTotal':
          return row.app?.totalCount || 0;
        case 'appRepeat':
          return row.app?.repeatCount || 0;
        case 'appSlaOverdue':
          return row.app?.slaOverdueCount || 0;
        case 'appInformed':
          return row.app?.informedCount || 0;
        case 'appLoss':
          return row.app?.totalLoss || 0;
        case 'ccTotal':
          return row.cc?.totalCount || 0;
        case 'ccSolved':
          return row.cc?.solvedCount || 0;
        case 'ccSolvedRate':
          return row.cc?.solvedRate || 0;
        case 'ccSentToCourt':
          return row.cc?.sentToCourtCount || 0;
        case 'ccInInvestigation':
          return row.cc?.inInvestigationCount || 0;
        case 'ccLinked':
          return row.cc?.linkedCount || 0;
        case 'ccLoss':
          return row.cc?.totalLoss || 0;
        default:
          return 0;
      }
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
  }, [mergedRows, searchDistrict, sortField, sortDir]);

  const toggleExpandRow = (districtId: string) => {
    setExpandedRowIds((prev) =>
      prev.includes(districtId) ? prev.filter((id) => id !== districtId) : [...prev, districtId],
    );
  };

  const applyDateParams = (params: URLSearchParams) => {
    const start = dateRange.startDate || appData?.startDate?.slice(0, 10);
    const end = dateRange.endDate || appData?.endDate?.slice(0, 10);
    if (period !== 'all' && start && end) {
      params.set('date_from', start);
      params.set('date_to', end);
    }
  };

  const navigateToApplications = (extra: {
    districtId?: string;
    crimeId?: string;
    crimeMethodId?: string;
    repeatType?: string;
    slaFilter?: string;
  }) => {
    const params = new URLSearchParams();
    if (extra.districtId && extra.districtId !== '__UNASSIGNED__') {
      params.set('district_id', extra.districtId);
    }
    if (extra.crimeId) params.set('crime_id', extra.crimeId);
    if (extra.crimeMethodId) params.set('crime_method_id', extra.crimeMethodId);
    if (extra.repeatType) params.set('repeat_type', extra.repeatType);
    if (extra.slaFilter) params.set('sla_filter', extra.slaFilter);
    applyDateParams(params);
    const qs = params.toString();
    navigate(qs ? `/applications?${qs}` : '/applications');
  };

  const navigateToCriminalCases = (extra: {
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
    if (extra.crimeId) params.set('crime_id', extra.crimeId);
    if (extra.crimeMethodId) params.set('crime_method_id', extra.crimeMethodId);
    if (extra.proceduralStage) params.set('procedural_stage', extra.proceduralStage);
    if (extra.isSolved) params.set('is_solved', extra.isSolved);
    if (extra.linkState) params.set('link_state', extra.linkState);
    applyDateParams(params);
    const qs = params.toString();
    navigate(qs ? `/criminal-cases?${qs}` : '/criminal-cases');
  };

  const appColSpan = 5 + appCrimeCatalog.length + (showAppUnspecifiedCrimeCol ? 1 : 0);
  const ccColSpan = 6 + ccCrimeCatalog.length + (showCcUnspecifiedCrimeCol ? 1 : 0);
  const totalColSpan = 2 + appColSpan + ccColSpan;
  const isInitialLoading = (isAppLoading && !appData) || (isCcLoading && !ccData);

  return (
    <Card className="p-0 gap-0 border-border/80 bg-card shadow-sm overflow-hidden">
      {/* Compact Header Toolbar */}
      <div className="px-4 py-3 border-b border-border/70 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-card/80">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-foreground">
            Shahar va Tumanlar Kesimida Yagona Hisobot (Arizalar & Qo‘zg‘atilgan Jinoyatlar)
          </h3>
          {appSummary && ccSummary && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="secondary"
                className="font-mono text-[10px] bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25"
              >
                Arizalar: {formatNumber(appSummary.totalCount)}
              </Badge>
              <Badge
                variant="secondary"
                className="font-mono text-[10px] bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/25"
              >
                Jinoyat ishlari: {formatNumber(ccSummary.totalCount)}
              </Badge>
              <Badge
                variant="secondary"
                className="font-mono text-[10px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
              >
                Fosh: {ccSummary.solvedRate}%
              </Badge>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-52">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              id="dashboard-unified-district-search"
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
            onClick={() => navigate('/applications/statistics')}
            className="h-8 gap-1 text-xs cursor-pointer"
          >
            <span>Arizalar hisoboti</span>
            <ExternalLink className="h-3 w-3" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate('/criminal-cases/statistics')}
            className="h-8 gap-1 text-xs cursor-pointer"
          >
            <span>J/I hisoboti</span>
            <ExternalLink className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {isInitialLoading ? (
        <div className="py-14 flex flex-col items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <span className="text-xs">Hududiy statistikalar yuklanmoqda...</span>
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="w-full border-collapse text-xs text-center">
            <thead className="sticky top-0 z-30 bg-muted/95 backdrop-blur-sm">
              {/* 1-sarlavha qatori */}
              <tr className="border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <th
                  rowSpan={2}
                  className="sticky left-0 z-40 bg-muted/95 border-r border-border w-9 px-1"
                  title="Tumanning jinoyat usullarini ochish"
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
                  colSpan={appColSpan}
                  className="border-r-2 border-border bg-blue-500/10 text-blue-700 dark:text-blue-300 py-1.5 px-2 whitespace-nowrap"
                >
                  Arizalar & Murojaatlar
                </th>

                <th
                  colSpan={ccColSpan}
                  className="bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 py-1.5 px-2 whitespace-nowrap"
                >
                  Qo‘zg‘atilgan Jinoyatlar (1-Shakl)
                </th>
              </tr>

              {/* 2-sarlavha qatori */}
              <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold text-foreground">
                {/* Arizalar ustunlari */}
                <th
                  onClick={() => handleSort('appTotal')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Jami {renderSortIcon('appTotal')}
                  </span>
                </th>
                {appCrimeCatalog.map((crime) => (
                  <th
                    key={`app-sub-${crime.id}`}
                    onClick={() => handleSort(`appCrime:${crime.id}`)}
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                  >
                    <span className="inline-flex items-center gap-1">
                      {crime.label} {renderSortIcon(`appCrime:${crime.id}`)}
                    </span>
                  </th>
                ))}
                {showAppUnspecifiedCrimeCol && (
                  <th className="border-r border-border px-2 py-2 whitespace-nowrap text-muted-foreground">
                    Belgilanmagan
                  </th>
                )}
                <th
                  onClick={() => handleSort('appRepeat')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    Takroriy {renderSortIcon('appRepeat')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('appSlaOverdue')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    SLA {renderSortIcon('appSlaOverdue')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('appInformed')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    Targ‘ibot {renderSortIcon('appInformed')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('appLoss')}
                  className="border-r-2 border-border px-3 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    Zarar (UZS) {renderSortIcon('appLoss')}
                  </span>
                </th>

                {/* Qo'zg'atilgan jinoyatlar ustunlari */}
                <th
                  onClick={() => handleSort('ccTotal')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Jami J/I {renderSortIcon('ccTotal')}
                  </span>
                </th>
                {ccCrimeCatalog.map((crime) => (
                  <th
                    key={`cc-sub-${crime.id}`}
                    onClick={() => handleSort(`ccCrime:${crime.id}`)}
                    title={
                      crime.title && crime.title !== crime.article
                        ? `${crime.article} — ${crime.title}`
                        : crime.article
                    }
                    className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                  >
                    <span className="inline-flex items-center gap-1">
                      {crime.article} {renderSortIcon(`ccCrime:${crime.id}`)}
                    </span>
                  </th>
                ))}
                {showCcUnspecifiedCrimeCol && (
                  <th className="border-r border-border px-2 py-2 whitespace-nowrap text-muted-foreground">
                    Belgilanmagan
                  </th>
                )}
                <th
                  onClick={() => handleSort('ccSolved')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    Fosh {renderSortIcon('ccSolved')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('ccSolvedRate')}
                  className="border-r border-border px-2 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    Fosh % {renderSortIcon('ccSolvedRate')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('ccSentToCourt')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    Sudga {renderSortIcon('ccSentToCourt')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('ccInInvestigation')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    Tergovda {renderSortIcon('ccInInvestigation')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('ccLinked')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    Bog‘langan {renderSortIcon('ccLinked')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('ccLoss')}
                  className="px-3 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70"
                >
                  <span className="inline-flex items-center gap-1">
                    J/I Zarar {renderSortIcon('ccLoss')}
                  </span>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border/70">
              {filteredSortedRows.length === 0 ? (
                <tr>
                  <td colSpan={totalColSpan} className="py-10 text-center text-muted-foreground">
                    Mos tuman topilmadi
                  </td>
                </tr>
              ) : (
                filteredSortedRows.map((row) => {
                  const isRowExpanded = expandedRowIds.includes(row.districtId);
                  const app = row.app;
                  const cc = row.cc;

                  return (
                    <Fragment key={row.districtId}>
                      <tr
                        className={cn(
                          'transition-colors hover:bg-primary/[0.04]',
                          isRowExpanded && 'bg-primary/[0.04]',
                        )}
                      >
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

                        <td className="sticky left-9 z-20 bg-card border-r border-border px-3 py-2 text-left font-semibold text-foreground whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleExpandRow(row.districtId)}
                            className="hover:text-primary transition-colors text-left cursor-pointer"
                          >
                            {row.districtName}
                          </button>
                        </td>

                        {/* Arizalar kataklari */}
                        <td className="border-r border-border px-2.5 py-2 font-mono font-bold">
                          {(app?.totalCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() => navigateToApplications({ districtId: row.districtId })}
                              className="text-primary hover:underline cursor-pointer"
                            >
                              {formatNumber(app?.totalCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        {appCrimeCatalog.map((crime) => {
                          const cnt = app?.crimeCounts[crime.id] || 0;
                          return (
                            <td
                              key={`app-${row.districtId}-${crime.id}`}
                              className="border-r border-border px-2.5 py-2 font-mono font-semibold"
                            >
                              {cnt > 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateToApplications({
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

                        {showAppUnspecifiedCrimeCol && (
                          <td className="border-r border-border px-2 py-2 font-mono text-muted-foreground">
                            {formatNumber(app?.unspecifiedCrimeCount || 0)}
                          </td>
                        )}

                        <td className="border-r border-border px-2.5 py-2 font-mono">
                          {(app?.repeatCount || 0) > 0 ? (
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
                              {formatNumber(app?.repeatCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2.5 py-2 font-mono">
                          {(app?.slaOverdueCount || 0) > 0 ? (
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
                              {formatNumber(app?.slaOverdueCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2.5 py-2 font-mono text-muted-foreground whitespace-nowrap">
                          {(app?.informedCount || 0) > 0
                            ? `${app?.informedCount} (${app?.awarenessRate || 0}%)`
                            : '0'}
                        </td>

                        <td className="border-r-2 border-border px-3 py-2 font-mono font-semibold text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                          {(app?.totalLoss || 0) > 0 ? formatNumber(app?.totalLoss) : '0'}
                        </td>

                        {/* Qo'zg'atilgan jinoyatlar kataklari */}
                        <td className="border-r border-border px-2.5 py-2 font-mono font-bold">
                          {(cc?.totalCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToCriminalCases({ districtId: row.districtId })
                              }
                              className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              {formatNumber(cc?.totalCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        {ccCrimeCatalog.map((crime) => {
                          const cnt = cc?.crimeCounts[crime.id] || 0;
                          return (
                            <td
                              key={`cc-${row.districtId}-${crime.id}`}
                              className="border-r border-border px-2.5 py-2 font-mono font-semibold"
                            >
                              {cnt > 0 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigateToCriminalCases({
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

                        {showCcUnspecifiedCrimeCol && (
                          <td className="border-r border-border px-2 py-2 font-mono text-muted-foreground">
                            {formatNumber(cc?.unspecifiedCrimeCount || 0)}
                          </td>
                        )}

                        <td className="border-r border-border px-2.5 py-2 font-mono font-semibold">
                          {(cc?.solvedCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToCriminalCases({
                                  districtId: row.districtId,
                                  isSolved: 'true',
                                })
                              }
                              className="text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              {formatNumber(cc?.solvedCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2 py-2 font-mono">
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded text-[10px] font-semibold',
                              (cc?.solvedRate || 0) >= 50
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                                : (cc?.solvedRate || 0) > 0
                                  ? 'bg-amber-500/12 text-amber-700 dark:text-amber-400'
                                  : 'text-muted-foreground/60',
                            )}
                          >
                            {cc?.solvedRate || 0}%
                          </span>
                        </td>

                        <td className="border-r border-border px-2.5 py-2 font-mono">
                          {(cc?.sentToCourtCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToCriminalCases({
                                  districtId: row.districtId,
                                  proceduralStage: 'SENT_TO_COURT',
                                })
                              }
                              className="text-blue-600 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
                            >
                              {formatNumber(cc?.sentToCourtCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2.5 py-2 font-mono">
                          {(cc?.inInvestigationCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToCriminalCases({
                                  districtId: row.districtId,
                                  proceduralStage: 'IN_INVESTIGATION',
                                })
                              }
                              className="text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                            >
                              {formatNumber(cc?.inInvestigationCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2.5 py-2 font-mono">
                          {(cc?.linkedCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToCriminalCases({
                                  districtId: row.districtId,
                                  linkState: 'linked',
                                })
                              }
                              className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                            >
                              {formatNumber(cc?.linkedCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="px-3 py-2 font-mono font-semibold text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                          {(cc?.totalLoss || 0) > 0 ? formatNumber(cc?.totalLoss) : '0'}
                        </td>
                      </tr>

                      {/* Kengaytirilgan qator: Arizalar + Qo'zg'atilgan jinoyatlar usullari kesimi */}
                      {isRowExpanded && (
                        <tr className="bg-muted/25">
                          <td colSpan={totalColSpan} className="p-0 text-left">
                            <UnifiedExpandedMethodsDrawer
                              districtName={row.districtName}
                              districtId={row.districtId}
                              appRow={app}
                              ccRow={cc}
                              appCrimeCatalog={appCrimeCatalog}
                              ccCrimeCatalog={ccCrimeCatalog}
                              onOpenApplication={(crimeId, crimeMethodId) =>
                                navigateToApplications({
                                  districtId: row.districtId,
                                  crimeId,
                                  crimeMethodId,
                                })
                              }
                              onOpenCriminalCase={(crimeId, crimeMethodId) =>
                                navigateToCriminalCases({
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

            {(appSummary || ccSummary) && (
              <tfoot className="bg-muted/95 border-t-2 border-border font-bold text-foreground shadow-inner">
                <tr>
                  <td className="sticky left-0 z-40 bg-muted border-r border-border px-1 py-2.5" />
                  <td className="sticky left-9 z-40 bg-muted border-r border-border px-3 py-2.5 text-left whitespace-nowrap">
                    JAMI (Viloyat)
                  </td>

                  {/* Arizalar jami */}
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-primary">
                    {formatNumber(appSummary?.totalCount || 0)}
                  </td>
                  {appCrimeCatalog.map((crime) => (
                    <td
                      key={`sum-app-${crime.id}`}
                      className="border-r border-border px-2.5 py-2.5 font-mono"
                    >
                      {formatNumber(appSummary?.crimeCounts[crime.id] || 0)}
                    </td>
                  ))}
                  {showAppUnspecifiedCrimeCol && (
                    <td className="border-r border-border px-2 py-2.5 font-mono">
                      {formatNumber(appSummary?.unspecifiedCrimeCount || 0)}
                    </td>
                  )}
                  <td className="border-r border-border px-2.5 py-2.5 font-mono">
                    {formatNumber(appSummary?.repeatCount || 0)}
                  </td>
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-rose-600 dark:text-rose-400">
                    {formatNumber(appSummary?.slaOverdueCount || 0)}
                  </td>
                  <td className="border-r border-border px-2.5 py-2.5 font-mono whitespace-nowrap">
                    {appSummary?.informedCount || 0} ({appSummary?.awarenessRate || 0}%)
                  </td>
                  <td className="border-r-2 border-border px-3 py-2.5 font-mono text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                    {formatNumber(appSummary?.totalLoss || 0)}
                  </td>

                  {/* Qo'zg'atilgan jinoyatlar jami */}
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-indigo-600 dark:text-indigo-400">
                    {formatNumber(ccSummary?.totalCount || 0)}
                  </td>
                  {ccCrimeCatalog.map((crime) => (
                    <td
                      key={`sum-cc-${crime.id}`}
                      className="border-r border-border px-2.5 py-2.5 font-mono"
                    >
                      {formatNumber(ccSummary?.crimeCounts[crime.id] || 0)}
                    </td>
                  ))}
                  {showCcUnspecifiedCrimeCol && (
                    <td className="border-r border-border px-2 py-2.5 font-mono">
                      {formatNumber(ccSummary?.unspecifiedCrimeCount || 0)}
                    </td>
                  )}
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-emerald-600 dark:text-emerald-400">
                    {formatNumber(ccSummary?.solvedCount || 0)}
                  </td>
                  <td className="border-r border-border px-2 py-2.5 font-mono">
                    {ccSummary?.solvedRate || 0}%
                  </td>
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-blue-600 dark:text-blue-400">
                    {formatNumber(ccSummary?.sentToCourtCount || 0)}
                  </td>
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-amber-600 dark:text-amber-400">
                    {formatNumber(ccSummary?.inInvestigationCount || 0)}
                  </td>
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-indigo-600 dark:text-indigo-400">
                    {formatNumber(ccSummary?.linkedCount || 0)}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                    {formatNumber(ccSummary?.totalLoss || 0)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </Card>
  );
}

interface UnifiedExpandedMethodsDrawerProps {
  districtName: string;
  districtId: string;
  appRow: DistrictReportRow | null;
  ccRow: CriminalCaseDistrictReportRow | null;
  appCrimeCatalog: DistrictReportCrimeMeta[];
  ccCrimeCatalog: CriminalCaseDistrictReportCrimeMeta[];
  onOpenApplication: (crimeId: string, crimeMethodId?: string) => void;
  onOpenCriminalCase: (crimeId: string, crimeMethodId?: string) => void;
}

function UnifiedExpandedMethodsDrawer({
  districtName,
  districtId,
  appRow,
  ccRow,
  appCrimeCatalog,
  ccCrimeCatalog,
  onOpenApplication,
  onOpenCriminalCase,
}: UnifiedExpandedMethodsDrawerProps) {
  const buildBlocks = <
    TCatalog extends {
      id: string;
      label: string;
      methods: Array<{ id: string; name: string }>;
    },
  >(
    catalog: TCatalog[],
    counts?: Record<string, number>,
    losses?: Record<string, number>,
    methodCounts?: Record<string, Record<string, number>>,
  ) =>
    catalog
      .map((crime) => {
        const total = counts?.[crime.id] || 0;
        const distMethods = methodCounts?.[crime.id] || {};
        const activeMethods = crime.methods
          .map((m) => ({
            id: m.id,
            name: m.name,
            count: distMethods[m.id] || 0,
          }))
          .filter((m) => m.count > 0)
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
        return {
          crime,
          total,
          loss: losses?.[crime.id] || 0,
          activeMethods,
          unspecifiedCount: distMethods.__unspecified || 0,
        };
      })
      .filter((b) => b.total > 0 || b.activeMethods.length > 0);

  const appBlocks = buildBlocks(
    appCrimeCatalog,
    appRow?.crimeCounts,
    appRow?.crimeLoss,
    appRow?.methodCounts,
  );
  const ccBlocks = buildBlocks(
    ccCrimeCatalog,
    ccRow?.crimeCounts,
    ccRow?.crimeLoss,
    ccRow?.methodCounts,
  );

  return (
    <div className="px-6 py-4 border-y border-border/70 bg-gradient-to-r from-muted/30 via-card/60 to-muted/30 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-semibold text-xs bg-card">
            {districtName} — Usullar va Moddalar Kesimi
          </Badge>
          <span className="text-[11px] text-muted-foreground font-mono">
            Arizalar: {formatNumber(appRow?.totalCount || 0)} ({formatCurrency(appRow?.totalLoss)})
            · J/I: {formatNumber(ccRow?.totalCount || 0)} ({formatCurrency(ccRow?.totalLoss)})
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Arizalar usullari */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              Arizalar bo‘yicha usullar
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenApplication('', undefined)}
              className="h-6 px-2 text-[11px] gap-1 text-primary cursor-pointer"
            >
              <span>Arizalar ro‘yxati</span>
              <ExternalLink className="h-3 w-3" />
            </Button>
          </div>
          {appBlocks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
              Tanlangan davrda arizalar qayd etilmagan.
            </div>
          ) : (
            <div className="space-y-2">
              {appBlocks.map(({ crime, total, loss, activeMethods, unspecifiedCount }) => (
                <div
                  key={`u-app-${districtId}-${crime.id}`}
                  className="rounded-lg border border-border/80 bg-card p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-foreground">{crime.label}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {formatCurrency(loss)}
                      </span>
                      <Badge
                        variant="secondary"
                        className="font-mono text-[10px] bg-blue-500/10 text-blue-700 dark:text-blue-300"
                      >
                        {formatNumber(total)}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeMethods.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onOpenApplication(crime.id, m.id)}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-border/80 bg-muted/40 hover:bg-primary/10 hover:border-primary/40 text-[11px] transition-colors cursor-pointer"
                      >
                        <span>{m.name}</span>
                        <span className="font-mono font-bold text-primary">{m.count}</span>
                      </button>
                    ))}
                    {unspecifiedCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-dashed border-border text-[11px] text-muted-foreground">
                        Usul belgilanmagan:{' '}
                        <strong className="font-mono">{unspecifiedCount}</strong>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Qo'zg'atilgan jinoyatlar usullari */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              Qo‘zg‘atilgan jinoyatlar (JK modda va usullar)
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenCriminalCase('', undefined)}
              className="h-6 px-2 text-[11px] gap-1 text-primary cursor-pointer"
            >
              <span>J/I ro‘yxati</span>
              <ExternalLink className="h-3 w-3" />
            </Button>
          </div>
          {ccBlocks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border/70 p-3 text-xs text-muted-foreground">
              Tanlangan davrda qo‘zg‘atilgan jinoyat ishlari qayd etilmagan.
            </div>
          ) : (
            <div className="space-y-2">
              {ccBlocks.map(({ crime, total, loss, activeMethods, unspecifiedCount }) => (
                <div
                  key={`u-cc-${districtId}-${crime.id}`}
                  className="rounded-lg border border-border/80 bg-card p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs text-foreground">
                      {crime.article}
                      {crime.title && crime.title !== crime.article ? ` — ${crime.title}` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {formatCurrency(loss)}
                      </span>
                      <Badge
                        variant="secondary"
                        className="font-mono text-[10px] bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                      >
                        {formatNumber(total)}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeMethods.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onOpenCriminalCase(crime.id, m.id)}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-border/80 bg-muted/40 hover:bg-primary/10 hover:border-primary/40 text-[11px] transition-colors cursor-pointer"
                      >
                        <span>{m.name}</span>
                        <span className="font-mono font-bold text-primary">{m.count}</span>
                      </button>
                    ))}
                    {unspecifiedCount > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-dashed border-border text-[11px] text-muted-foreground">
                        Usul belgilanmagan:{' '}
                        <strong className="font-mono">{unspecifiedCount}</strong>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
