import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { invalidateDetectedCrimeQueries } from './detected-crime-cache';

function collect(options?: Parameters<typeof invalidateDetectedCrimeQueries>[1]) {
  const queryClient = new QueryClient();
  const spy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
  void invalidateDetectedCrimeQueries(queryClient, options);
  return spy.mock.calls.map((c) => c[0] as { queryKey: unknown[]; refetchType?: string });
}

describe('invalidateDetectedCrimeQueries', () => {
  it('invalidates list, stats, map stats, by-neighborhood and citizen-detected-crimes keys', () => {
    const keys = collect().map((c) => String(c.queryKey[0]));
    expect(keys).toEqual(
      expect.arrayContaining([
        'detected-crimes',
        'detected-crimes-stats',
        'detected-crimes-map-stats',
        'detected-crimes-by-neighborhood',
        'citizen-detected-crimes',
      ]),
    );
    expect(keys).not.toContain('detected-crime');
  });

  it('adds the detail key for a record id and forwards refetchType', () => {
    const calls = collect({ id: 'dc-1', refetchType: 'all' });
    const detail = calls.find((c) => c.queryKey[0] === 'detected-crime');
    expect(detail?.queryKey).toEqual(['detected-crime', 'dc-1']);
    expect(calls.every((c) => c.refetchType === 'all')).toBe(true);
  });
});
