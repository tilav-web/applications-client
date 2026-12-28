import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, Lock, RefreshCw, Search, UserPlus, Users } from 'lucide-react';
import { lazy, memo, Suspense, useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { TableRowsSkeleton } from '@/components/ui/page-skeletons';
import { toast } from '@/components/ui/sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlParam, useUrlText } from '@/hooks/use-url-param';
import {
  responsibilitiesApi,
  type ResponsibilityEntityType,
  type ResponsibilityInput,
  type ResponsibilityOverviewUser,
} from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { crimeMethodsActiveQueryOptions, crimesSelectQueryOptions } from '@/lib/reference-queries';
import { RESPONSIBILITY_ENTITIES } from '@/lib/responsibilities';
import {
  buildOverviewRows,
  type OverviewRow,
  overviewUserName,
  responsibilityOverviewQueryOptions,
  usersWithoutResponsibility,
} from '@/lib/responsibility-overview';
import { oneOf } from '@/lib/url-parsers';

const BulkAssignDialog = lazy(() =>
  import('@/components/responsibilities/bulk-assign-dialog').then((m) => ({
    default: m.BulkAssignDialog,
  })),
);

const EMPTY_ROWS: OverviewRow[] = [];
const EMPTY_USERS: ResponsibilityOverviewUser[] = [];
const VISIBLE_USERS = 6;

const OverviewTableRow = memo(function OverviewTableRow({
  row,
  checked,
  onToggle,
}: {
  row: OverviewRow;
  checked: boolean;
  onToggle: (key: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? row.owners : row.owners.slice(0, VISIBLE_USERS);
  const hidden = row.owners.length - shown.length;
  return (
    <TableRow
      data-state={checked ? 'selected' : undefined}
      className="[content-visibility:auto] [contain-intrinsic-size:auto_44px]"
    >
      <TableCell className="w-10">
        <input
          type="checkbox"
          aria-label={`${row.label} — tanlash`}
          checked={checked}
          onChange={() => onToggle(row.key)}
          className="h-3.5 w-3.5 cursor-pointer accent-primary"
        />
      </TableCell>
      <TableCell className="min-w-56 max-w-md whitespace-normal">
        <div className="text-xs font-semibold text-foreground">{row.label}</div>
        <div className="text-[11px] text-muted-foreground">{row.group}</div>
      </TableCell>
      <TableCell className="text-right text-xs tabular-nums text-foreground">
        {row.count === null ? '—' : row.count.toLocaleString('ru-RU')}
      </TableCell>
      <TableCell className="min-w-64 whitespace-normal">
        {row.owners.length ? (
          <div className="flex flex-wrap items-center gap-1">
            {shown.map((o) => (
              <span
                key={o.user.id}
                title={o.source === 'ADMIN' ? 'Admin belgilagan' : 'Hodim o‘zi belgilagan'}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-foreground"
              >
                {o.source === 'ADMIN' && (
                  <Lock className="h-2.5 w-2.5 text-warning" aria-label="Admin belgilagan" />
                )}
                {overviewUserName(o.user)}
              </span>
            ))}
            {(hidden > 0 || expanded) && row.owners.length > VISIBLE_USERS && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
              >
                {expanded ? 'Yig‘ish' : `yana ${hidden} ta`}
              </button>
            )}
          </div>
        ) : (
          <span className="rounded-md bg-danger/10 px-1.5 py-0.5 text-[11px] font-semibold text-danger">
            Egasiz
          </span>
        )}
      </TableCell>
    </TableRow>
  );
});

/** Admin: qaysi jinoyat usuli/moddasi uchun kim mas'ul, qaysilari egasiz, ommaviy biriktirish */
export function ResponsibilitiesPage() {
  const queryClient = useQueryClient();
  const [entity, setEntity] = useUrlParam<ResponsibilityEntityType>('type', 'APPLICATION', {
    parse: oneOf(...RESPONSIBILITY_ENTITIES.map((e) => e.value)),
  });
  const [onlyUnowned, setOnlyUnowned] = useUrlParam<boolean>('unowned', false);
  const { text: search, setText: setSearch } = useUrlText('search', { delay: 300 });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<{ userIds: string[] } | null>(null);

  const overview = useQuery(responsibilityOverviewQueryOptions());
  const { data: methods } = useQuery(crimeMethodsActiveQueryOptions());
  const { data: crimes } = useQuery(crimesSelectQueryOptions());

  const rows = useMemo(
    () =>
      overview.data && methods && crimes
        ? buildOverviewRows(overview.data, entity, methods, crimes.items)
        : EMPTY_ROWS,
    [overview.data, entity, methods, crimes],
  );
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!onlyUnowned || !r.owners.length) &&
        (!q ||
          `${r.label} ${r.group} ${r.owners.map((o) => overviewUserName(o.user)).join(' ')}`
            .toLowerCase()
            .includes(q)),
    );
  }, [rows, onlyUnowned, search]);
  const unownedCount = useMemo(() => rows.filter((r) => !r.owners.length).length, [rows]);
  const idleUsers = useMemo(
    () => (overview.data ? usersWithoutResponsibility(overview.data) : EMPTY_USERS),
    [overview.data],
  );

  const selectedRows = useMemo(
    () => visible.filter((r) => selected.has(r.key)),
    [visible, selected],
  );
  const allSelected = visible.length > 0 && selectedRows.length === visible.length;

  const toggle = useCallback(
    (key: string) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
    [],
  );

  const bulkMut = useMutation({
    mutationFn: (v: {
      action: 'add' | 'remove';
      user_ids: string[];
      items: ResponsibilityInput[];
    }) => responsibilitiesApi.bulk(v),
    onSuccess: (res, v) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.responsibilities.all });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      setDialog(null);
      setSelected(new Set());
      toast.success(
        res.changed_users
          ? `${res.changed_users} ta hodimga ${v.action === 'add' ? 'biriktirildi' : 'olib tashlandi'}`
          : 'O‘zgarish yo‘q — hammasi oldindan shunday edi',
      );
    },
    onError: (err) => toast.error('Saqlashda xatolik', { description: getErrorMessage(err) }),
  });

  const loading = overview.isLoading || !methods || !crimes;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ClipboardCheck className="h-5 w-5 shrink-0 text-primary" />
          <div>
            <h1 className="text-xl font-bold text-foreground">Mas’uliyatlar</h1>
            <p className="text-xs text-muted-foreground">
              Har bir jinoyat usuli va moddasi uchun kim mas’ul. Mas’ul hodimga yangi yozuv haqida
              xabar boradi.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Yangilash"
            loading={overview.isFetching}
            onClick={() => void overview.refetch()}
            className="h-9 w-9 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            disabled={loading}
            onClick={() => setDialog({ userIds: [] })}
            className="h-9 cursor-pointer gap-1.5 text-xs"
          >
            <UserPlus className="h-4 w-4" />
            Biriktirish
          </Button>
        </div>
      </div>

      {idleUsers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-xs text-foreground">
          <span className="flex items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-warning" />
            <span>
              <b>{idleUsers.length} ta hodimda</b> mas’uliyat belgilanmagan. Ularga faqat kunlik
              svodka boradi.
            </span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setDialog({ userIds: idleUsers.map((u) => u.id) })}
            className="h-7 cursor-pointer text-xs"
          >
            Ularga biriktirish
          </Button>
        </div>
      )}

      <Card className="gap-0 overflow-hidden border-border/80 bg-card/60 py-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-muted/25 p-3">
          <Tabs
            value={entity}
            onValueChange={(v) => {
              setSelected(new Set());
              setEntity(v as typeof entity);
            }}
          >
            <TabsList className="h-auto! flex-wrap justify-start">
              {RESPONSIBILITY_ENTITIES.map((e) => (
                <TabsTrigger key={e.value} value={e.value} className="h-7 px-2.5 text-xs">
                  {e.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Button
            type="button"
            size="sm"
            variant={onlyUnowned ? 'default' : 'outline'}
            aria-pressed={onlyUnowned}
            onClick={() => {
              setSelected(new Set());
              setOnlyUnowned(!onlyUnowned);
            }}
            className="h-8 cursor-pointer gap-1.5 text-xs"
          >
            Egasiz
            <span className="tabular-nums">{unownedCount}</span>
          </Button>
          <div className="relative w-full sm:ml-auto sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Usul, modda yoki hodim bo‘yicha qidirish"
              placeholder="Usul, modda yoki hodim…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelected(new Set());
              }}
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        {selectedRows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-primary/5 px-3 py-2 text-xs">
            <span className="font-semibold text-foreground">{selectedRows.length} ta tanlandi</span>
            <Button
              type="button"
              size="sm"
              onClick={() => setDialog({ userIds: [] })}
              className="h-7 cursor-pointer gap-1.5 text-xs"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Hodimlarga biriktirish
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setSelected(new Set())}
              className="h-7 cursor-pointer text-xs"
            >
              Bekor qilish
            </Button>
          </div>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <input
                  type="checkbox"
                  aria-label="Hammasini tanlash"
                  checked={allSelected}
                  disabled={!visible.length}
                  onChange={() =>
                    setSelected(allSelected ? new Set() : new Set(visible.map((r) => r.key)))
                  }
                  className="h-3.5 w-3.5 cursor-pointer accent-primary"
                />
              </TableHead>
              <TableHead className="text-[11px]">Jinoyat usuli / moddasi</TableHead>
              <TableHead className="text-right text-[11px]">30 kunda</TableHead>
              <TableHead className="text-[11px]">Mas’ul hodimlar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {overview.isError ? (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-xs text-danger">
                  Yuklashda xatolik: {getErrorMessage(overview.error)}
                </TableCell>
              </TableRow>
            ) : loading ? (
              <TableRowsSkeleton columns={4} rows={8} />
            ) : visible.length ? (
              visible.map((row) => (
                <OverviewTableRow
                  key={row.key}
                  row={row}
                  checked={selected.has(row.key)}
                  onToggle={toggle}
                />
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-xs text-muted-foreground">
                  {onlyUnowned && !search ? 'Hammasining mas’uli bor' : 'Hech narsa topilmadi'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
      <p className="text-[11.5px] text-muted-foreground">
        Bitta hodimning to‘liq sozlamasi{' '}
        <Link to="/users" className="font-medium text-primary hover:underline">
          Hodimlar
        </Link>{' '}
        sahifasida, uning oynasida.
      </p>

      {dialog && overview.data && (
        <Suspense fallback={null}>
          <BulkAssignDialog
            overview={overview.data}
            initialUserIds={dialog.userIds}
            initialItems={dialog.userIds.length ? EMPTY_ROWS : selectedRows}
            saving={bulkMut.isPending}
            onClose={() => setDialog(null)}
            onSubmit={(action, user_ids, items) => bulkMut.mutate({ action, user_ids, items })}
          />
        </Suspense>
      )}
    </div>
  );
}
