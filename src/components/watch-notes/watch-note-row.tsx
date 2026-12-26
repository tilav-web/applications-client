import type { WatchNoteSummary } from '@/lib/api';
import { formatDateDMY } from '@/lib/date';

import { RoleBadge } from './role-badge';
import { formatTraceValue, traceMeta } from './trace-types';

/** Ro'yxat va Ctrl+K dagi bitta eslatma: iz, roli va nega saqlangani */
export function WatchNoteRow({ note, onOpen }: { note: WatchNoteSummary; onOpen: () => void }) {
  const Icon = traceMeta(note.root?.type ?? '').icon;
  const where = [note.region_name, note.author_name, formatDateDMY(note.created_at)];
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate font-mono text-sm font-bold text-foreground">
            {note.root ? formatTraceValue(note.root.type, note.root.value) : 'Eslatma'}
          </span>
          {note.root?.role && <RoleBadge role={note.root.role} />}
          {note.items_count > 1 && (
            <span className="text-[11px] text-muted-foreground">+{note.items_count - 1} ta iz</span>
          )}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-xs text-foreground/90">{note.reason}</span>
        {note.matched && (
          <span className="mt-0.5 block truncate text-xs text-warning">
            Mos keldi: {traceMeta(note.matched.type).label}{' '}
            {formatTraceValue(note.matched.type, note.matched.value)}
          </span>
        )}
        <span className="mt-0.5 block text-[11px] text-muted-foreground">
          {where.filter(Boolean).join(' · ')}
        </span>
      </span>
    </button>
  );
}
