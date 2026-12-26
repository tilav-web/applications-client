import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { WatchNoteDetail } from '@/lib/api';
import { formatDateDMY, formatDateTimeDMY } from '@/lib/date';
import { formatAmountInput } from '@/lib/formatters';

import { noteTreeRows } from './note-draft';
import { RoleBadge } from './role-badge';
import { formatTraceValue, relationLabel, traceMeta } from './trace-types';

interface Props {
  note: WatchNoteDetail;
  labels: ReadonlyMap<string, string>;
  deleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function WatchNoteView({ note, labels, deleting, onEdit, onDelete }: Props) {
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <div>
          <p className="text-xs text-muted-foreground">Nega saqlangan</p>
          <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
            {note.reason}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {[note.author_name, formatDateTimeDMY(note.created_at)].filter(Boolean).join(' · ')}
          </p>
        </div>
        {(note.region_name || note.case_number) && (
          <p className="text-sm text-foreground">
            <span className="text-muted-foreground">Ro‘yxatga olingan: </span>
            {[note.region_name, note.case_number && `ish № ${note.case_number}`]
              .filter(Boolean)
              .join(', ')}
          </p>
        )}
        <ul className="space-y-1">
          {noteTreeRows(note.items).map(({ item, depth, parentType }) => {
            const Icon = traceMeta(item.type).icon;
            const money = item.amount
              ? `${formatAmountInput(item.amount)} ${item.currency ?? ''}`
              : '';
            return (
              <li
                key={item.id}
                className="flex items-start gap-2.5 py-1.5"
                style={{ paddingLeft: Math.min(depth, 5) * 20 }}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">
                    {relationLabel(item, parentType, labels.get(item.type))}
                    {item.transferred_on && ` · ${formatDateDMY(item.transferred_on)}`}
                  </p>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold break-all text-foreground select-text">
                      {formatTraceValue(item.type, item.value)}
                    </span>
                    {money && <span className="font-mono text-xs text-danger">{money}</span>}
                    {item.role && <RoleBadge role={item.role} />}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
      {note.can_edit && (
        <div className="flex justify-between border-t border-border p-3">
          <Button
            variant="ghost"
            className="text-danger hover:text-danger"
            onClick={() => setConfirm(true)}
          >
            <Trash2 /> O‘chirish
          </Button>
          <Button variant="outline" onClick={onEdit}>
            <Pencil /> Tahrirlash
          </Button>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Eslatma o‘chirilsinmi?"
        description="Bu izlar keyin tizimda uchrasa, eslatma ko‘rsatilmaydi."
        confirmText="Ha, o‘chirish"
        variant="destructive"
        isLoading={deleting}
        onConfirm={onDelete}
      />
    </>
  );
}
