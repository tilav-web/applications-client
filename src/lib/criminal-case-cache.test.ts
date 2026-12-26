import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { invalidateCriminalCaseQueries } from './criminal-case-cache';

function collectKeys(includeApplications: boolean): string[] {
  const queryClient = new QueryClient();
  const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
  void invalidateCriminalCaseQueries(queryClient, { includeApplications });
  return spy.mock.calls.map((c) => String((c[0] as { queryKey: unknown[] }).queryKey[0]));
}

describe('invalidateCriminalCaseQueries', () => {
  it('invalidates the real criminal-case aggregate keys and never the dead ones', () => {
    const keys = collectKeys(false);
    expect(keys).toEqual(
      expect.arrayContaining([
        'criminal-cases',
        'criminal-cases-side-statistics',
        'criminal-cases-district-report',
        'criminal-cases-map-stats',
        'criminal-cases-by-neighborhood',
        'criminal-case',
        'detected-crimes',
        'detected-crimes-stats',
        'detected-crimes-map-stats',
        'detected-crimes-by-neighborhood',
        'detected-crime',
      ]),
    );
    expect(keys).not.toContain('criminal-cases-stats');
    expect(keys).not.toContain('dashboard-criminal-cases-stats');
    expect(keys).not.toContain('applications');
  });

  it('also refreshes linked application queries when requested', () => {
    const keys = collectKeys(true);
    expect(keys).toEqual(
      expect.arrayContaining([
        'applications',
        'application-detail',
        'applications-district-report',
        'applications-side-statistics',
        'applications-by-neighborhood',
      ]),
    );
  });
});
