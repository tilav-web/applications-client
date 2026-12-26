import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NotebookText } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import {
  type RecordWatchMatch,
  type WatchMatchStatus,
  watchNotesApi,
  type WatchRecordKind,
} from '@/lib/api';
import { formatDateDMY } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/use-auth-store';
import {
  canSeeRecordMatches,
  canUseWatchNotes,
  useWatchNotesStore,
} from '@/store/use-watch-notes-store';

import { RoleBadge } from './role-badge';
import { formatTraceValue, ROLE_META, traceMeta, worstRole } from './trace-types';

interface Props {
  kind: WatchRecordKind;
  recordId: string;
}

/** Yozuvdagi iz eslatmalarda ham bor. Hodim javob bergach qator yo'qoladi. */
export function WatchMatchStrip({ kind, recordId }: Props) {
  const queryClient = useQueryClient();
  const allowed = useAuthStore((s) => canSeeRecordMatches(s.user?.role));
  const canOpen = useAuthStore((s) => canUseWatchNotes(s.user?.role));
  const openNote = useWatchNotesStore((s) => s.open);
  const { data } = useQuery({
    queryKey: queryKeys.watchNotes.record(kind, recordId),
    queryFn: () => watchNotesApi.forRecord(kind, recordId),
    enabled: allowed,
  });
  const decide = useMutation({
    mutationFn: ({ match, status }: { match: RecordWatchMatch; status: WatchMatchStatus }) =>
      watchNotesApi.decide(match.note_id, match.match_ids, status),
    onSuccess: async (_, { match, status }) => {
      if (status !== 'NEW') {
        toast.success(
          status === 'CONFIRMED' ? 'Aloqasi tasdiqlandi' : 'Aloqasi yo‘q deb belgilandi',
          {
            action: {
              label: 'Bekor qilish',
              onClick: () => decide.mutate({ match, status: 'NEW' }),
            },
          },
        );
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.watchNotes.record(kind, recordId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.watchNotes.detail(match.note_id) }),
      ]);
    },
    onError: (e) => toast.error('Saqlanmadi', { description: getErrorMessage(e) }),
  });
  if (!allowed || !data?.length) return null;

  return (
    <div className="space-y-2 print:hidden" role="status">
      {data.map((match) => {
        const role = worstRole(match.traces.map((t) => t.role));
        const [first, ...others] = match.traces;
        return (
          <div
            key={match.note_id}
            className={cn(
              'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2',
              ROLE_META[role].className,
            )}
          >
            <NotebookText className="h-4 w-4 shrink-0" aria-hidden />
            <div className="min-w-0 flex-1 basis-64 text-foreground">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className="font-semibold">
                  Eslatmada bor: {traceMeta(first.type).label}{' '}
                  {formatTraceValue(first.type, first.value)}
                </span>
                {first.role && <RoleBadge role={first.role} />}
                {others.length > 0 && (
                  <span
                    className="text-xs text-muted-foreground"
                    title={others.map((t) => formatTraceValue(t.type, t.value)).join(', ')}
                  >
                    va yana {others.length} ta iz
                  </span>
                )}
              </p>
              <p className="line-clamp-2 text-xs" title={match.reason}>
                {match.reason}
                <span className="text-muted-foreground">
                  {' · '}
                  {[match.region_name, match.author_name, formatDateDMY(match.created_at)]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {canOpen && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => openNote({ mode: 'view', id: match.note_id })}
                >
                  Ko‘rish
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ match, status: 'CONFIRMED' })}
              >
                Tasdiqlandi
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={decide.isPending}
                onClick={() => decide.mutate({ match, status: 'REJECTED' })}
              >
                Aloqasi yo‘q
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
