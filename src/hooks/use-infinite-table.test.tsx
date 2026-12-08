import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import {
  INFINITE_PAGE_SIZE,
  INFINITE_SCROLL_LIMIT,
  type PaginatedResponse,
  useInfiniteTableData,
} from './use-infinite-table';

interface RowItem {
  id: string;
  name: string;
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useInfiniteTableData', () => {
  it('fetches paginated pages, resets cleanly when queryKey changes, and surfaces query errors', async () => {
    const queryFn = vi.fn(
      ({ page, limit }: { page: number; limit: number }): Promise<PaginatedResponse<RowItem>> =>
        Promise.resolve({
          data: [{ id: `row-${page}`, name: `Row ${page}` }],
          meta: {
            total: 50,
            page,
            limit,
            totalPages: 2,
            hasNextPage: page < 2,
            hasPreviousPage: page > 1,
          },
        }),
    );

    const wrapper = createWrapper();
    const { result, rerender } = renderHook(
      ({ search, page }: { search: string; page: number }) =>
        useInfiniteTableData<RowItem>({
          queryKey: ['applications', search],
          queryFn,
          page,
          limit: 25,
        }),
      { initialProps: { search: '', page: 1 }, wrapper },
    );

    await waitFor(() => {
      expect(result.current.items).toEqual([{ id: 'row-1', name: 'Row 1' }]);
    });
    expect(result.current.meta.total).toBe(50);

    // Search changes and resets to page 1
    rerender({ search: 'Qarshi', page: 1 });
    await waitFor(() => {
      expect(queryFn).toHaveBeenCalledTimes(2);
    });

    // Error state surfaced cleanly
    const failingFn = vi.fn().mockRejectedValue(new Error('Server 500'));
    const { result: errResult } = renderHook(
      () =>
        useInfiniteTableData<RowItem>({
          queryKey: ['applications', 'err'],
          queryFn: failingFn,
          page: 1,
          limit: 25,
        }),
      { wrapper: createWrapper() },
    );
    await waitFor(() => {
      expect(errResult.current.isError).toBe(true);
    });
  });

  it('loads multiple pages in infinite scroll mode and deduplicates overlapping row IDs', async () => {
    const queryFn = vi.fn(({ page }: { page: number; limit: number }) => {
      if (page === 1) {
        return Promise.resolve({
          data: [
            { id: 'r-1', name: 'First' },
            { id: 'r-2', name: 'Second' },
          ],
          meta: {
            total: 3,
            page: 1,
            limit: INFINITE_PAGE_SIZE,
            totalPages: 2,
            hasNextPage: true,
            hasPreviousPage: false,
          },
        });
      }
      return Promise.resolve({
        data: [
          // Overlapping r-2 from live insert shift must be deduplicated!
          { id: 'r-2', name: 'Second duplicate' },
          { id: 'r-3', name: 'Third' },
        ],
        meta: {
          total: 3,
          page: 2,
          limit: INFINITE_PAGE_SIZE,
          totalPages: 2,
          hasNextPage: false,
          hasPreviousPage: true,
        },
      });
    });

    const { result } = renderHook(
      () =>
        useInfiniteTableData<RowItem>({
          queryKey: ['cards', 'all'],
          queryFn,
          page: 1,
          limit: INFINITE_SCROLL_LIMIT,
        }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => {
      expect(result.current.items).toHaveLength(2);
    });
    expect(result.current.meta.hasNextPage).toBe(true);

    act(() => {
      result.current.fetchNextPage();
    });

    await waitFor(() => {
      expect(result.current.items).toHaveLength(3);
    });
    expect(result.current.items.map((i) => i.id)).toEqual(['r-1', 'r-2', 'r-3']);
    expect(result.current.meta.hasNextPage).toBe(false);
  });
});
