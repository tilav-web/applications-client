import type { QueryClient } from '@tanstack/react-query';

import { invalidateApplicationAggregateQueries } from './application-cache';
import { invalidateDetectedCrimeQueries } from './detected-crime-cache';
import { queryKeys } from './query-keys';

/**
 * Qo'zg'atilgan jinoyat ishi yaratilganda/o'zgartirilganda/o'chirilganda/arizaga bog'langanda
 * yoki uzilganda yangilanishi kerak bo'lgan so'rovlar: ro'yxat, yon statistika, tuman hisoboti,
 * xarita va mahalla kesimi. Aniqlangan jinoyat ishning o'zidan o'qiladi, shuning uchun uning
 * ro'yxati, statistikasi va kartochkasi ham yangilanadi.
 */
export const CRIMINAL_CASE_AGGREGATE_QUERY_KEYS = [
  queryKeys.criminalCases.all,
  ['criminal-cases-side-statistics'],
  ['criminal-cases-district-report'],
  queryKeys.criminalCases.mapStats,
  ['criminal-cases-by-neighborhood'],
  ['citizen-victim-cases'],
  ['criminal-case'],
  // Aniqlangan jinoyat kartochkasi (queryKeys.detectedCrimes.detail) — barcha id'lar
  ['detected-crime'],
] as const;

/** Bog'langan arizalar (status, qaror raqami, bog'liq ish) tomonidagi so'rovlar */
export const LINKED_APPLICATION_QUERY_KEYS = [
  queryKeys.applications.all,
  ['application-detail'],
  queryKeys.applications.dashboardStatistics,
] as const;

export function invalidateCriminalCaseQueries(
  queryClient: QueryClient,
  options: { includeApplications?: boolean } = {},
) {
  const tasks: Array<Promise<void>> = CRIMINAL_CASE_AGGREGATE_QUERY_KEYS.map((queryKey) =>
    queryClient.invalidateQueries({ queryKey: [...queryKey] }),
  );
  tasks.push(...invalidateDetectedCrimeQueries(queryClient));
  if (options.includeApplications) {
    for (const queryKey of LINKED_APPLICATION_QUERY_KEYS) {
      tasks.push(queryClient.invalidateQueries({ queryKey: [...queryKey] }));
    }
    tasks.push(...invalidateApplicationAggregateQueries(queryClient));
  }
  return tasks;
}
