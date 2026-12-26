import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { suspectFieldConfigsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { REFERENCE_STALE_TIME_MS } from '@/lib/reference-queries';

const EMPTY_LABELS: ReadonlyMap<string, string> = new Map();

/** Admin qo'shgan iz turlarining nomlari: kalit -> nom */
export function useTraceLabels(): ReadonlyMap<string, string> {
  const { data } = useQuery({
    queryKey: queryKeys.references.suspectFieldsActive,
    queryFn: suspectFieldConfigsApi.getAllActive,
    staleTime: REFERENCE_STALE_TIME_MS,
  });
  return useMemo(() => (data ? new Map(data.map((f) => [f.key, f.label])) : EMPTY_LABELS), [data]);
}
