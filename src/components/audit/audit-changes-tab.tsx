import { useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PaginationBar } from '@/components/ui/pagination-bar';
import { useDebounce } from '@/hooks/use-debounce';
import { auditApi, type EntityChangeItem } from '@/lib/api';
import { CHANGE_ACTION_LABELS, CHANGE_SOURCE_LABELS, ENTITY_TYPE_LABELS } from '@/lib/audit-labels';

import { EntityChangeRow } from './entity-change-item';

const EMPTY_ITEMS: EntityChangeItem[] = [];

const SELECT_CLASS = 'h-9 rounded-md border border-input bg-background px-2 text-xs';

/** «O'zgarishlar» (entity_change_logs) ko'rinishi: maydon bo'yicha eski → yangi qiymatlar. */
function AuditChangesTab() {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [entityType, setEntityType] = useState('');
  const [entityId, setEntityId] = useState('');
  const [username, setUsername] = useState('');
  const [action, setAction] = useState('');
  const [source, setSource] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const debouncedEntityId = useDebounce(entityId.trim(), 300);
  const debouncedUsername = useDebounce(username.trim(), 300);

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

  const reset =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v);
      setPage(1);
    };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={entityType}
            onChange={(e) => reset(setEntityType)(e.target.value)}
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
              value={entityId}
              onChange={(e) => reset(setEntityId)(e.target.value)}
              placeholder="Yozuv ID (UUID)"
              className="pl-8 h-9 text-xs"
            />
          </div>

          <Input
            value={username}
            onChange={(e) => reset(setUsername)(e.target.value)}
            placeholder="Xodim (login)"
            className="h-9 text-xs"
          />

          <select
            value={action}
            onChange={(e) => reset(setAction)(e.target.value)}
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
            onChange={(e) => reset(setSource)(e.target.value)}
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
              onChange={(e) => reset(setDateFrom)(e.target.value)}
              className="h-9 text-xs px-2"
              title="Boshlanish sanasi"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => reset(setDateTo)(e.target.value)}
              className="h-9 text-xs px-2"
              title="Tugash sanasi"
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-amber-600">{exportNote}</p>
        <Button
          size="sm"
          variant="outline"
          disabled={exporting}
          onClick={() => void handleExport()}
        >
          <FileSpreadsheet className="h-4 w-4 mr-1.5 text-emerald-600" />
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
            items.map((item) => <EntityChangeRow key={item.id} item={item} showEntity />)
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
              onLimitChange={(n) => {
                setLimit(n);
                setPage(1);
              }}
            />
          </div>
        )}
      </Card>
    </div>
  );
}

export default AuditChangesTab;
