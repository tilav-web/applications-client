import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/use-debounce';
import { watchNotesApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { useWatchNotesStore } from '@/store/use-watch-notes-store';

import { WatchNoteRow } from './watch-note-row';

export function WatchNoteList() {
  const open = useWatchNotesStore((s) => s.open);
  const [search, setSearch] = useState('');
  const [mine, setMine] = useState(false);
  const term = useDebounce(search.trim(), 300);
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-border p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Karta, telefon, ism yoki sabab bo‘yicha"
            aria-label="Eslatmalardan qidirish"
            className="h-9 pl-8"
          />
        </div>
        <div className="flex gap-1.5">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={mine === v}
              onClick={() => setMine(v)}
              className={cn(
                'cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                mine === v
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {v ? 'Meniki' : 'Hammasi'}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {query.isPending ? (
          <Loader2 className="mx-auto mt-10 h-5 w-5 animate-spin text-primary" />
        ) : query.isError ? (
          <p className="p-6 text-center text-sm text-danger">{getErrorMessage(query.error)}</p>
        ) : !notes?.length ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            {term
              ? 'Bunday eslatma topilmadi'
              : 'Hali eslatma yo‘q. Shubhali karta yoki raqam uchrasa, shu yerga saqlab qo‘ying.'}
          </p>
        ) : (
          <>
            {notes.map((n) => (
              <WatchNoteRow key={n.id} note={n} onOpen={() => open({ mode: 'view', id: n.id })} />
            ))}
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
    </div>
  );
}
