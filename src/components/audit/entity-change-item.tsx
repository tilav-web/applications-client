import { memo } from 'react';

import { Badge } from '@/components/ui/badge';
import type { EntityChangeItem } from '@/lib/api';
import {
  CHANGE_ACTION_LABELS,
  CHANGE_SOURCE_LABELS,
  changeFieldLabel,
  ENTITY_TYPE_LABELS,
  formatChangeValue,
} from '@/lib/audit-labels';
import { formatDateTimeDMY } from '@/lib/date';

const MAX_VISIBLE_FIELDS = 12;

interface EntityChangeRowProps {
  item: EntityChangeItem;
  /** Global ro'yxatda yozuv turi va raqamini ham ko'rsatish */
  showEntity?: boolean;
}

/** Bitta o'zgarish yozuvi: kim, qachon, qaysi maydon eski -> yangi. */
export const EntityChangeRow = memo(function EntityChangeRow({
  item,
  showEntity = false,
}: EntityChangeRowProps) {
  const fields = item.changes ? Object.entries(item.changes) : [];
  const visible = fields.slice(0, MAX_VISIBLE_FIELDS);
  const hidden = fields.length - visible.length;

  return (
    <div className="rounded-md border bg-background p-2.5 space-y-1.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-mono text-[11px] text-muted-foreground">
          {formatDateTimeDMY(item.created_at)}
        </span>
        <span className="font-semibold">{item.username || 'Tizim'}</span>
        {item.role && <span className="text-[10px] text-muted-foreground">{item.role}</span>}
        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
          {CHANGE_ACTION_LABELS[item.action] ?? item.action}
        </Badge>
        {item.source !== 'HTTP' && (
          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
            {CHANGE_SOURCE_LABELS[item.source] ?? item.source}
          </Badge>
        )}
        {showEntity && (
          <span className="text-muted-foreground">
            {ENTITY_TYPE_LABELS[item.entity_type] ?? item.entity_type}
            {item.summary ? ` · ${item.summary}` : ''}
          </span>
        )}
      </div>

      {visible.length > 0 && (
        <ul className="space-y-0.5">
          {visible.map(([field, change]) => (
            <li key={field} className="flex flex-wrap items-baseline gap-1.5">
              <span className="text-muted-foreground">{changeFieldLabel(field)}:</span>
              <span className="line-through decoration-rose-400/60 text-rose-600/90 break-all">
                {formatChangeValue(change.old)}
              </span>
              <span aria-hidden="true">→</span>
              <span className="font-medium text-emerald-700 break-all">
                {formatChangeValue(change.new)}
              </span>
            </li>
          ))}
          {hidden > 0 && <li className="text-muted-foreground">… yana {hidden} ta maydon</li>}
        </ul>
      )}
    </div>
  );
});
