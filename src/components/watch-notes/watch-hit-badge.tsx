import { useQuery } from '@tanstack/react-query';
import { NotebookText } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebounce } from '@/hooks/use-debounce';
import { watchNotesApi } from '@/lib/api';
import { formatDateDMY } from '@/lib/date';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/use-auth-store';
import { canUseWatchNotes, useWatchNotesStore } from '@/store/use-watch-notes-store';

import { RoleBadge } from './role-badge';
import { ROLE_META, worstRole } from './trace-types';

/** Yozilayotgan qiymat eslatmalarda bo'lsa — kichik belgi. Bo'lmasa hech narsa chizilmaydi. */
export function WatchHitBadge({ type, value }: { type: string; value: string }) {
  const allowed = useAuthStore((s) => canUseWatchNotes(s.user?.role));
  const openNote = useWatchNotesStore((s) => s.open);
  const text = useDebounce((value || '').trim(), 380);
  const { data } = useQuery({
    queryKey: queryKeys.watchNotes.check(type, text),
    queryFn: () => watchNotesApi.check(type, text),
    enabled: allowed && text.length >= 4,
    staleTime: 30_000,
  });
  if (!allowed || !data?.length) return null;

  const role = worstRole(data.map((h) => h.role));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold',
            ROLE_META[role].className,
          )}
        >
          <NotebookText className="h-3 w-3 shrink-0" aria-hidden />
          Eslatmada bor
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] space-y-3 p-3.5">
        {data.map((hit) => (
          <div key={hit.note_id} className="space-y-1">
            {hit.role && <RoleBadge role={hit.role} />}
            <p className="line-clamp-4 text-xs text-foreground">{hit.reason}</p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-muted-foreground">
                {[hit.region_name, hit.author_name, formatDateDMY(hit.created_at)]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => openNote({ mode: 'view', id: hit.note_id })}
              >
                Ko‘rish
              </Button>
            </div>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
