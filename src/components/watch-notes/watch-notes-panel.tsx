import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Loader2, X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';

import { Button } from '@/components/ui/button';
import { watchNotesApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { useWatchNotesStore } from '@/store/use-watch-notes-store';

import { useTraceLabels } from './use-trace-labels';
import { WatchNoteView } from './watch-note-view';

/** Ariza yoki formadan chiqmasdan eslatmani o'qish. Yozish va tahrirlash — alohida sahifada. */
export default function WatchNotesPanel({ noteId }: { noteId: string }) {
  const close = useWatchNotesStore((s) => s.close);
  const labels = useTraceLabels();
  const { data, isError, error } = useQuery({
    queryKey: queryKeys.watchNotes.detail(noteId),
    queryFn: () => watchNotesApi.getOne(noteId),
    staleTime: 30_000,
  });

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 animate-in fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-card text-card-foreground shadow-2xl outline-none animate-in slide-in-from-right duration-200"
        >
          <div className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-3">
            <DialogPrimitive.Title className="flex-1 px-1 text-base font-bold">
              Eslatma
            </DialogPrimitive.Title>
            {/* Yangi oynada: orqadagi to'ldirilayotgan forma yo'qolmaydi */}
            <Button variant="ghost" size="sm" asChild>
              <a href={`/watch-notes/${noteId}`} target="_blank" rel="noreferrer">
                <ExternalLink /> To‘liq sahifa
              </a>
            </Button>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Yopish">
                <X />
              </Button>
            </DialogPrimitive.Close>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {isError ? (
              <p className="p-4 text-center text-sm text-danger">{getErrorMessage(error)}</p>
            ) : data ? (
              <WatchNoteView note={data} labels={labels} />
            ) : (
              <Loader2 className="mx-auto mt-12 h-5 w-5 animate-spin text-primary" />
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
