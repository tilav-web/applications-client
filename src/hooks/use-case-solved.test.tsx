import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ bulkUpdateSolved: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<object>()),
  criminalCasesApi: { bulkUpdateSolved: api.bulkUpdateSolved },
}));

import { useCaseSolved } from './use-case-solved';

describe('useCaseSolved', () => {
  it('sends the case ids and refreshes both case and detected crime queries', async () => {
    api.bulkUpdateSolved.mockResolvedValue({ success: true, affected: 1 });
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const done = vi.fn();
    const { result } = renderHook(() => useCaseSolved(done), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    });

    act(() => result.current.mutate({ payload: { mode: 'ids', ids: ['cc-1'] }, solved: false }));
    await waitFor(() => expect(done).toHaveBeenCalled());

    expect(api.bulkUpdateSolved).toHaveBeenCalledWith({ mode: 'ids', ids: ['cc-1'] }, false);
    const keys = invalidate.mock.calls.map((c) => String(c[0]?.queryKey?.[0]));
    expect(keys).toEqual(
      expect.arrayContaining(['criminal-cases', 'criminal-case', 'detected-crimes']),
    );
  });
});
