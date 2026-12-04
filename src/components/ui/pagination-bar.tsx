import { CheckCircle2, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import React from 'react';

import { INFINITE_PAGE_SIZE, INFINITE_SCROLL_LIMIT } from '@/hooks/use-infinite-table';

import { Button } from './button';

export { INFINITE_SCROLL_LIMIT };

interface PaginationBarProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
  onPageChange: (newPage: number) => void;
  onLimitChange?: (newLimit: number) => void;
  isLoading?: boolean;
  /** Cheksiz scroll (100 tadan bosqichma-bosqich yuklash) rejimi qo'llab-quvvatlanadimi */
  supportsInfiniteScroll?: boolean;
  /** Cheksiz scroll rejimida hozirgacha yuklangan qatorlar soni */
  loadedCount?: number;
  /** Keyingi 100 talik yuklanayotganmi */
  isFetchingNextPage?: boolean;
  /** Qo'lda yana yuklash tugmasi uchun handler */
  onLoadMore?: () => void;
  /** IntersectionObserver sentinel ref */
  sentinelRef?: React.Ref<HTMLDivElement>;
}

export function PaginationBar({
  page,
  totalPages,
  total,
  limit,
  hasNextPage,
  hasPreviousPage,
  onPageChange,
  onLimitChange,
  isLoading,
  supportsInfiniteScroll = false,
  loadedCount,
  isFetchingNextPage = false,
  onLoadMore,
  sentinelRef,
}: PaginationBarProps) {
  if (total === 0) return null;

  const isInfinite = limit === INFINITE_SCROLL_LIMIT;
  const effectiveLoaded = loadedCount ?? 0;

  if (isInfinite) {
    return (
      <div className="border-t border-border/60">
        {/* IntersectionObserver sentinel */}
        <div ref={sentinelRef} className="h-1 w-full" aria-hidden="true" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              Jami <span className="font-semibold text-foreground">{total.toLocaleString()}</span>{' '}
              ta yozuvdan{' '}
              <span className="font-semibold text-foreground">
                {effectiveLoaded.toLocaleString()}
              </span>{' '}
              tasi yuklandi
              <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary">
                Cheksiz scroll
              </span>
            </div>

            {onLimitChange && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-muted-foreground hidden sm:inline">Ko&apos;rsatish:</span>
                <select
                  value={INFINITE_SCROLL_LIMIT}
                  onChange={(e) => onLimitChange(Number(e.target.value))}
                  disabled={isLoading}
                  className="h-7 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
                  title="Har sahifadagi yozuvlar soni"
                >
                  <option value={25}>25 ta</option>
                  <option value={50}>50 ta</option>
                  <option value={100}>100 ta</option>
                  <option value={200}>200 ta</option>
                  <option value={INFINITE_SCROLL_LIMIT}>Barchasi (Cheksiz scroll)</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isFetchingNextPage ? (
              <span className="inline-flex items-center gap-1.5 text-primary font-medium">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Keyingi {INFINITE_PAGE_SIZE} ta yuklanmoqda...
              </span>
            ) : hasNextPage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onLoadMore}
                disabled={isLoading}
                className="h-8 text-xs cursor-pointer"
              >
                Yana {Math.min(INFINITE_PAGE_SIZE, Math.max(1, total - effectiveLoaded))} ta yuklash
              </Button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Barcha {total.toLocaleString()} ta yozuv yuklandi
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isSinglePageAll = limit >= total;
  const start = isSinglePageAll ? 1 : (page - 1) * limit + 1;
  const end = isSinglePageAll ? total : Math.min(page * limit, total);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-border/60 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          Jami <span className="font-semibold text-foreground">{total.toLocaleString()}</span> ta
          yozuvdan <span className="font-semibold text-foreground">{start.toLocaleString()}</span>–
          <span className="font-semibold text-foreground">{end.toLocaleString()}</span>{' '}
          ko&apos;rsatilmoqda
        </div>

        {onLimitChange && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground hidden sm:inline">Ko&apos;rsatish:</span>
            <select
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              disabled={isLoading}
              className="h-7 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
              title="Har sahifadagi yozuvlar soni"
            >
              <option value={25}>25 ta</option>
              <option value={50}>50 ta</option>
              <option value={100}>100 ta</option>
              <option value={200}>200 ta</option>
              {supportsInfiniteScroll && (
                <option value={INFINITE_SCROLL_LIMIT}>Barchasi (Cheksiz scroll)</option>
              )}
            </select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs">
          Sahifa <strong className="text-foreground">{isSinglePageAll ? 1 : page}</strong> /{' '}
          {isSinglePageAll ? 1 : totalPages || 1}
        </span>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page - 1)}
            disabled={!hasPreviousPage || isSinglePageAll || isLoading}
            className="h-8 w-8 p-0"
            title="Oldingi sahifa"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page + 1)}
            disabled={!hasNextPage || isSinglePageAll || isLoading}
            className="h-8 w-8 p-0"
            title="Keyingi sahifa"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
