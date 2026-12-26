import type { WatchNoteSummary } from '@/lib/api';
import { formatDateDMY } from '@/lib/date';
import { cn } from '@/lib/utils';

import { RoleBadge } from './role-badge';
import { formatTraceValue, ROLE_META, traceMeta } from './trace-types';

/** Ro'yxat va Ctrl+K dagi bitta eslatma: iz, roli va nega saqlangani */
export function WatchNoteRow({ note, onOpen }: { note: WatchNoteSummary; onOpen: () => void }) {
  const Icon = traceMeta(note.root?.type ?? '').icon;
  const where = [
    note.region_name,
    note.case_number && `ish № ${note.case_number}`,
    note.author_name,
  ];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer items-start gap-3 px-3 py-3 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
          note.root?.role
            ? ROLE_META[note.root.role].className
            : 'border-border bg-muted text-muted-foreground',
        )}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate font-mono text-sm font-bold text-foreground">
            {note.root ? formatTraceValue(note.root.type, note.root.value) : 'Eslatma'}
          </span>
          {note.root?.role && <RoleBadge role={note.root.role} />}
          {note.items_count > 1 && (
            <span className="text-xs text-muted-foreground">+{note.items_count - 1} ta iz</span>
          )}
          <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
            {formatDateDMY(note.created_at)}
          </span>
        </span>
        <span className="mt-0.5 line-clamp-2 block text-sm text-foreground/90">{note.reason}</span>
        {note.matched && (
          <span className="mt-0.5 block truncate text-xs text-warning">
            Mos keldi: {traceMeta(note.matched.type).label}{' '}
            {formatTraceValue(note.matched.type, note.matched.value)}
          </span>
        )}
        <span className="mt-1 block text-xs text-muted-foreground empty:hidden">
          {where.filter(Boolean).join(' · ')}
        </span>
      </span>
    </button>
  );
}
