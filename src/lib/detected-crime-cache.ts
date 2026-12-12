import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from './query-keys';

/**
 * Aniqlangan jinoyat yaratilganda/o'zgartirilganda/o'chirilganda/import qilinganda yangilanishi
 * kerak bo'lgan haqiqiy so'rovlar: ro'yxat, statistika kartalari, xarita statistikasi,
 * mahalla kesimi va fuqaro kartochkasidagi aniqlangan jinoyatlar.
 */
export const DETECTED_CRIME_AGGREGATE_QUERY_KEYS = [
  queryKeys.detectedCrimes.all,
  queryKeys.detectedCrimes.stats,
  queryKeys.detectedCrimes.mapStats,
  ['detected-crimes-by-neighborhood'],
  ['citizen-detected-crimes'],
] as const;

export function invalidateDetectedCrimeQueries(
  queryClient: QueryClient,
  options: { id?: string; refetchType?: 'all' | 'active' } = {},
) {
  const refetchType = options.refetchType;
  const tasks: Array<Promise<void>> = DETECTED_CRIME_AGGREGATE_QUERY_KEYS.map((queryKey) =>
    queryClient.invalidateQueries({
      queryKey: [...queryKey],
      ...(refetchType ? { refetchType } : {}),
    }),
  );
  if (options.id) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: [...queryKeys.detectedCrimes.detail(options.id)],
        ...(refetchType ? { refetchType } : {}),
      }),
    );
  }
  return tasks;
}
