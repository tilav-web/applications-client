import { queryOptions } from '@tanstack/react-query';

import {
  applicationStatusesApi,
  banksApi,
  crimeMethodsApi,
  crimesApi,
  detectedCrimeStatusesApi,
  districtsApi,
  paymentProvidersApi,
  regionsApi,
} from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export const REFERENCE_STALE_TIME_MS = 10 * 60_000; // 10 daqiqa (AGENTS.md §2D.1)

export function regionsSelectQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.references.regionsSelect,
    queryFn: () => regionsApi.getAll({ limit: 100 }),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}

export function districtsSelectQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.references.districtsSelect,
    queryFn: () => districtsApi.getAll({ limit: 500 }),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}

export function crimesSelectQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.references.crimesSelect,
    queryFn: () => crimesApi.getAll({ limit: 200 }),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}

export function criminalCodeCrimesSelectQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.references.crimesCriminalCodeSelect,
    queryFn: () => crimesApi.getAll({ limit: 200, scope: 'CRIMINAL_CODE' }),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}

export function crimeMethodsActiveQueryOptions(crimeId?: string | null) {
  const normalizedCrimeId = crimeId?.trim() || null;
  return queryOptions({
    queryKey: [...queryKeys.references.crimeMethodsActive, normalizedCrimeId] as const,
    queryFn: () => crimeMethodsApi.getAllActive(normalizedCrimeId || undefined),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}

export function banksSelectQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.references.banksSelect,
    queryFn: () => banksApi.getAll({ limit: 500 }),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}

export function paymentProvidersSelectQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.references.providersSelect,
    queryFn: () => paymentProvidersApi.getAll({ limit: 200 }),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}

export function applicationStatusesSelectQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.references.statusesSelect,
    queryFn: () => applicationStatusesApi.getAll({ limit: 100 }),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}

export function detectedCrimeStatusesActiveQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.references.detectedCrimeStatusesActive,
    queryFn: () => detectedCrimeStatusesApi.getAll(),
    staleTime: REFERENCE_STALE_TIME_MS,
  });
}
