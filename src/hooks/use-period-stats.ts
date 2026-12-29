import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { CompareStatsSet } from '@/components/comparison/comparison-utils';
import { applicationsApi, criminalCasesApi, detectedCrimesApi } from '@/lib/api';
import type { ArticleStat } from '@/lib/api/criminal-cases';
import type { DateRange } from '@/lib/period-compare';
import { queryKeys } from '@/lib/query-keys';

const EMPTY_NEIGHBORHOODS: NonNullable<
  Awaited<ReturnType<typeof applicationsApi.getMapStats>>['byNeighborhood']
> = [];
const EMPTY_OCCUPATIONS: NonNullable<
  Awaited<ReturnType<typeof applicationsApi.getMapStats>>['byOccupation']
> = [];
const EMPTY_VICTIMS: NonNullable<
  Awaited<ReturnType<typeof applicationsApi.getMapStats>>['byVictim']
> = [];
const EMPTY_ARTICLES: ArticleStat[] = [];

/** Qo'zg'atilgan jinoyatlar hisoboti (usul, fosh etish, sud) — faqat shu ko'rsatkich tanlanganda */
export function useCriminalCaseReport(range: DateRange | null, enabled: boolean) {
  const params = useMemo(
    () => (range ? { period: 'custom', startDate: range.startDate, endDate: range.endDate } : null),
    [range],
  );
  return useQuery({
    queryKey: queryKeys.criminalCases.districtReport(params ?? {}),
    queryFn: () => criminalCasesApi.getDistrictReport(params ?? undefined),
    enabled: enabled && Boolean(params),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/**
 * Bitta davr uchun: arizalar / qo'zg'atilgan / aniqlangan jinoyatlarning tuman kesimi
 * + arizalar bo'yicha tuman hisoboti. Solishtirish va Taqdimot sahifalari shu hook'ni ishlatadi.
 * `refetchInterval` — devordagi ekran uchun (yashirin tabda to'xtaydi).
 */
export function usePeriodStats(range: DateRange | null, options?: { refetchInterval?: number }) {
  const params = useMemo(
    () => (range ? { period: 'custom', startDate: range.startDate, endDate: range.endDate } : null),
    [range],
  );
  const enabled = Boolean(params);
  const opts = {
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    refetchInterval: options?.refetchInterval,
    refetchIntervalInBackground: false,
  } as const;
  const app = useQuery({
    queryKey: [...queryKeys.applications.mapStats, params],
    queryFn: () => applicationsApi.getMapStats(params ?? undefined),
    ...opts,
  });
  const cc = useQuery({
    queryKey: [...queryKeys.criminalCases.mapStats, params],
    queryFn: () => criminalCasesApi.getMapStats(params ?? undefined),
    ...opts,
  });
  const dc = useQuery({
    queryKey: [...queryKeys.detectedCrimes.mapStats, params],
    queryFn: () => detectedCrimesApi.getMapStats(params ?? undefined),
    ...opts,
  });
  const report = useQuery({
    queryKey: queryKeys.applications.districtReport(params ?? {}),
    queryFn: () => applicationsApi.getDistrictReport(params ?? undefined),
    ...opts,
  });
  const set: CompareStatsSet = useMemo(
    () => ({ applications: app.data, criminal_cases: cc.data, detected_crimes: dc.data }),
    [app.data, cc.data, dc.data],
  );
  return {
    set,
    report: report.data,
    /** Arizalarning mahalla kesimi (faqat arizasi bor mahallalar) */
    neighborhoods: app.data?.byNeighborhood ?? EMPTY_NEIGHBORHOODS,
    /** Kasb toifalari kesimi (tuman bo'yicha) */
    occupations: app.data?.byOccupation ?? EMPTY_OCCUPATIONS,
    /** Jabrlanuvchilarning jinsi va yoshi (tuman bo'yicha) */
    victims: app.data?.byVictim ?? EMPTY_VICTIMS,
    /** Targ'ibot holati (tuman bo'yicha); server qaytarmasa — undefined, blok ko'rsatilmaydi */
    awareness: app.data?.byAwareness,
    /** Qo'zg'atilgan ishlarning modda kesimi (tuman bo'yicha) */
    articles: cc.data?.byArticle ?? EMPTY_ARTICLES,
    /** Qo'zg'atilgan ishlarning holati va tergov natijasi; server qaytarmasa — undefined */
    outcomes: cc.data?.byOutcome,
    scoped: app.data?.scopedDistrictNames ?? null,
    isFetching: app.isFetching || cc.isFetching || dc.isFetching || report.isFetching,
    isLoading: app.isLoading || report.isLoading,
  };
}
