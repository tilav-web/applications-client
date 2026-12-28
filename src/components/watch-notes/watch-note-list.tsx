import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Loader2, NotebookText, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useUrlParam, useUrlText } from '@/hooks/use-url-param';
import { watchNotesApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

import { WatchNoteRow } from './watch-note-row';

export function WatchNoteList() {
  const navigate = useNavigate();
  const { text: search, setText: setSearch, committed } = useUrlText('search', { delay: 300 });
  const [mine, setMine] = useUrlParam<boolean>('mine', false);
  const term = committed.trim();
  const params = { ...(term ? { search: term } : {}), ...(mine ? { mine: true as const } : {}) };

  const query = useInfiniteQuery({
    queryKey: queryKeys.watchNotes.list(params),
    queryFn: ({ pageParam }) => watchNotesApi.list({ ...params, page: pageParam, limit: 20 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasNextPage ? last.meta.page + 1 : undefined),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
  const notes = query.data?.pages.flatMap((p) => p.items);
  const total = query.data?.pages[0]?.meta.total ?? 0;

  return (
    <section aria-label="Eslatmalar" className="min-w-0 rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Karta, telefon, ism yoki sabab bo‘yicha"
            aria-label="Eslatmalardan qidirish"
            className="h-9 pl-8"
          />
        </div>
        {total > 0 && (
          <span className="px-1 text-xs text-muted-foreground tabular-nums">{total} ta</span>
        )}
        <div className="flex gap-1 rounded-lg bg-muted p-0.5">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={mine === v}
              onClick={() => setMine(v)}
              className={cn(
                'cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                mine === v
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {v ? 'Meniki' : 'Hammasi'}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-40 p-2">
        {query.isPending ? (
          <Loader2 className="mx-auto mt-10 h-5 w-5 animate-spin text-primary" />
        ) : query.isError ? (
          <p className="p-6 text-center text-sm text-danger">{getErrorMessage(query.error)}</p>
        ) : !notes?.length ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <NotebookText className="h-8 w-8 text-muted-foreground/50" aria-hidden />
            <p className="mt-3 text-sm font-semibold text-foreground">
              {term
                ? 'Bunday eslatma topilmadi'
                : mine
                  ? 'Siz hali eslatma yozmagansiz'
                  : 'Hali eslatma yo‘q'}
            </p>
            {!term && (
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Shubhali karta yoki raqamni yozib qo‘ying: keyin arizada uchrasa, tizim eslatadi.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="divide-y divide-border/60">
              {notes.map((n) => (
                <WatchNoteRow key={n.id} note={n} onOpen={() => navigate(`/watch-notes/${n.id}`)} />
              ))}
            </div>
            {query.hasNextPage && (
              <Button
                variant="ghost"
                className="mt-1 w-full"
                loading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                Yana ko‘rsatish
              </Button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
