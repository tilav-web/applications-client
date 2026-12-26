import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { type SaveWatchNotePayload, suspectFieldConfigsApi, watchNotesApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { REFERENCE_STALE_TIME_MS } from '@/lib/reference-queries';
import { useWatchNotesStore, type WatchNotesView } from '@/store/use-watch-notes-store';

import { draftFromNote, emptyDraft } from './note-draft';
import { WatchNoteEditor } from './watch-note-editor';
import { WatchNoteList } from './watch-note-list';
import { WatchNoteView } from './watch-note-view';

const EMPTY_LABELS: ReadonlyMap<string, string> = new Map();

/** Eslatma o'zgarsa ro'yxat, formadagi belgi va yozuv sahifasidagi tasma ham yangilanadi */
const invalidateLookups = (client: QueryClient) =>
  Promise.all(
    ['list', 'check', 'record'].map((part) =>
      client.invalidateQueries({ queryKey: [...queryKeys.watchNotes.all, part] }),
    ),
  );

function Editor({
  view,
  labels,
  onDirty,
  onSaved,
}: {
  view: Extract<WatchNotesView, { mode: 'edit' }>;
  labels: ReadonlyMap<string, string>;
  onDirty: () => void;
  onSaved: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  // Tahrir doim serverdagi eng yangi holatdan boshlanadi
  const { data, isError, error, isFetching } = useQuery({
    queryKey: queryKeys.watchNotes.detail(view.id ?? 'new'),
    queryFn: () => watchNotesApi.getOne(view.id!),
    enabled: view.id !== null,
  });
  const save = useMutation({
    mutationFn: (payload: SaveWatchNotePayload) => watchNotesApi.save(view.id, payload),
    onSuccess: async (note) => {
      queryClient.setQueryData(queryKeys.watchNotes.detail(note.id), note);
      if (note.matches_total > 0) {
        toast.warning('Eslatma saqlandi: bu iz bazamizda ham bor', { position: 'bottom-left' });
      } else {
        toast.success('Eslatma saqlandi', { position: 'bottom-left' });
      }
      onSaved(note.id);
      await invalidateLookups(queryClient);
    },
    onError: (e) => toast.error('Saqlanmadi', { description: getErrorMessage(e) }),
  });
  const [blank] = useState(() => emptyDraft(view.value));
  const [ready, setReady] = useState(view.id === null);
  if (!ready && data && !isFetching) setReady(true);

  if (isError) return <Message text={getErrorMessage(error)} />;
  if (!ready || (view.id && !data)) return <Spinner />;
  return (
    <WatchNoteEditor
      initial={data ? draftFromNote(data) : blank}
      isNew={view.id === null}
      labels={labels}
      saving={save.isPending}
      onDirty={onDirty}
      onSave={(p) => save.mutate(p)}
    />
  );
}

function Viewer({ id, labels }: { id: string; labels: ReadonlyMap<string, string> }) {
  const queryClient = useQueryClient();
  const open = useWatchNotesStore((s) => s.open);
  const { data, isError, error } = useQuery({
    queryKey: queryKeys.watchNotes.detail(id),
    queryFn: () => watchNotesApi.getOne(id),
    staleTime: 30_000,
  });
  const remove = useMutation({
    mutationFn: () => watchNotesApi.remove(id),
    onSuccess: async () => {
      toast.success('Eslatma o‘chirildi', { position: 'bottom-left' });
      open({ mode: 'list' });
      await invalidateLookups(queryClient);
    },
    onError: (e) => toast.error('O‘chirilmadi', { description: getErrorMessage(e) }),
  });
  if (isError) return <Message text={getErrorMessage(error)} />;
  if (!data) return <Spinner />;
  return (
    <WatchNoteView
      note={data}
      labels={labels}
      deleting={remove.isPending}
      onEdit={() => open({ mode: 'edit', id, value: '' })}
      onDelete={() => remove.mutate()}
    />
  );
}

const Spinner = () => <Loader2 className="mx-auto mt-16 h-5 w-5 animate-spin text-primary" />;
const Message = ({ text }: { text: string }) => (
  <p className="p-8 text-center text-sm text-danger">{text}</p>
);

const TITLES = { list: 'Eslatmalar', view: 'Eslatma', edit: 'Eslatmani tahrirlash' };

export default function WatchNotesPanel({ view }: { view: WatchNotesView }) {
  const open = useWatchNotesStore((s) => s.open);
  const close = useWatchNotesStore((s) => s.close);
  const dirty = useRef(false);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);

  const { data: fields } = useQuery({
    queryKey: queryKeys.references.suspectFieldsActive,
    queryFn: suspectFieldConfigsApi.getAllActive,
    staleTime: REFERENCE_STALE_TIME_MS,
  });
  const labels = useMemo(
    () => (fields ? new Map(fields.map((f) => [f.key, f.label])) : EMPTY_LABELS),
    [fields],
  );

  /** Saqlanmagan matn bexosdan yo'qolmasin */
  const leave = (go: () => void) => {
    if (view.mode === 'edit' && dirty.current) setLeaving(() => go);
    else go();
  };
  const isNew = view.mode === 'edit' && view.id === null;

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && leave(close)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 animate-in fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-card text-card-foreground shadow-2xl outline-none animate-in slide-in-from-right duration-200"
        >
          <div className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-3">
            {view.mode !== 'list' && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Barcha eslatmalar"
                title="Barcha eslatmalar"
                onClick={() =>
                  leave(() => {
                    dirty.current = false;
                    open({ mode: 'list' });
                  })
                }
              >
                <ArrowLeft />
              </Button>
            )}
            <DialogPrimitive.Title className="flex-1 px-1 text-base font-bold">
              {isNew ? 'Yangi eslatma' : TITLES[view.mode]}
            </DialogPrimitive.Title>
            {view.mode === 'list' && (
              <Button variant="outline" onClick={() => open({ mode: 'edit', id: null, value: '' })}>
                Yangi
              </Button>
            )}
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Yopish">
                <X />
              </Button>
            </DialogPrimitive.Close>
          </div>
          {view.mode === 'list' && <WatchNoteList />}
          {view.mode === 'view' && <Viewer key={view.id} id={view.id} labels={labels} />}
          {view.mode === 'edit' && (
            <Editor
              key={view.id ?? `new:${view.value}`}
              view={view}
              labels={labels}
              onDirty={() => {
                dirty.current = true;
              }}
              onSaved={(id) => {
                dirty.current = false;
                open({ mode: 'view', id });
              }}
            />
          )}
          <ConfirmDialog
            open={leaving !== null}
            onOpenChange={(o) => !o && setLeaving(null)}
            title="Saqlamasdan chiqilsinmi?"
            description="Yozganlaringiz yo‘qoladi."
            confirmText="Ha, chiqish"
            cancelText="Davom ettirish"
            variant="destructive"
            onConfirm={() => {
              const go = leaving;
              dirty.current = false;
              setLeaving(null);
              go?.();
            }}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
