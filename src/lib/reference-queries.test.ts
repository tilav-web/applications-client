import { describe, expect, it } from 'vitest';

import { queryKeys } from '@/lib/query-keys';
import {
  applicationStatusesSelectQueryOptions,
  banksSelectQueryOptions,
  crimeMethodsActiveQueryOptions,
  crimesSelectQueryOptions,
  criminalCodeCrimesSelectQueryOptions,
  detectedCrimeStatusesActiveQueryOptions,
  districtsSelectQueryOptions,
  paymentProvidersSelectQueryOptions,
  REFERENCE_STALE_TIME_MS,
  regionsSelectQueryOptions,
} from '@/lib/reference-queries';

describe('reference-queries canonical contract (AGENTS.md §2D.1)', () => {
  it('enforces staleTime >= 5 minutes across all 9 reference query factories', () => {
    expect(REFERENCE_STALE_TIME_MS).toBeGreaterThanOrEqual(5 * 60_000);

    const factories = [
      regionsSelectQueryOptions(),
      districtsSelectQueryOptions(),
      crimesSelectQueryOptions(),
      criminalCodeCrimesSelectQueryOptions(),
      crimeMethodsActiveQueryOptions(),
      banksSelectQueryOptions(),
      paymentProvidersSelectQueryOptions(),
      applicationStatusesSelectQueryOptions(),
      detectedCrimeStatusesActiveQueryOptions(),
    ];

    for (const opts of factories) {
      expect(typeof opts.staleTime).toBe('number');
      expect(opts.staleTime as number).toBeGreaterThanOrEqual(5 * 60_000);
      expect(typeof opts.queryFn).toBe('function');
    }
  });

  it('uses canonical queryKeys.references.* without duplicate or mismatched keys', () => {
    expect(regionsSelectQueryOptions().queryKey).toEqual(queryKeys.references.regionsSelect);
    expect(districtsSelectQueryOptions().queryKey).toEqual(queryKeys.references.districtsSelect);
    expect(crimesSelectQueryOptions().queryKey).toEqual(queryKeys.references.crimesSelect);
    expect(criminalCodeCrimesSelectQueryOptions().queryKey).toEqual(
      queryKeys.references.crimesCriminalCodeSelect,
    );
    expect(banksSelectQueryOptions().queryKey).toEqual(queryKeys.references.banksSelect);
    expect(paymentProvidersSelectQueryOptions().queryKey).toEqual(
      queryKeys.references.providersSelect,
    );
    expect(applicationStatusesSelectQueryOptions().queryKey).toEqual(
      queryKeys.references.statusesSelect,
    );
    expect(detectedCrimeStatusesActiveQueryOptions().queryKey).toEqual(
      queryKeys.references.detectedCrimeStatusesActive,
    );

    // crimeMethodsActive normalizes blank/whitespace crimeId to null for cache deduplication
    expect(crimeMethodsActiveQueryOptions(undefined).queryKey).toEqual([
      ...queryKeys.references.crimeMethodsActive,
      null,
    ]);
    expect(crimeMethodsActiveQueryOptions('   ').queryKey).toEqual([
      ...queryKeys.references.crimeMethodsActive,
      null,
    ]);
    expect(crimeMethodsActiveQueryOptions(' crime-168 ').queryKey).toEqual([
      ...queryKeys.references.crimeMethodsActive,
      'crime-168',
    ]);
  });
});
