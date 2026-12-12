import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { auditApi, type EntityChangeItem } from '@/lib/api';

import { EntityChangeRow } from './entity-change-item';

const EMPTY_ITEMS: EntityChangeItem[] = [];
const PAGE_SIZE = 10;

interface EntityHistoryPanelProps {
  entityType: string;
  entityId: string;
}

/** Yozuv sahifasidagi ixcham «Tarix»: kim, qachon, nimani o'zgartirgan. */
function EntityHistoryPanel({ entityType, entityId }: EntityHistoryPanelProps) {
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ['audit-changes', entityType, entityId, page],
    queryFn: () =>
      auditApi.getChanges({ entity_type: entityType, entity_id: entityId, page, limit: PAGE_SIZE }),
    staleTime: 30_000,
    enabled: Boolean(entityId),
  });

  const items = data?.items ?? EMPTY_ITEMS;

  if (isLoading) {
    return <p className="text-xs text-muted-foreground py-3">Tarix yuklanmoqda...</p>;
  }
  if (isError) {
    return <p className="text-xs text-rose-600 py-3">Tarixni yuklab bo‘lmadi</p>;
  }
  if (items.length === 0) {
    return <p className="text-xs text-muted-foreground py-3">Hozircha o‘zgarishlar tarixi yo‘q</p>;
  }

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <EntityChangeRow key={item.id} item={item} />
      ))}
      {data && data.meta.totalPages > 1 && (
        <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
          <span>
            {data.meta.page} / {data.meta.totalPages} ({data.meta.total} ta)
          </span>
          <div className="flex gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={!data.meta.hasPreviousPage || isFetching}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Oldingi
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={!data.meta.hasNextPage || isFetching}
              onClick={() => setPage((p) => p + 1)}
            >
              Keyingi
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default EntityHistoryPanel;
