import { memo } from 'react';

import { Badge } from '@/components/ui/badge';
import type { EntityChangeItem } from '@/lib/api';
import { formatDateTimeDMY } from '@/lib/date';

import { ChangeFields } from './change-fields';

const MAX_VISIBLE_FIELDS = 12;

/** Audit sahifasidagi bitta o'zgarish qatori: kim, qachon, qaysi yozuv, qaysi maydon eski -> yangi. */
export const EntityChangeRow = memo(function EntityChangeRow({ item }: { item: EntityChangeItem }) {
  const { display } = item;
  const hidden = display.fields.length - MAX_VISIBLE_FIELDS;

  return (
    <div className="space-y-2 rounded-md border bg-background p-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-mono text-[11px] text-muted-foreground">
          {formatDateTimeDMY(item.created_at)}
        </span>
        <span className="font-semibold">{display.actor}</span>
        {display.role && <span className="text-muted-foreground">{display.role}</span>}
        <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
          {display.action}
        </Badge>
        {item.source !== 'HTTP' && (
          <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
            {display.source}
          </Badge>
        )}
        <span className="text-muted-foreground">
          {display.entity}
          {display.record ? ` · ${display.record}` : ''}
        </span>
      </div>
      {display.fields.length > 0 && (
        <ChangeFields
          fields={display.fields.slice(0, MAX_VISIBLE_FIELDS)}
          removed={item.action === 'DELETE'}
        />
      )}
      {hidden > 0 && <p className="text-muted-foreground">… yana {hidden} ta maydon</p>}
    </div>
  );
});
