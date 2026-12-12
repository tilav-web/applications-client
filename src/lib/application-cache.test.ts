import { describe, expect, it, vi } from 'vitest';

import { invalidateApplicationAggregateQueries } from './application-cache';

describe('invalidateApplicationAggregateQueries', () => {
  it('invalidates district report, side statistics and by-neighborhood queries', () => {
    const invalidateQueries = vi.fn().mockResolvedValue(undefined);
    const promises = invalidateApplicationAggregateQueries({
      invalidateQueries,
    } as never);
    expect(promises).toHaveLength(3);
    expect(invalidateQueries.mock.calls.map((c) => c[0].queryKey[0])).toEqual([
      'applications-district-report',
      'applications-side-statistics',
      'applications-by-neighborhood',
    ]);
  });
});
