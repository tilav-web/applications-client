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
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
  | 'appCriminalCase'
  | 'appCriminalCaseRate'
  | 'ccTotal'
  | 'ccUnlinked'
  | 'ccSolved'
  | 'ccSolvedRate'
  | 'appLoss'
  | `appCrime:${string}`;

interface UnifiedDistrictReportTableProps {
  queryParams: {
    period: CalendarPeriodKey;
    startDate?: string;
    endDate?: string;
    min_amount?: number;
    max_amount?: number;
  };
  period: CalendarPeriodKey;
  dateRange: {
    startDate?: string;
    endDate?: string;
  };
  searchQuery?: string;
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
  searchQuery = '',
}: UnifiedDistrictReportTableProps) {
  const navigate = useNavigate();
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

  const sortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const rows = q
      ? mergedRows.filter((r) => r.districtName.toLowerCase().includes(q))
      : [...mergedRows];
    if (sortField === 'default') return rows;

    const getVal = (row: MergedDistrictRow): number | string => {
      if (sortField === 'districtName') return row.districtName.toLowerCase();
      if (sortField.startsWith('appCrime:')) {
        const cid = sortField.slice('appCrime:'.length);
        return row.app?.crimeCounts[cid] || 0;
      }
      switch (sortField) {
        case 'appTotal':
          return row.app?.totalCount || 0;
        case 'appCriminalCase':
          return row.app?.criminalCaseCount || 0;
        case 'appCriminalCaseRate':
          return row.app?.criminalCaseRate || 0;
        case 'ccTotal':
          return row.cc?.totalCount || 0;
        case 'ccUnlinked':
          return row.cc?.unlinkedCount || 0;
        case 'ccSolved':
          return row.cc?.solvedCount || 0;
        case 'ccSolvedRate':
          return row.cc?.solvedRate || 0;
        case 'appLoss':
          return row.app?.totalLoss || 0;
        default:
          return 0;
      }
    };

    return rows.sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (typeof va === 'string' && typeof vb === 'string') {
        return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      const na = Number(va || 0);
      const nb = Number(vb || 0);
      return sortDir === 'asc' ? na - nb : nb - na;
    });
  }, [mergedRows, searchQuery, sortField, sortDir]);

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
    if (queryParams.min_amount !== undefined) {
      params.set('min_amount', String(queryParams.min_amount));
    }
    if (queryParams.max_amount !== undefined) {
      params.set('max_amount', String(queryParams.max_amount));
    }
  };

  const navigateToApplications = (extra: {
    districtId?: string;
    crimeId?: string;
    crimeMethodId?: string;
    hasCriminalCase?: boolean;
  }) => {
    const params = new URLSearchParams();
    if (extra.districtId && extra.districtId !== '__UNASSIGNED__') {
      params.set('district_id', extra.districtId);
    }
    if (extra.crimeId) params.set('crime_id', extra.crimeId);
    if (extra.crimeMethodId) params.set('crime_method_id', extra.crimeMethodId);
    if (extra.hasCriminalCase) params.set('has_criminal_case', 'true');
    applyDateParams(params);
    const qs = params.toString();
    navigate(qs ? `/applications?${qs}` : '/applications');
  };

  const navigateToCriminalCases = (extra: {
    districtId?: string;
    crimeId?: string;
    crimeMethodId?: string;
    isSolved?: 'true' | 'false';
    linkState?: 'linked' | 'unlinked';
  }) => {
    const params = new URLSearchParams();
    if (extra.districtId && extra.districtId !== '__UNASSIGNED__') {
      params.set('district_id', extra.districtId);
    }
    if (extra.crimeId) params.set('crime_id', extra.crimeId);
    if (extra.crimeMethodId) params.set('crime_method_id', extra.crimeMethodId);
    if (extra.isSolved) params.set('is_solved', extra.isSolved);
    if (extra.linkState) params.set('link_state', extra.linkState);
    applyDateParams(params);
    const qs = params.toString();
    navigate(qs ? `/criminal-cases?${qs}` : '/criminal-cases');
  };

  const crimeColsSpan = appCrimeCatalog.length + (showAppUnspecifiedCrimeCol ? 1 : 0);
  const totalColSpan = 2 + 3 + crimeColsSpan + 4;
  const isInitialLoading = (isAppLoading && !appData) || (isCcLoading && !ccData);

  return (
    <Card className="p-0 gap-0 border-border/80 bg-card shadow-sm overflow-hidden">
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
                  title="Tumanning jinoyat usullari va bog‘liqligini ochish"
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
                  colSpan={3}
                  className="border-r border-border bg-blue-500/10 text-blue-700 dark:text-blue-300 py-1.5 px-2 whitespace-nowrap"
                >
                  Murojaat → Jinoyat Ishi Bog‘liqligi
                </th>

                {crimeColsSpan > 0 && (
                  <th
                    colSpan={crimeColsSpan}
                    className="border-r border-border bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 py-1.5 px-2 whitespace-nowrap"
                  >
                    Jinoyat Turlari Kesimida (Murojaat / J/I)
                  </th>
                )}

                <th
                  colSpan={4}
                  className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 py-1.5 px-2 whitespace-nowrap"
                >
                  Qo‘zg‘atilgan Jinoyatlar va Zarar
                </th>
              </tr>

              {/* 2-sarlavha qatori */}
              <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold text-foreground">
                <th
                  onClick={() => handleSort('appTotal')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Murojaatlar {renderSortIcon('appTotal')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('appCriminalCase')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    J/I qo‘zg‘atildi {renderSortIcon('appCriminalCase')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('appCriminalCaseRate')}
                  className="border-r border-border px-2 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Qo‘zg‘atish % {renderSortIcon('appCriminalCaseRate')}
                  </span>
                </th>

                {appCrimeCatalog.map((crime) => (
                  <th
                    key={`app-sub-${crime.id}`}
                    onClick={() => handleSort(`appCrime:${crime.id}`)}
                    className="border-r border-border px-3 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                  >
                    <span className="inline-flex items-center gap-1">
                      {crime.label} {renderSortIcon(`appCrime:${crime.id}`)}
                    </span>
                  </th>
                ))}

                {showAppUnspecifiedCrimeCol && (
                  <th className="border-r border-border px-2.5 py-2 whitespace-nowrap text-muted-foreground">
                    Belgilanmagan
                  </th>
                )}

                <th
                  onClick={() => handleSort('ccTotal')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Jami J/I {renderSortIcon('ccTotal')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('ccUnlinked')}
                  title="Jinoyat ishi qo‘zg‘atilgan, lekin tizimdagi arizalarga bog‘lanmagan"
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Bog‘lanmagan J/I {renderSortIcon('ccUnlinked')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('ccSolved')}
                  className="border-r border-border px-2.5 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Fosh etilgan {renderSortIcon('ccSolved')}
                  </span>
                </th>
                <th
                  onClick={() => handleSort('appLoss')}
                  className="px-3 py-2 whitespace-nowrap cursor-pointer hover:bg-muted/70 select-none"
                >
                  <span className="inline-flex items-center gap-1">
                    Zarar (UZS) {renderSortIcon('appLoss')}
                  </span>
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-border/70">
              {sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={totalColSpan} className="py-10 text-center text-muted-foreground">
                    Ma’lumot topilmadi
                  </td>
                </tr>
              ) : (
                sortedRows.map((row) => {
                  const isRowExpanded = expandedRowIds.includes(row.districtId);
                  const app = row.app;
                  const cc = row.cc;
                  const appTotal = app?.totalCount || 0;
                  const appCcCount = app?.criminalCaseCount || 0;
                  const appCcRate =
                    app?.criminalCaseRate ??
                    (appTotal > 0 ? Math.round((appCcCount / appTotal) * 1000) / 10 : 0);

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

                        {/* Umumiy Bog'liqlik: Murojaatlar -> J/I qo'zg'atilgani -> % */}
                        <td className="border-r border-border px-2.5 py-2 font-mono font-bold">
                          {appTotal > 0 ? (
                            <button
                              type="button"
                              onClick={() => navigateToApplications({ districtId: row.districtId })}
                              className="text-primary hover:underline cursor-pointer"
                            >
                              {formatNumber(appTotal)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2.5 py-2 font-mono font-bold">
                          {appCcCount > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToApplications({
                                  districtId: row.districtId,
                                  hasCriminalCase: true,
                                })
                              }
                              title="Shu tuman murojaatlaridan jinoyat ishi qo‘zg‘atilgan arizalarni ko‘rish"
                              className="text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                            >
                              {formatNumber(appCcCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2 py-2 font-mono">
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded text-[10px] font-semibold',
                              appCcRate >= 25
                                ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                : appCcRate > 0
                                  ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
                                  : 'text-muted-foreground/50',
                            )}
                          >
                            {appCcRate}%
                          </span>
                        </td>

                        {/* Jinoyat Turlari Kesimida (Murojaat / J/I) */}
                        {appCrimeCatalog.map((crime) => {
                          const cnt = app?.crimeCounts[crime.id] || 0;
                          const ccCnt = app?.crimeCriminalCaseCounts?.[crime.id] || 0;
                          return (
                            <td
                              key={`corr-${row.districtId}-${crime.id}`}
                              className="border-r border-border px-2.5 py-2 font-mono whitespace-nowrap"
                            >
                              {cnt > 0 ? (
                                <span className="inline-flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      navigateToApplications({
                                        districtId: row.districtId,
                                        crimeId: crime.id,
                                      })
                                    }
                                    title={`${crime.label}: ${cnt} ta murojaat`}
                                    className="font-bold text-foreground hover:text-primary hover:underline cursor-pointer"
                                  >
                                    {formatNumber(cnt)}
                                  </button>
                                  <span className="text-muted-foreground/40">/</span>
                                  {ccCnt > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigateToApplications({
                                          districtId: row.districtId,
                                          crimeId: crime.id,
                                          hasCriminalCase: true,
                                        })
                                      }
                                      title={`${cnt} ta ${crime.label} murojaatidan ${ccCnt} tasiga jinoyat qo‘zg‘atilgan`}
                                      className="px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold hover:underline cursor-pointer"
                                    >
                                      {formatNumber(ccCnt)} J/I
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-muted-foreground/45">
                                      0 J/I
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-muted-foreground/40">0</span>
                              )}
                            </td>
                          );
                        })}

                        {showAppUnspecifiedCrimeCol && (
                          <td className="border-r border-border px-2.5 py-2 font-mono whitespace-nowrap">
                            {(app?.unspecifiedCrimeCount || 0) > 0 ? (
                              <span className="inline-flex items-center gap-1 text-muted-foreground">
                                <span>{formatNumber(app?.unspecifiedCrimeCount || 0)}</span>
                                <span className="text-muted-foreground/40">/</span>
                                <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                  {formatNumber(app?.unspecifiedCrimeCriminalCaseCount || 0)} J/I
                                </span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground/40">0</span>
                            )}
                          </td>
                        )}

                        {/* Qo'zg'atilgan Jinoyatlar va Zarar */}
                        <td className="border-r border-border px-2.5 py-2 font-mono font-bold">
                          {(cc?.totalCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToCriminalCases({ districtId: row.districtId })
                              }
                              className="text-foreground hover:text-primary hover:underline cursor-pointer"
                            >
                              {formatNumber(cc?.totalCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2.5 py-2 font-mono">
                          {(cc?.unlinkedCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToCriminalCases({
                                  districtId: row.districtId,
                                  linkState: 'unlinked',
                                })
                              }
                              title="Jinoyat ishi qo‘zg‘atilgan, lekin arizalarga bog‘lanmagan ishlar"
                              className="text-amber-600 dark:text-amber-400 font-semibold hover:underline cursor-pointer"
                            >
                              {formatNumber(cc?.unlinkedCount)}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="border-r border-border px-2.5 py-2 font-mono whitespace-nowrap">
                          {(cc?.solvedCount || 0) > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                navigateToCriminalCases({
                                  districtId: row.districtId,
                                  isSolved: 'true',
                                })
                              }
                              className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                            >
                              <span>{formatNumber(cc?.solvedCount)}</span>
                              <span className="text-[10px] opacity-80">
                                ({cc?.solvedRate || 0}%)
                              </span>
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40">0</span>
                          )}
                        </td>

                        <td className="px-3 py-2 font-mono font-semibold text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                          {(app?.totalLoss || 0) > 0 ? formatNumber(app?.totalLoss) : '0'}
                        </td>
                      </tr>

                      {/* Kengaytirilgan qator: Usullar kesimidagi Murojaat -> J/I bog'liqligi */}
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
                              onOpenApplication={(crimeId, crimeMethodId, hasCriminalCase) =>
                                navigateToApplications({
                                  districtId: row.districtId,
                                  crimeId,
                                  crimeMethodId,
                                  hasCriminalCase,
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

                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-primary">
                    {formatNumber(appSummary?.totalCount || 0)}
                  </td>
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-indigo-600 dark:text-indigo-400">
                    {formatNumber(appSummary?.criminalCaseCount || 0)}
                  </td>
                  <td className="border-r border-border px-2 py-2.5 font-mono">
                    {appSummary?.criminalCaseRate ??
                      ((appSummary?.totalCount || 0) > 0
                        ? Math.round(
                            ((appSummary?.criminalCaseCount || 0) / (appSummary?.totalCount || 1)) *
                              1000,
                          ) / 10
                        : 0)}
                    %
                  </td>

                  {appCrimeCatalog.map((crime) => {
                    const cnt = appSummary?.crimeCounts[crime.id] || 0;
                    const ccCnt = appSummary?.crimeCriminalCaseCounts?.[crime.id] || 0;
                    return (
                      <td
                        key={`sum-app-${crime.id}`}
                        className="border-r border-border px-2.5 py-2.5 font-mono whitespace-nowrap"
                      >
                        <span>{formatNumber(cnt)}</span>
                        <span className="text-muted-foreground/40 mx-1">/</span>
                        <span className="text-indigo-600 dark:text-indigo-400 text-[10px]">
                          {formatNumber(ccCnt)} J/I
                        </span>
                      </td>
                    );
                  })}

                  {showAppUnspecifiedCrimeCol && (
                    <td className="border-r border-border px-2.5 py-2.5 font-mono whitespace-nowrap">
                      <span>{formatNumber(appSummary?.unspecifiedCrimeCount || 0)}</span>
                      <span className="text-muted-foreground/40 mx-1">/</span>
                      <span className="text-indigo-600 dark:text-indigo-400 text-[10px]">
                        {formatNumber(appSummary?.unspecifiedCrimeCriminalCaseCount || 0)} J/I
                      </span>
                    </td>
                  )}

                  <td className="border-r border-border px-2.5 py-2.5 font-mono">
                    {formatNumber(ccSummary?.totalCount || 0)}
                  </td>
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-amber-600 dark:text-amber-400">
                    {formatNumber(ccSummary?.unlinkedCount || 0)}
                  </td>
                  <td className="border-r border-border px-2.5 py-2.5 font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    {formatNumber(ccSummary?.solvedCount || 0)} ({ccSummary?.solvedRate || 0}%)
                  </td>
                  <td className="px-3 py-2.5 font-mono text-rose-600 dark:text-rose-400 text-right whitespace-nowrap">
                    {formatNumber(appSummary?.totalLoss || 0)}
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
  onOpenApplication: (crimeId: string, crimeMethodId?: string, hasCriminalCase?: boolean) => void;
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
  const appBlocks = appCrimeCatalog
    .map((crime) => {
      const total = appRow?.crimeCounts[crime.id] || 0;
      const ccTotal = appRow?.crimeCriminalCaseCounts?.[crime.id] || 0;
      const distMethods = appRow?.methodCounts[crime.id] || {};
      const distCcMethods = appRow?.methodCriminalCaseCounts?.[crime.id] || {};

      const activeMethods = crime.methods
        .map((m) => ({
          id: m.id,
          name: m.name,
          count: distMethods[m.id] || 0,
          ccCount: distCcMethods[m.id] || 0,
        }))
        .filter((m) => m.count > 0)
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

      return {
        crime,
        total,
        ccTotal,
        loss: appRow?.crimeLoss[crime.id] || 0,
        activeMethods,
        unspecifiedCount: distMethods.__unspecified || 0,
        unspecifiedCcCount: distCcMethods.__unspecified || 0,
      };
    })
    .filter((b) => b.total > 0 || b.activeMethods.length > 0);

  const ccBlocks = ccCrimeCatalog
    .map((crime) => {
      const total = ccRow?.crimeCounts[crime.id] || 0;
      const distMethods = ccRow?.methodCounts[crime.id] || {};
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
        loss: ccRow?.crimeLoss[crime.id] || 0,
        activeMethods,
        unspecifiedCount: distMethods.__unspecified || 0,
      };
    })
    .filter((b) => b.total > 0 || b.activeMethods.length > 0);

  return (
    <div className="px-6 py-4 border-y border-border/70 bg-gradient-to-r from-muted/30 via-card/60 to-muted/30 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="font-semibold text-xs bg-card">
            {districtName} — Murojaat va Jinoyat Ishi Bog‘liqligi
          </Badge>
          <span className="text-[11px] text-muted-foreground font-mono">
            {formatNumber(appRow?.totalCount || 0)} ta murojaatdan{' '}
            <strong className="text-indigo-600 dark:text-indigo-400">
              {formatNumber(appRow?.criminalCaseCount || 0)}
            </strong>{' '}
            tasiga J/I qo‘zg‘atilgan ({formatCurrency(appRow?.totalLoss)})
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Arizalar -> J/I usullari kesimi */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              Murojaat turlari va usullari (Ariza / J/I)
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
              {appBlocks.map(
                ({
                  crime,
                  total,
                  ccTotal,
                  loss,
                  activeMethods,
                  unspecifiedCount,
                  unspecifiedCcCount,
                }) => (
                  <div
                    key={`u-app-${districtId}-${crime.id}`}
                    className="rounded-lg border border-border/80 bg-card p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-foreground">{crime.label}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {formatCurrency(loss)}
                        </span>
                        <Badge
                          variant="secondary"
                          className="font-mono text-[10px] bg-blue-500/10 text-blue-700 dark:text-blue-300"
                        >
                          {formatNumber(total)} ariza · {formatNumber(ccTotal)} J/I
                        </Badge>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeMethods.map((m) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border/80 bg-muted/40 text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenApplication(crime.id, m.id)}
                            className="hover:text-primary hover:underline cursor-pointer"
                          >
                            {m.name}: <strong className="font-mono">{m.count}</strong>
                          </button>
                          {m.ccCount > 0 && (
                            <button
                              type="button"
                              onClick={() => onOpenApplication(crime.id, m.id, true)}
                              className="px-1 py-0 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] font-bold hover:underline cursor-pointer"
                              title="Shu usul bo‘yicha jinoyat ishi qo‘zg‘atilgan arizalar"
                            >
                              {m.ccCount} J/I
                            </button>
                          )}
                        </span>
                      ))}
                      {unspecifiedCount > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-dashed border-border text-[11px] text-muted-foreground">
                          Usul belgilanmagan:{' '}
                          <strong className="font-mono">{unspecifiedCount}</strong>
                          {unspecifiedCcCount > 0 && (
                            <span className="text-indigo-600 dark:text-indigo-400 font-mono font-bold">
                              / {unspecifiedCcCount} J/I
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                ),
              )}
            </div>
          )}
        </div>

        {/* Qo'zg'atilgan jinoyatlar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              Qo‘zg‘atilgan Jinoyatlar (JK Moddalar va Usullar)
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
                        {formatNumber(total)} ta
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
