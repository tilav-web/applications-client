import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  FileText,
  MapPin,
  Scale,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { DashboardStatsCardsSkeleton } from '@/components/ui/page-skeletons';
import type { CalendarPeriodKey } from '@/lib/date';

import type { DashboardStatsPanelSummary } from './dashboard-stats-summary';

interface DashboardStatsPanelProps {
  stats: DashboardStatsPanelSummary;
  isLoading: boolean;
  isFetching?: boolean;
  period: CalendarPeriodKey;
  dateRange: {
    startDate?: string;
    endDate?: string;
  };
  onClearDistrict: () => void;
  onClosePanel: () => void;
}

function formatNumber(val?: number | null): string {
  return new Intl.NumberFormat('uz-UZ').format(Math.round(val || 0));
}

function formatCurrency(val?: number | null): string {
  return `${formatNumber(val)} UZS`;
}

export function DashboardStatsPanel({
  stats,
  isLoading,
  isFetching = false,
  period,
  dateRange,
  onClearDistrict,
  onClosePanel,
}: DashboardStatsPanelProps) {
  const navigate = useNavigate();

  const buildFilterQs = (extra: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    if (stats.districtId) {
      params.set('district_id', stats.districtId);
    }
    if (period !== 'all' && dateRange.startDate && dateRange.endDate) {
      params.set('date_from', dateRange.startDate);
      params.set('date_to', dateRange.endDate);
    }
    for (const [k, v] of Object.entries(extra)) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  };

  const openApplications = (hasCriminalCase?: boolean) => {
    navigate(
      `/applications${buildFilterQs({ has_criminal_case: hasCriminalCase ? 'true' : undefined })}`,
    );
  };

  const openCriminalCases = (opts?: { linkState?: 'linked' | 'unlinked'; isSolved?: 'true' }) => {
    navigate(
      `/criminal-cases${buildFilterQs({
        link_state: opts?.linkState,
        is_solved: opts?.isSolved,
      })}`,
    );
  };

  return (
    <aside className="w-full lg:w-[325px] xl:w-[360px] 2xl:w-[390px] shrink-0 flex flex-col gap-3 lg:h-[640px] animate-in fade-in slide-in-from-right-4 duration-200">
      <div className="rounded-xl border border-border/80 bg-card/85 backdrop-blur-sm shadow-2xs shrink-0 px-3.5 py-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BarChart3 className="h-4 w-4 text-primary shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
              Asosiy Statistika
            </span>
          </div>
          <button
            type="button"
            onClick={onClosePanel}
            title="Panelni yopish"
            className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[11px] font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
          >
            <span>Yopish</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-border/50">
          {stats.isDistrictScoped && stats.districtName ? (
            <div className="flex items-center justify-between gap-2 w-full">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 border border-primary/25 px-2 py-0.5 text-[11px] font-semibold text-primary truncate">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{stats.districtName}</span>
              </span>
              <button
                type="button"
                onClick={onClearDistrict}
                title="Barcha tumanlar statistikasiga qaytish"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
              >
                <X className="h-3 w-3" />
                <span>Viloyat</span>
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <MapPin className="h-3 w-3 text-muted-foreground/70 shrink-0" />
              <span>Barcha tumanlar (xaritadan tuman tanlang)</span>
            </span>
          )}
        </div>
      </div>

      {isLoading ? (
        <DashboardStatsCardsSkeleton />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 flex-1 lg:overflow-y-auto lg:pr-0.5">
          {/* Card 1: Arizalar soni */}
          <Card
            onClick={() => openApplications()}
            title="Arizalar ro‘yxatini ochish"
            className="border-border/80 bg-card/75 backdrop-blur-sm shadow-sm hover:border-primary/40 transition cursor-pointer flex flex-col justify-center"
          >
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Jami Arizalar
                </p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-2xl font-black tracking-tight text-foreground font-mono">
                    {isFetching && stats.totalApplications === 0
                      ? '...'
                      : formatNumber(stats.totalApplications)}
                  </h3>
                  {stats.isDistrictScoped ? (
                    <Badge
                      variant="outline"
                      className="text-[10px] py-0 px-1.5 font-mono border-primary/30 text-primary bg-primary/10"
                    >
                      {stats.appSharePercent ?? 0}% viloyatdan
                    </Badge>
                  ) : (
                    stats.totalPercentChange !== 0 && (
                      <Badge
                        variant="outline"
                        className={`text-[10px] py-0 px-1.5 font-mono ${
                          stats.totalPercentChange > 0
                            ? 'border-emerald-500/30 text-emerald-500 bg-emerald-500/10'
                            : 'border-rose-500/30 text-rose-500 bg-rose-500/10'
                        }`}
                      >
                        {stats.totalPercentChange > 0 ? (
                          <ArrowUpRight className="h-3 w-3 inline mr-0.5" />
                        ) : (
                          <ArrowDownRight className="h-3 w-3 inline mr-0.5" />
                        )}
                        {Math.abs(stats.totalPercentChange)}%
                      </Badge>
                    )
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {stats.isDistrictScoped
                    ? 'Viloyatdagi murojaat ulushi'
                    : 'O‘tgan davrga nisbatan'}
                </p>
                {(stats.primaryCount > 0 || stats.repeatCount > 0) && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold">
                      Birlamchi: {formatNumber(stats.primaryCount)}
                    </span>
                    {stats.repeatCount > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 font-semibold">
                        Takroriy: {formatNumber(stats.repeatCount)}
                      </span>
                    )}
                    {stats.duplicateCount > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-600 dark:text-purple-400 font-semibold">
                        Dublikat: {formatNumber(stats.duplicateCount)}
                      </span>
                    )}
                    {stats.supplementalCount > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-600 dark:text-blue-400 font-semibold">
                        Qo‘shimcha: {formatNumber(stats.supplementalCount)}
                      </span>
                    )}
                  </div>
                )}
              </div>
              <div className="h-11 w-11 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <FileText className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Arizalarga asoslangan holda qo'zg'atilgan jinoyat ishlari */}
          <Card
            onClick={() => openCriminalCases({ linkState: 'linked' })}
            title="Arizalarga bog‘langan jinoyat ishlarini ko‘rish"
            className="border-border/80 bg-card/75 backdrop-blur-sm shadow-sm hover:border-indigo-500/40 transition cursor-pointer flex flex-col justify-center"
          >
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Arizalarga Asoslangan J/I
                </p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-2xl font-black tracking-tight text-indigo-600 dark:text-indigo-400 font-mono">
                    {formatNumber(stats.ccLinkedCount)}
                  </h3>
                  <Badge className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30 text-[10px] font-mono">
                    {stats.ccLinkedPercent}% J/I dan
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Murojaatlar asosida qo‘zg‘atilgan
                </p>
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openApplications(true);
                    }}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-semibold hover:underline cursor-pointer"
                  >
                    Murojaatdan J/I: {formatNumber(stats.appCriminalCaseCount)} (
                    {stats.appCriminalCaseRate}%)
                  </button>
                </div>
              </div>
              <div className="h-11 w-11 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500 shrink-0">
                <Scale className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Arizalarga bog'liq bo'lmagan qo'zg'atilgan jinoyat ishlari */}
          <Card
            onClick={() => openCriminalCases({ linkState: 'unlinked' })}
            title="Arizalarga bog‘lanmagan jinoyat ishlarini ko‘rish"
            className="border-border/80 bg-card/75 backdrop-blur-sm shadow-sm hover:border-amber-500/40 transition cursor-pointer flex flex-col justify-center"
          >
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Bog‘liq Bo‘lmagan J/I
                </p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-2xl font-black tracking-tight text-amber-600 dark:text-amber-400 font-mono">
                    {formatNumber(stats.ccUnlinkedCount)}
                  </h3>
                  <Badge className="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[10px] font-mono">
                    {stats.ccUnlinkedPercent}% J/I dan
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Arizalarga bog‘lanmagan qo‘zg‘atilganlar
                </p>
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openCriminalCases();
                    }}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-foreground/80 font-semibold hover:underline cursor-pointer"
                  >
                    Jami J/I: {formatNumber(stats.ccTotalCount)}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openCriminalCases({ isSolved: 'true' });
                    }}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                  >
                    Fosh etilgan: {formatNumber(stats.ccSolvedCount)} ({stats.ccSolvedRate}%)
                  </button>
                </div>
              </div>
              <div className="h-11 w-11 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0">
                <ShieldAlert className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          {/* Card 4: Yetkazilgan zarar */}
          <Card className="border-border/80 bg-card/75 backdrop-blur-sm shadow-sm hover:border-rose-500/40 transition flex flex-col justify-center">
            <CardContent className="p-4 flex items-center justify-between gap-2">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Yetkazilgan Zarar
                </p>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-lg sm:text-xl font-black tracking-tight text-rose-500 font-mono break-words">
                    {formatCurrency(stats.totalLoss)}
                  </h3>
                  {!stats.isDistrictScoped && stats.lossPercentChange !== 0 && (
                    <Badge
                      variant="outline"
                      className={`text-[10px] py-0 px-1.5 font-mono ${
                        stats.lossPercentChange > 0
                          ? 'border-rose-500/30 text-rose-500 bg-rose-500/10'
                          : 'border-emerald-500/30 text-emerald-500 bg-emerald-500/10'
                      }`}
                    >
                      {stats.lossPercentChange > 0 ? (
                        <ArrowUpRight className="h-3 w-3 inline mr-0.5" />
                      ) : (
                        <ArrowDownRight className="h-3 w-3 inline mr-0.5" />
                      )}
                      {Math.abs(stats.lossPercentChange)}%
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  O‘rtacha: {formatCurrency(stats.avgLoss)}
                </p>
                {stats.ccTotalLoss > 0 && (
                  <div className="pt-0.5">
                    <span className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold font-mono">
                      J/I zarari: {formatCurrency(stats.ccTotalLoss)}
                    </span>
                  </div>
                )}
              </div>
              <div className="h-11 w-11 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500 shrink-0">
                <Wallet className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </aside>
  );
}
