import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Bot, RefreshCw, Search } from 'lucide-react';
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { TableRowsSkeleton } from '@/components/ui/page-skeletons';
import { PaginationBar } from '@/components/ui/pagination-bar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useDebounce } from '@/hooks/use-debounce';
import {
  AGENT_LOG_PAGE_SIZE,
  type AgentLogFilters,
  formatLogTime,
  parseAgentLogFilters,
  serializeAgentLogFilters,
  toAgentLogQuery,
  todayTashkent,
} from '@/lib/agent-turn-log-filters';
import { agentApi, type AgentTurnLogItem } from '@/lib/api/agent';
import { getErrorMessage } from '@/lib/error';

const AgentTurnLogDetail = lazy(() => import('@/components/agent/agent-turn-log-detail'));

const EMPTY_ITEMS: AgentTurnLogItem[] = [];

const LogRow = memo(function LogRow({
  item,
  today,
  onOpen,
}: {
  item: AgentTurnLogItem;
  today: string;
  onOpen: (id: string) => void;
}) {
  const routedDiffers = !!item.routed_question && item.routed_question !== item.question;
  return (
    <TableRow className="cursor-pointer [content-visibility:auto]" onClick={() => onOpen(item.id)}>
      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
        {formatLogTime(item.created_at, today)}
      </TableCell>
      <TableCell>
        <div className="text-sm font-medium">{item.user?.full_name ?? '—'}</div>
        {item.user && <div className="text-xs text-muted-foreground">{item.user.role}</div>}
      </TableCell>
      <TableCell className="max-w-[360px]">
        <div className="line-clamp-2 text-sm">{item.question}</div>
        {routedDiffers && (
          <div className="line-clamp-1 text-xs text-muted-foreground">
            → tushunilgan: {item.routed_question}
          </div>
        )}
      </TableCell>
      <TableCell>
        <Badge variant="outline">{item.tool_id ?? item.action}</Badge>
      </TableCell>
      <TableCell className="max-w-[360px]">
        {item.ok ? (
          <div className="line-clamp-2 text-sm text-muted-foreground">{item.summary ?? '—'}</div>
        ) : (
          <div className="space-y-0.5">
            <Badge variant="destructive">Xato</Badge>
            {item.error && (
              <div className="line-clamp-1 text-xs text-destructive">{item.error}</div>
            )}
          </div>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap text-right text-xs text-muted-foreground">
        {item.latency_ms != null ? item.latency_ms : '—'}
      </TableCell>
    </TableRow>
  );
});

export function AgentLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const today = useMemo(() => todayTashkent(), []);
  const filters = useMemo(() => parseAgentLogFilters(searchParams, today), [searchParams, today]);

  const [qInput, setQInput] = useState(filters.q);
  const [toolInput, setToolInput] = useState(filters.toolId);
  const debouncedQ = useDebounce(qInput, 400);
  const debouncedTool = useDebounce(toolInput, 400);
  const [openId, setOpenId] = useState<string | null>(null);

  const updateFilters = useCallback(
    (patch: Partial<AgentLogFilters>) => {
      setSearchParams(
        (prev) => {
          const cur = parseAgentLogFilters(prev, today);
          const next = { ...cur, page: 1, ...patch };
          return serializeAgentLogFilters(next, today);
        },
        { replace: true },
      );
    },
    [setSearchParams, today],
  );

  // Debounce qilingan matn qidiruvini URL ga yozish (router — tashqi tizim)
  useEffect(() => {
    if (debouncedQ.trim() !== filters.q || debouncedTool.trim() !== filters.toolId) {
      updateFilters({ q: debouncedQ, toolId: debouncedTool });
    }
  }, [debouncedQ, debouncedTool, filters.q, filters.toolId, updateFilters]);

  const query = useQuery({
    queryKey: ['agent-turn-logs', filters],
    queryFn: () => agentApi.getTurnLogs(toAgentLogQuery(filters)),
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });

  const items = query.data?.items ?? EMPTY_ITEMS;
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / AGENT_LOG_PAGE_SIZE));

  const seenTools = useMemo(
    () => Array.from(new Set(items.map((i) => i.tool_id).filter((t): t is string => !!t))).sort(),
    [items],
  );

  const handleOpen = useCallback((id: string) => setOpenId(id), []);
  const handleRefresh = useCallback(() => {
    void query.refetch();
  }, [query]);

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary" />
          <h1 className="text-xl font-semibold">Agent topshiriqlari logi</h1>
          {total > 0 && <Badge variant="secondary">{total}</Badge>}
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleRefresh}
          disabled={query.isFetching}
          className="cursor-pointer gap-1.5"
        >
          <RefreshCw className={`h-4 w-4 ${query.isFetching ? 'animate-spin' : ''}`} />
          Yangilash
        </Button>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <label className="space-y-1 text-xs text-muted-foreground">
            Sanadan
            <Input
              type="date"
              value={filters.dateFrom}
              max={filters.dateTo || undefined}
              onChange={(e) => updateFilters({ dateFrom: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Sanagacha
            <Input
              type="date"
              value={filters.dateTo}
              min={filters.dateFrom || undefined}
              onChange={(e) => updateFilters({ dateTo: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground lg:col-span-2">
            Qidiruv (savol / javob)
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Savol yoki javob matni..."
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
              />
            </div>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Natija
            <select
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
              value={filters.ok}
              onChange={(e) => updateFilters({ ok: e.target.value as AgentLogFilters['ok'] })}
            >
              <option value="">Barchasi</option>
              <option value="true">Muvaffaqiyatli</option>
              <option value="false">Xato</option>
            </select>
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">
            Vosita (tool)
            <Input
              list="agent-log-tools"
              placeholder="tool_id"
              value={toolInput}
              onChange={(e) => setToolInput(e.target.value)}
            />
            <datalist id="agent-log-tools">
              {seenTools.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
        </CardContent>
      </Card>

      {query.isError && !query.data ? (
        <Card>
          <CardContent className="space-y-3 p-6 text-center">
            <p className="text-sm text-destructive">
              Loglarni yuklab bo‘lmadi: {getErrorMessage(query.error)}
            </p>
            <Button variant="outline" size="sm" onClick={handleRefresh} className="cursor-pointer">
              Qayta urinish
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-24">Vaqt</TableHead>
                  <TableHead>Hodim</TableHead>
                  <TableHead>Savol</TableHead>
                  <TableHead>Vosita</TableHead>
                  <TableHead>Natija</TableHead>
                  <TableHead className="text-right">ms</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={query.isPlaceholderData ? 'opacity-60' : undefined}>
                {query.isPending ? (
                  <TableRowsSkeleton rows={8} columns={6} />
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      Tanlangan filtrlar bo‘yicha topshiriqlar topilmadi
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => (
                    <LogRow key={item.id} item={item} today={today} onOpen={handleOpen} />
                  ))
                )}
              </TableBody>
            </Table>
            <PaginationBar
              page={filters.page}
              totalPages={totalPages}
              total={total}
              limit={AGENT_LOG_PAGE_SIZE}
              hasNextPage={filters.page < totalPages}
              hasPreviousPage={filters.page > 1}
              onPageChange={(p) => updateFilters({ page: p })}
              isLoading={query.isFetching}
            />
          </CardContent>
        </Card>
      )}

      <Dialog open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Topshiriq tafsilotlari</DialogTitle>
          </DialogHeader>
          {openId && (
            <Suspense fallback={<Skeleton className="h-40 w-full" />}>
              <AgentTurnLogDetail id={openId} />
            </Suspense>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
