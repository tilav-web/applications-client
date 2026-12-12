import type { QueryClient } from '@tanstack/react-query';

/**
 * Ariza yaratilganda/o'zgartirilganda/o'chirilganda yangilanishi kerak bo'lgan
 * agregat (statistika/hisobot) so'rovlari: tuman hisoboti, yon statistika va mahalla kesimi.
 */
export const APPLICATION_AGGREGATE_QUERY_KEYS = [
  ['applications-district-report'],
  ['applications-side-statistics'],
  ['applications-by-neighborhood'],
] as const;

export function invalidateApplicationAggregateQueries(queryClient: QueryClient) {
  return APPLICATION_AGGREGATE_QUERY_KEYS.map((queryKey) =>
    queryClient.invalidateQueries({ queryKey: [...queryKey], refetchType: 'all' }),
  );
}
