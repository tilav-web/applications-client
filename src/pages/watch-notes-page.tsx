import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/sonner';
import { draftFromNote, emptyDraft } from '@/components/watch-notes/note-draft';
import { useTraceLabels } from '@/components/watch-notes/use-trace-labels';
import { WatchNoteEditor } from '@/components/watch-notes/watch-note-editor';
import { WatchNoteList } from '@/components/watch-notes/watch-note-list';
import { WatchNoteView } from '@/components/watch-notes/watch-note-view';
import { type SaveWatchNotePayload, type WatchNoteDetail, watchNotesApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { listReturnPath, usePageBack } from '@/lib/page-trail';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store/use-auth-store';

/** Eslatma o'zgarsa ro'yxat, formadagi belgi va yozuv sahifasidagi tasma ham yangilanadi */
const invalidateLookups = (client: QueryClient) =>
  Promise.all(
    ['list', 'check', 'record'].map((part) =>
      client.invalidateQueries({ queryKey: [...queryKeys.watchNotes.all, part] }),
    ),
  );

const Spinner = () => <Loader2 className="mx-auto mt-16 h-6 w-6 animate-spin text-primary" />;
const Message = ({ text }: { text: string }) => (
  <p className="p-10 text-center text-sm text-danger">{text}</p>
);

function BackLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" /> {children}
    </Link>
  );
}

export function WatchNotePage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const labels = useTraceLabels();
  const [confirm, setConfirm] = useState(false);
  const back = usePageBack('/watch-notes');
  const { data, isError, error } = useQuery({
    queryKey: queryKeys.watchNotes.detail(id),
    queryFn: () => watchNotesApi.getOne(id),
    staleTime: 30_000,
  });
  const remove = useMutation({
    mutationFn: () => watchNotesApi.remove(id),
    onSuccess: async () => {
      toast.success('Eslatma o‘chirildi');
      navigate(listReturnPath('/watch-notes'), { replace: true });
      await invalidateLookups(queryClient);
    },
    onError: (e) => toast.error('O‘chirilmadi', { description: getErrorMessage(e) }),
  });

  if (isError) return <Message text={getErrorMessage(error)} />;
  if (!data) return <Spinner />;
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink to={back.to}>Orqaga: {back.label}</BackLink>
        {data.can_edit && (
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="text-danger hover:text-danger"
              onClick={() => setConfirm(true)}
            >
              <Trash2 /> O‘chirish
            </Button>
            <Button variant="outline" asChild>
              <Link to={`/watch-notes/${id}/edit`}>
                <Pencil /> Tahrirlash
              </Link>
            </Button>
          </div>
        )}
      </div>
      <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <WatchNoteView note={data} labels={labels} />
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Eslatma o‘chirilsinmi?"
        description="Bu izlar keyin tizimda uchrasa, eslatma ko‘rsatilmaydi."
        confirmText="Ha, o‘chirish"
        variant="destructive"
        isLoading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </div>
  );
}

/** Saqlanmagan matn bexosdan yo'qolmasin: ichki havolalar va oynani yopish */
const traceOf = (state: unknown) => (state as { value?: unknown } | null)?.value;

function useLeaveGuard() {
  const dirtyRef = useRef(false);
  const confirmed = useRef(false);
  // Ro'yxat filtri va Ctrl+K shu sahifa URL'ini o'zgartiradi — bu chiqish emas, yangi iz esa chiqish
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirtyRef.current &&
      useAuthStore.getState().isAuthenticated &&
      (currentLocation.pathname !== nextLocation.pathname ||
        traceOf(currentLocation.state) !== traceOf(nextLocation.state)),
  );
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const dialog = (
    <ConfirmDialog
      open={blocker.state === 'blocked'}
      onOpenChange={(o) => {
        if (!o && !confirmed.current) blocker.reset?.();
      }}
      title="Saqlamasdan chiqilsinmi?"
      description="Yozganlaringiz yo‘qoladi."
      confirmText="Ha, chiqish"
      cancelText="Davom ettirish"
      variant="destructive"
      onConfirm={() => {
        confirmed.current = true;
        blocker.proceed?.();
      }}
    />
  );
  return { dirtyRef, dialog };
}

function useSaveNote(id: string | null, onSaved: (note: WatchNoteDetail) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SaveWatchNotePayload) => watchNotesApi.save(id, payload),
    onSuccess: async (note) => {
      queryClient.setQueryData(queryKeys.watchNotes.detail(note.id), note);
      if (note.matches_total > 0) toast.warning('Eslatma saqlandi: bu iz bazamizda ham bor');
      else toast.success('Eslatma saqlandi');
      onSaved(note);
      await invalidateLookups(queryClient);
    },
    onError: (e) => toast.error('Saqlanmadi', { description: getErrorMessage(e) }),
  });
}

function NoteComposer({ value }: { value: string }) {
  const navigate = useNavigate();
  const labels = useTraceLabels();
  const { dirtyRef, dialog } = useLeaveGuard();
  const [form, setForm] = useState(() => ({ no: 0, draft: emptyDraft(value) }));
  const save = useSaveNote(null, (note) => {
    dirtyRef.current = false;
    // Iz bazamizda ham bo'lsa, qaysi yozuvlarda ekanini ko'rsatadigan sahifa ochiladi
    if (note.matches_total > 0) navigate(`/watch-notes/${note.id}`);
    else setForm((f) => ({ no: f.no + 1, draft: emptyDraft('') }));
  });
  return (
    <>
      <WatchNoteEditor
        key={form.no}
        initial={form.draft}
        isNew
        labels={labels}
        saving={save.isPending}
        onDirty={() => {
          dirtyRef.current = true;
        }}
        onSave={(p) => save.mutate(p)}
      />
      {dialog}
    </>
  );
}

/** Ro'yxat va yangi eslatma bitta sahifada. Boshlang'ich iz Ctrl+K dan state bilan keladi. */
export function WatchNotesPage() {
  const location = useLocation();
  const value = traceOf(location.state);
  // Yangi eslatma maydoni faqat yangi iz kelganda qayta ochiladi, filtr o'zgarganda emas
  const [seed, setSeed] = useState(() => ({ key: location.key, value }));
  if (value !== undefined && value !== seed.value) setSeed({ key: location.key, value });
  return (
    <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-4 pb-10 lg:grid-cols-[20rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)] lg:pb-0">
      <div className="min-w-0 lg:sticky lg:top-0">
        <NoteComposer key={seed.key} value={typeof seed.value === 'string' ? seed.value : ''} />
      </div>
      <WatchNoteList />
    </div>
  );
}

function EditNote({ id }: { id: string }) {
  const navigate = useNavigate();
  const labels = useTraceLabels();
  const { dirtyRef, dialog } = useLeaveGuard();

  // Tahrir doim serverdagi eng yangi holatdan boshlanadi
  const { data, isError, error, isFetching } = useQuery({
    queryKey: queryKeys.watchNotes.detail(id),
    queryFn: () => watchNotesApi.getOne(id),
    refetchOnMount: 'always',
  });
  const [ready, setReady] = useState(false);
  if (!ready && data && !isFetching) setReady(true);

  const back = `/watch-notes/${id}`;
  const save = useSaveNote(id, () => {
    dirtyRef.current = false;
    navigate(back, { replace: true });
  });

  if (isError) return <Message text={getErrorMessage(error)} />;
  if (!ready || !data) return <Spinner />;
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-foreground">Eslatmani tahrirlash</h2>
        <BackLink to={back}>Eslatmaga qaytish</BackLink>
      </div>
      <WatchNoteEditor
        initial={draftFromNote(data)}
        isNew={false}
        labels={labels}
        saving={save.isPending}
        onDirty={() => {
          dirtyRef.current = true;
        }}
        onCancel={() => navigate(back)}
        onSave={(p) => save.mutate(p)}
      />
      {dialog}
    </div>
  );
}

export function WatchNoteEditPage() {
  const { id = '' } = useParams<{ id: string }>();
  return <EditNote key={id} id={id} />;
}
