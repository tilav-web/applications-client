import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  Gavel,
  Globe,
  Layers,
  Link2,
  Link2Off,
  MapPin,
  Scale,
  ShieldCheck,
} from 'lucide-react';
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
import type { CriminalCasePlatform, CriminalCaseProceduralStage } from '@/types/models';

import { formatCompactUzs, PLATFORM_LABELS, PROCEDURAL_STAGE_META } from './criminal-case-badges';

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
  activeCrimeId?: string;
  onSelectCrime?: (crimeId: string) => void;
  activeLinkState?: 'all' | 'linked' | 'unlinked';
  onSelectLinkState?: (state: 'all' | 'linked' | 'unlinked') => void;
  activeSolvedFilter?: '' | 'true' | 'false';
  onSelectSolved?: (solved: '' | 'true' | 'false') => void;
  activeStageFilter?: string;
  onSelectStage?: (stage: string) => void;
  activeCrimeMethodId?: string;
  onSelectCrimeMethod?: (methodId: string) => void;
  activePlatform?: string;
  onSelectPlatform?: (platform: string) => void;
  activeDqWarning?: '' | 'true' | 'false';
  onSelectDqWarning?: (val: '' | 'true' | 'false') => void;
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
  activeCrimeId = '',
  onSelectCrime,
  activeLinkState = 'all',
  onSelectLinkState,
  activeSolvedFilter = '',
  onSelectSolved,
  activeStageFilter = '',
  onSelectStage,
  activeCrimeMethodId = '',
  onSelectCrimeMethod,
  activePlatform = '',
  onSelectPlatform,
  activeDqWarning = '',
  onSelectDqWarning,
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
  const solvedCases = data?.solvedCases ?? 0;
  const totalDamageUzs = data?.totalDamageUzs ?? 0;
  const casesWithDamageCount = data?.casesWithDamageCount ?? 0;
  const dqWarningsCount = data?.dataQualityWarningsCount ?? 0;
  const linkedPercent = totalCases > 0 ? Math.round((linkedCases / totalCases) * 100) : 0;
  const solvedPercent = totalCases > 0 ? Math.round((solvedCases / totalCases) * 1000) / 10 : 0;
  const topArticles = (data?.byArticle || []).slice(0, 12);
  const topDistricts = (data?.byDistrict || []).slice(0, 8);
  const topMethods = (data?.byCrimeMethod || []).slice(0, 8);
  const topPlatforms = (data?.byPlatform || []).slice(0, 6);
  const stages = data?.byProceduralStage || [];

  return (
    <PageStatsSheet
      isOpen={isOpen}
      onOpen={onOpen}
      onClose={onClose}
      title="Qo‘zg‘atilgan Jinoyatlar Statistikasi"
      subtitle="Jinoyat ishlari ko‘rsatkichlari, zarar va kiber-sxemalar"
      badgeText={
        hasActiveTableFilters && typeof filteredTotal === 'number'
          ? `Filtr: ${filteredTotal.toLocaleString()}`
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
                label="Fosh Etilgan"
                value={solvedCases}
                accent="emerald"
                icon={<ShieldCheck className="h-3.5 w-3.5" />}
                pill={
                  <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                    {solvedPercent}%
                  </span>
                }
                active={activeSolvedFilter === 'true'}
                onClick={() => onSelectSolved?.(activeSolvedFilter === 'true' ? '' : 'true')}
                subtext="Sud / tugatilgan / qidiruv"
              />

              <StatsMetricTile
                label="Ariza Biriktirilgan"
                value={linkedCases}
                accent="blue"
                icon={<Link2 className="h-3.5 w-3.5" />}
                pill={
                  <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-blue-500/12 text-blue-600 dark:text-blue-400">
                    {linkedPercent}%
                  </span>
                }
                active={activeLinkState === 'linked'}
                onClick={() => onSelectLinkState?.(activeLinkState === 'linked' ? 'all' : 'linked')}
                subtext="Arizalar bilan bog‘langan"
              />

              <StatsMetricTile
                label="Sifat Ogohlantirishi"
                value={dqWarningsCount}
                accent="amber"
                icon={<AlertTriangle className="h-3.5 w-3.5" />}
                active={activeDqWarning === 'true'}
                onClick={() => onSelectDqWarning?.(activeDqWarning === 'true' ? '' : 'true')}
                subtext="Takroriy karta / tekshiruv"
              />
            </div>

            {totalDamageUzs > 0 && (
              <StatsHeroBanner
                label="Fabuladan Aniqlangan Jami Zarar (UZS)"
                value={formatCompactUzs(totalDamageUzs)}
                subtext={`${casesWithDamageCount.toLocaleString()} ta jinoyat ishida summa aniqlangan`}
                accent="rose"
                icon={<Banknote className="h-4 w-4" />}
              />
            )}

            <StatsHeroBanner
              label="Arizalardan Jinoyat Ishi Qo‘zg‘atilgani"
              value={`${data?.applicationsLinkedToCriminalCase ?? 0} / ${data?.totalApplicationsInPeriod ?? 0}`}
              subtext={`Arizalarning ${data?.applicationsLinkedPercent ?? 0}% qismi jinoyat ishiga biriktirilgan`}
              accent="emerald"
              icon={<Link2Off className="h-4 w-4" />}
            />
          </StatsSection>

          {/* JK moddalari va qismlari bo'yicha (2-bosqich) */}
          {topArticles.length > 0 && (
            <StatsSection
              title="JK moddalari bo‘yicha taqsimot"
              icon={<Gavel className="h-3.5 w-3.5 text-primary" />}
              hint="Bosib filtrlang"
            >
              <div className="space-y-1.5">
                {topArticles.map((art) => {
                  const isActive = Boolean(activeCrimeId && art.crime_id === activeCrimeId);
                  const pct = totalCases > 0 ? Math.round((art.count / totalCases) * 1000) / 10 : 0;
                  return (
                    <div key={art.crime_id || art.article} className="space-y-1">
                      <StatsFilterRow
                        label={art.article}
                        count={art.count}
                        percent={pct}
                        active={isActive}
                        onClick={() => {
                          if (!art.crime_id) return;
                          onSelectCrime?.(isActive ? '' : art.crime_id);
                        }}
                      />
                      {art.parts.length > 0 && (
                        <div className="flex flex-wrap gap-1 pl-2 pb-0.5">
                          {art.parts.map((pt) => (
                            <span
                              key={pt.part}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono bg-muted/70 text-muted-foreground border border-border/60"
                            >
                              <span>{pt.part}</span>
                              <span className="font-bold text-foreground">{pt.count}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </StatsSection>
          )}

          {/* Protsessual bosqichlar */}
          {stages.length > 0 && (
            <StatsSection
              title="Protsessual holat (Tergov natijasi)"
              icon={<Scale className="h-3.5 w-3.5 text-primary" />}
              hint="Bosib filtrlang"
            >
              <StatsDistributionBar
                total={totalCases}
                segments={stages.map((s) => {
                  const meta = PROCEDURAL_STAGE_META[s.stage as CriminalCaseProceduralStage];
                  return {
                    key: s.stage,
                    label: meta?.shortLabel || s.stage,
                    count: s.count,
                    colorClass:
                      s.stage === 'SENT_TO_COURT'
                        ? 'bg-emerald-500'
                        : s.stage === 'TERMINATED'
                          ? 'bg-blue-500'
                          : s.stage === 'WANTED'
                            ? 'bg-purple-500'
                            : s.stage === 'IN_INVESTIGATION'
                              ? 'bg-sky-500'
                              : 'bg-amber-500',
                    dotColorClass:
                      s.stage === 'SENT_TO_COURT'
                        ? 'bg-emerald-500'
                        : s.stage === 'TERMINATED'
                          ? 'bg-blue-500'
                          : s.stage === 'WANTED'
                            ? 'bg-purple-500'
                            : s.stage === 'IN_INVESTIGATION'
                              ? 'bg-sky-500'
                              : 'bg-amber-500',
                  };
                })}
              />
              <div className="space-y-0.5 pt-1">
                {stages.map((s) => {
                  const meta = PROCEDURAL_STAGE_META[s.stage as CriminalCaseProceduralStage];
                  const pct = totalCases > 0 ? Math.round((s.count / totalCases) * 1000) / 10 : 0;
                  const isActive = activeStageFilter === s.stage;
                  return (
                    <StatsFilterRow
                      key={s.stage}
                      label={meta?.label || s.stage}
                      count={s.count}
                      percent={pct}
                      colorHex={meta?.colorHex || '#64748b'}
                      active={isActive}
                      onClick={() => onSelectStage?.(isActive ? '' : s.stage)}
                    />
                  );
                })}
              </div>
            </StatsSection>
          )}

          {/* Top kiber-jinoyat usullari */}
          {topMethods.length > 0 && (
            <StatsSection
              title="Top kiber-jinoyat usullari"
              icon={<Layers className="h-3.5 w-3.5 text-primary" />}
              hint="Bosib filtrlang"
            >
              <div className="space-y-0.5">
                {topMethods.map((m) => {
                  const isActive = Boolean(
                    activeCrimeMethodId && m.crime_method_id === activeCrimeMethodId,
                  );
                  const pct = totalCases > 0 ? Math.round((m.count / totalCases) * 1000) / 10 : 0;
                  return (
                    <StatsFilterRow
                      key={m.crime_method_id || m.name}
                      label={m.name}
                      count={m.count}
                      percent={pct}
                      active={isActive}
                      onClick={() => {
                        if (!m.crime_method_id) return;
                        onSelectCrimeMethod?.(isActive ? '' : m.crime_method_id);
                      }}
                    />
                  );
                })}
              </div>
            </StatsSection>
          )}

          {/* Platformalar */}
          {topPlatforms.length > 0 && (
            <StatsSection
              title="Platformalar kesimi"
              icon={<Globe className="h-3.5 w-3.5 text-primary" />}
              hint="Bosib filtrlang"
            >
              <div className="space-y-0.5">
                {topPlatforms.map((p) => {
                  const isActive = activePlatform === p.platform;
                  const pct = totalCases > 0 ? Math.round((p.count / totalCases) * 1000) / 10 : 0;
                  return (
                    <StatsFilterRow
                      key={p.platform}
                      label={PLATFORM_LABELS[p.platform as CriminalCasePlatform] || p.platform}
                      count={p.count}
                      percent={pct}
                      active={isActive}
                      onClick={() => onSelectPlatform?.(isActive ? '' : p.platform)}
                    />
                  );
                })}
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
