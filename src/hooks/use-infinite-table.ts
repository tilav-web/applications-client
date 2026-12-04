import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';

export const INFINITE_SCROLL_LIMIT = -1;
export const INFINITE_PAGE_SIZE = 100;

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface UseInfiniteTableDataOptions<T extends { id: string }> {
  queryKey: readonly unknown[];
  queryFn: (params: { page: number; limit: number }) => Promise<PaginatedResponse<T>>;
  page: number;
  limit: number;
  enabled?: boolean;
  staleTime?: number;
}

const EMPTY_META: PaginationMeta = {
  total: 0,
  page: 1,
  limit: 25,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

/**
 * Yagona jadval ma'lumotlarini yuklash hook'i:
 * - `limit > 0` bo'lganda oddiy server-side pagination (`useQuery`) ishlaydi.
 * - `limit === INFINITE_SCROLL_LIMIT (-1)` bo'lganda 100 tadan xavfsiz cheksiz scroll
 *   (`useInfiniteQuery` + `IntersectionObserver`) ishlaydi.
 */
export function useInfiniteTableData<T extends { id: string }>({
  queryKey,
  queryFn,
  page,
  limit,
  enabled = true,
  staleTime,
}: UseInfiniteTableDataOptions<T>) {
  const isInfiniteMode = limit === INFINITE_SCROLL_LIMIT;
  const [sentinelNode, setSentinelNode] = useState<HTMLDivElement | null>(null);

  const sentinelRef = useCallback((node: HTMLDivElement | null) => {
    setSentinelNode(node);
  }, []);

  const paginatedQuery = useQuery({
    queryKey: [...queryKey, 'page', page, limit],
    queryFn: () => queryFn({ page, limit }),
    enabled: enabled && !isInfiniteMode,
    placeholderData: keepPreviousData,
    staleTime,
  });

  const infiniteQuery = useInfiniteQuery({
    queryKey: [...queryKey, 'infinite', INFINITE_PAGE_SIZE],
    queryFn: ({ pageParam }) => queryFn({ page: pageParam, limit: INFINITE_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta?.hasNextPage ? (lastPage.meta.page || 1) + 1 : undefined,
    enabled: enabled && isInfiniteMode,
    staleTime,
  });

  const infiniteItems = useMemo(() => {
    if (!isInfiniteMode || !infiniteQuery.data?.pages) return [];
    const seen = new Set<string>();
    const merged: T[] = [];
    for (const p of infiniteQuery.data.pages) {
      for (const item of p.data || []) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
    }
    return merged;
  }, [isInfiniteMode, infiniteQuery.data]);

  const {
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch: infiniteRefetch,
  } = infiniteQuery;
  const { refetch: paginatedRefetch } = paginatedQuery;

  useEffect(() => {
    if (!isInfiniteMode || !sentinelNode || !hasNextPage || isFetchingNextPage) {
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void fetchNextPage();
        }
      },
      { rootMargin: '250px 0px' },
    );

    observer.observe(sentinelNode);
    return () => observer.disconnect();
  }, [isInfiniteMode, sentinelNode, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const items: T[] = isInfiniteMode ? infiniteItems : (paginatedQuery.data?.data ?? []);

  const meta: PaginationMeta = useMemo(() => {
    if (isInfiniteMode) {
      const pages = infiniteQuery.data?.pages;
      const lastMeta = pages && pages.length > 0 ? pages[pages.length - 1]?.meta : undefined;
      return {
        total: lastMeta?.total ?? 0,
        page: lastMeta?.page ?? 1,
        limit: INFINITE_SCROLL_LIMIT,
        totalPages: lastMeta?.totalPages ?? 1,
        hasNextPage: Boolean(infiniteQuery.hasNextPage),
        hasPreviousPage: false,
      };
    }
    return paginatedQuery.data?.meta ?? { ...EMPTY_META, page, limit };
  }, [
    isInfiniteMode,
    infiniteQuery.data,
    infiniteQuery.hasNextPage,
    paginatedQuery.data,
    page,
    limit,
  ]);

  const refetch = useCallback(() => {
    return isInfiniteMode ? infiniteRefetch() : paginatedRefetch();
  }, [isInfiniteMode, infiniteRefetch, paginatedRefetch]);

  const loadMore = useCallback(() => {
    if (isInfiniteMode && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [isInfiniteMode, hasNextPage, isFetchingNextPage, fetchNextPage]);

  return {
    items,
    meta,
    isLoading: isInfiniteMode ? infiniteQuery.isLoading : paginatedQuery.isLoading,
    isFetching: isInfiniteMode ? infiniteQuery.isFetching : paginatedQuery.isFetching,
    isError: isInfiniteMode ? infiniteQuery.isError : paginatedQuery.isError,
    isFetchingNextPage: isInfiniteMode ? infiniteQuery.isFetchingNextPage : false,
    hasNextPage: isInfiniteMode ? Boolean(infiniteQuery.hasNextPage) : Boolean(meta.hasNextPage),
    fetchNextPage: loadMore,
    refetch,
    sentinelRef,
    isInfiniteMode,
  };
}
