import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BarChart3, Gavel, Link2, Link2Off, MapPin, Scale, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import {
  PageStatsSheet,
  StatsDistributionBar,
  StatsFilterRow,
  StatsHeroBanner,
  StatsMetricTile,
  StatsSection,
  StatsSheetSkeleton,
} from '@/components/ui/page-stats-sheet';
import { criminalCasesApi } from '@/lib/api';
import { cn } from '@/lib/utils';

const STATS_PERIOD_KEY = 'uvd_criminal_cases_stats_period';

const PERIOD_OPTIONS = [
  { key: 'today', label: 'Bugun' },
  { key: 'week', label: 'Hafta' },
  { key: 'month', label: 'Oy' },
  { key: 'year', label: 'Yil' },
  { key: 'all', label: 'Barchasi' },
] as const;

interface CriminalCasesStatsPanelProps {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  dateFromFilter?: string;
  dateToFilter?: string;
  filteredTotal?: number;
  hasActiveTableFilters?: boolean;
  activeDistrictId?: string;
  onSelectDistrict?: (districtId: string) => void;
  activeLinkState?: 'all' | 'linked' | 'unlinked';
  onSelectLinkState?: (state: 'all' | 'linked' | 'unlinked') => void;
  activeSolvedFilter?: '' | 'true' | 'false';
  onSelectSolved?: (solved: '' | 'true' | 'false') => void;
}

export function CriminalCasesStatsPanel({
  isOpen,
  onOpen,
  onClose,
  dateFromFilter,
  dateToFilter,
  filteredTotal,
  hasActiveTableFilters = false,
  activeDistrictId,
  onSelectDistrict,
  activeLinkState = 'all',
  onSelectLinkState,
  activeSolvedFilter = '',
  onSelectSolved,
}: CriminalCasesStatsPanelProps) {
  const [period, setPeriod] = useState<string>(() => {
    if (typeof window === 'undefined') return 'all';
    try {
      const saved = window.localStorage.getItem(STATS_PERIOD_KEY);
      if (saved && PERIOD_OPTIONS.some((o) => o.key === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'all';
  });

  const handlePeriodChange = (next: string) => {
    setPeriod(next);
    try {
      window.localStorage.setItem(STATS_PERIOD_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const hasCustomDates = Boolean(dateFromFilter || dateToFilter);
  const effectivePeriod = hasCustomDates ? 'custom' : period;

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: [
      'criminal-cases-side-statistics',
      {
        period: effectivePeriod,
        startDate: hasCustomDates ? dateFromFilter || undefined : undefined,
        endDate: hasCustomDates ? dateToFilter || undefined : undefined,
      },
    ],
    queryFn: () =>
      criminalCasesApi.getStats({
        period: effectivePeriod,
        startDate: hasCustomDates ? dateFromFilter || undefined : undefined,
        endDate: hasCustomDates ? dateToFilter || undefined : undefined,
      }),
    enabled: isOpen,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const totalCases = data?.totalCases ?? 0;
  const linkedCases = data?.linkedCases ?? 0;
  const unlinkedCases = data?.unlinkedCases ?? 0;
  const solvedCases = data?.solvedCases ?? 0;
  const linkedPercent = totalCases > 0 ? Math.round((linkedCases / totalCases) * 100) : 0;
  const solvedPercent = totalCases > 0 ? Math.round((solvedCases / totalCases) * 100) : 0;
  const topDistricts = (data?.byDistrict || []).slice(0, 6);

  return (
    <PageStatsSheet
      isOpen={isOpen}
      onOpen={onOpen}
      onClose={onClose}
      title="Qo‘zg‘atilgan Jinoyatlar Statistikasi"
      subtitle="1-Shakl ko‘rsatkichlari va kesimlar"
      badgeText={
        hasActiveTableFilters && typeof filteredTotal === 'number'
          ? `Filtr: ${filteredTotal}`
          : undefined
      }
      icon={<BarChart3 className="h-4 w-4" />}
      isFetching={isFetching && Boolean(data)}
      onRefresh={() => void refetch()}
      headerExtra={
        hasCustomDates ? (
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-primary">Filtr sanasi bo‘yicha</span>
            <span className="font-mono text-muted-foreground">
              {dateFromFilter || '…'} — {dateToFilter || '…'}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-5 gap-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => handlePeriodChange(opt.key)}
                className={cn(
                  'py-1.5 text-[11px] font-semibold transition-colors cursor-pointer text-center',
                  period === opt.key
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/70',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )
      }
    >
      {isLoading && !data ? (
        <StatsSheetSkeleton />
      ) : (
        <>
          <StatsSection>
            <div className="grid grid-cols-2 gap-2.5">
              <StatsMetricTile
                label="Jami ЖИ"
                value={totalCases}
                accent="primary"
                icon={<Gavel className="h-3.5 w-3.5" />}
                subtext="Tanlangan davrda"
              />

              <StatsMetricTile
                label="Ariza Biriktirilgan"
                value={linkedCases}
                accent="emerald"
                icon={<Link2 className="h-3.5 w-3.5" />}
                pill={
                  <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    {linkedPercent}%
                  </span>
                }
                subtext="Arizalar bilan bog‘langan"
              />

              <StatsMetricTile
                label="Biriktirilmagan"
                value={unlinkedCases}
                accent="amber"
                icon={<Link2Off className="h-3.5 w-3.5" />}
                subtext="Ariza kutilmoqda"
              />

              <StatsMetricTile
                label="Fosh Etilgan"
                value={solvedCases}
                accent="slate"
                icon={<ShieldCheck className="h-3.5 w-3.5" />}
                pill={
                  <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-blue-500/12 text-blue-600 dark:text-blue-400">
                    {solvedPercent}%
                  </span>
                }
                subtext="Jinoyat fosh etilgan"
              />
            </div>

            <StatsHeroBanner
              label="Arizalardan Jinoyat Ishi Qo‘zg‘atilgani"
              value={`${data?.applicationsLinkedToCriminalCase ?? 0} / ${data?.totalApplicationsInPeriod ?? 0}`}
              subtext={`Arizalarning ${data?.applicationsLinkedPercent ?? 0}% qismi jinoyat ishiga biriktirilgan`}
              accent="emerald"
              icon={<Link2 className="h-4 w-4" />}
            />
          </StatsSection>

          {/* Bog'lanish ulushi */}
          {totalCases > 0 && (
            <StatsSection
              title="Ariza biriktirilish holati"
              icon={<Scale className="h-3.5 w-3.5 text-primary" />}
              hint="Bosib filtrlang"
            >
              <StatsDistributionBar
                total={totalCases}
                segments={[
                  {
                    key: 'linked',
                    label: 'Biriktirilgan',
                    count: linkedCases,
                    colorClass: 'bg-emerald-500',
                    dotColorClass: 'bg-emerald-500',
                  },
                  {
                    key: 'unlinked',
                    label: 'Biriktirilmagan',
                    count: unlinkedCases,
                    colorClass: 'bg-amber-500',
                    dotColorClass: 'bg-amber-500',
                  },
                ]}
              />
              <div className="space-y-0.5 pt-1">
                <StatsFilterRow
                  label="Ariza biriktirilgan"
                  count={linkedCases}
                  percent={linkedPercent}
                  colorHex="#10b981"
                  active={activeLinkState === 'linked'}
                  onClick={() =>
                    onSelectLinkState?.(activeLinkState === 'linked' ? 'all' : 'linked')
                  }
                />
                <StatsFilterRow
                  label="Biriktirilmagan"
                  count={unlinkedCases}
                  percent={100 - linkedPercent}
                  colorHex="#f59e0b"
                  active={activeLinkState === 'unlinked'}
                  onClick={() =>
                    onSelectLinkState?.(activeLinkState === 'unlinked' ? 'all' : 'unlinked')
                  }
                />
                <StatsFilterRow
                  label="Fosh etilgan (Ҳа)"
                  count={solvedCases}
                  percent={solvedPercent}
                  colorHex="#3b82f6"
                  active={activeSolvedFilter === 'true'}
                  onClick={() => onSelectSolved?.(activeSolvedFilter === 'true' ? '' : 'true')}
                />
                <StatsFilterRow
                  label="Fosh etilmagan (Йўқ)"
                  count={Math.max(0, totalCases - solvedCases)}
                  percent={100 - solvedPercent}
                  colorHex="#64748b"
                  active={activeSolvedFilter === 'false'}
                  onClick={() => onSelectSolved?.(activeSolvedFilter === 'false' ? '' : 'false')}
                />
              </div>
            </StatsSection>
          )}

          {/* Top tumanlar */}
          {topDistricts.length > 0 && (
            <StatsSection
              title="Top hududlar"
              icon={<MapPin className="h-3.5 w-3.5 text-primary" />}
              hint="Bosib filtrlang"
            >
              <div className="space-y-0.5">
                {topDistricts.map((d) => {
                  const isActive = Boolean(activeDistrictId && d.district_id === activeDistrictId);
                  const pct = totalCases > 0 ? Math.round((d.total / totalCases) * 100) : 0;
                  return (
                    <StatsFilterRow
                      key={d.district_id || d.district_name}
                      label={d.district_name}
                      count={d.total}
                      percent={pct}
                      active={isActive}
                      onClick={() => {
                        if (!d.district_id) return;
                        onSelectDistrict?.(isActive ? '' : d.district_id);
                      }}
                    />
                  );
                })}
              </div>
            </StatsSection>
          )}
        </>
      )}
    </PageStatsSheet>
  );
}
