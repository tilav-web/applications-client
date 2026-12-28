import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PaginationBar } from '@/components/ui/pagination-bar';
import { useUrlParam, useUrlText } from '@/hooks/use-url-param';
import { useUrlDate } from '@/hooks/use-url-period';
import { auditApi, type EntityChangeItem } from '@/lib/api';
import { CHANGE_ACTION_LABELS, CHANGE_SOURCE_LABELS, ENTITY_TYPE_LABELS } from '@/lib/audit-labels';
import { parseId, parseLimit, parsePage } from '@/lib/url-parsers';

import { EntityChangeRow } from './entity-change-item';

const EMPTY_ITEMS: EntityChangeItem[] = [];
const RESETS_PAGE = ['page'] as const;

const SELECT_CLASS = 'h-9 rounded-md border border-input bg-background px-2 text-xs';

/** «O'zgarishlar» (entity_change_logs) ko'rinishi: maydon bo'yicha eski → yangi qiymatlar. */
function AuditChangesTab() {
  // Filtrlar URL'da: "Ortga" oldingisini qaytaradi
  const resets = RESETS_PAGE;
  const [page, setPage] = useUrlParam('page', 1, { parse: parsePage });
  const [limit, setLimit] = useUrlParam('limit', 25, { resets, parse: parseLimit });
  const [entityType, setEntityType] = useUrlParam('entity_type', '', { resets, parse: parseId });
  const entityIdInput = useUrlText('entity_id', { resets, delay: 300 });
  const usernameInput = useUrlText('username', { resets, delay: 300 });
  const [action, setAction] = useUrlParam('action', '', { resets, parse: parseId });
  const [source, setSource] = useUrlParam('source', '', { resets, parse: parseId });
  const [dateFrom, setDateFrom] = useUrlDate('date_from', { resets });
  const [dateTo, setDateTo] = useUrlDate('date_to', { resets });

  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const debouncedEntityId = entityIdInput.committed.trim();
  const debouncedUsername = usernameInput.committed.trim();

  const { data, isLoading } = useQuery({
    queryKey: [
      'audit-changes-global',
      {
        page,
        limit,
        entityType,
        debouncedEntityId,
        debouncedUsername,
        action,
        source,
        dateFrom,
        dateTo,
      },
    ],
    queryFn: () =>
      auditApi.getChanges({
        page,
        limit,
        entity_type: entityType || undefined,
        entity_id: debouncedEntityId || undefined,
        username: debouncedUsername || undefined,
        action: action || undefined,
        source: source || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
    staleTime: 30_000,
  });

  const items = data?.items ?? EMPTY_ITEMS;

  const handleExport = async () => {
    setExporting(true);
    setExportNote(null);
    try {
      const res = await auditApi.exportChangesExcel({
        entity_type: entityType || undefined,
        entity_id: debouncedEntityId || undefined,
        username: debouncedUsername || undefined,
        action: action || undefined,
        source: source || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      if (res.truncated) {
        const msg = `Eksport ${res.rows.toLocaleString('ru-RU')} qator bilan cheklandi (maks. 50 000). Filtrni toraytiring.`;
        setExportNote(msg);
        toast.warning(msg);
      }
    } catch {
      toast.error('Excel eksportda xatolik');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">Barcha yozuv turlari</option>
            {Object.entries(ENTITY_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={entityIdInput.text}
              onChange={(e) => entityIdInput.setText(e.target.value)}
              placeholder="Yozuv ID (UUID)"
              className="pl-8 h-9 text-xs"
            />
          </div>

          <Input
            value={usernameInput.text}
            onChange={(e) => usernameInput.setText(e.target.value)}
            placeholder="Xodim (login)"
            className="h-9 text-xs"
          />

          <select
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">Barcha harakatlar</option>
            {Object.entries(CHANGE_ACTION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="">Barcha manbalar</option>
            {Object.entries(CHANGE_SOURCE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <div className="flex gap-1.5">
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 text-xs px-2"
              title="Boshlanish sanasi"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 text-xs px-2"
              title="Tugash sanasi"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-warning">{exportNote}</p>
        <Button
          size="sm"
          variant="outline"
          disabled={exporting}
          onClick={() => void handleExport()}
        >
          <FileSpreadsheet className="h-4 w-4 mr-1.5 text-success" />
          Excel (maks. 50 000 qator)
        </Button>
      </div>

      <Card>
        <CardContent className="p-3.5 space-y-2">
          {isLoading ? (
            <p className="text-xs text-muted-foreground py-6 text-center">Yuklanmoqda...</p>
          ) : items.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">O‘zgarishlar topilmadi</p>
          ) : (
            items.map((item) => <EntityChangeRow key={item.id} item={item} />)
          )}
        </CardContent>
        {data?.meta && (
          <div className="p-3 border-t">
            <PaginationBar
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              total={data.meta.total}
              limit={data.meta.limit}
              hasNextPage={data.meta.hasNextPage}
              hasPreviousPage={data.meta.hasPreviousPage}
              onPageChange={setPage}
              onLimitChange={setLimit}
            />
          </div>
        )}
      </Card>
    </div>
  );
}

export default AuditChangesTab;
