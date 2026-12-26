import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ChevronDown, Eye, History, Link2, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  auditApi,
  type HistoryAction,
  type HistoryBlock,
  type HistoryEntityType,
  type RecordViewer,
  staffActivityApi,
} from '@/lib/api';
import { formatDateDMY, formatDateTimeDMY } from '@/lib/date';
import { queryKeys } from '@/lib/query-keys';
import { STAFF_ACTIVITY_ROLES } from '@/lib/staff-activity';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store';

import { ChangeFields } from './change-fields';

const EMPTY_VIEWERS: RecordViewer[] = [];
const PAGE_SIZE = 10;
/** Xabardagi o'zgarish birinchi sahifada bo'lmasa, shuncha sahifagacha qidiriladi */
const MAX_SEARCH_PAGES = 10;

const ACTION_ICONS: Record<HistoryAction, typeof Pencil> = {
  CREATE: Plus,
  UPDATE: Pencil,
  DELETE: Trash2,
  SOFT_DELETE: Trash2,
  RESTORE: Undo2,
  LINK: Link2,
  UNLINK: Link2,
};

const ACTION_TEXT: Record<HistoryAction, string> = {
  CREATE: 'qo‘shildi',
  UPDATE: 'tahrirlandi',
  DELETE: 'o‘chirildi',
  SOFT_DELETE: 'o‘chirildi',
  RESTORE: 'tiklandi',
  LINK: 'biriktirildi',
  UNLINK: 'ajratildi',
};

function dayLabel(iso: string): string {
  const day = formatDateDMY(iso);
  const now = Date.now();
  if (day === formatDateDMY(new Date(now))) return 'Bugun';
  if (day === formatDateDMY(new Date(now - 86_400_000))) return 'Kecha';
  return day;
}

const Note = ({ children, danger }: { children: string; danger?: boolean }) => (
  <p className={cn('py-3 text-xs', danger ? 'text-danger' : 'text-muted-foreground')}>{children}</p>
);

/** Bitta saqlash: bir gapli xulosa, bosilsa — eski va yangi qiymatlar */
const HistoryRow = memo(function HistoryRow({
  block,
  highlighted,
}: {
  block: HistoryBlock;
  highlighted: boolean;
}) {
  const [open, setOpen] = useState(highlighted);
  const rowRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (highlighted) rowRef.current?.scrollIntoView({ block: 'center' });
  }, [highlighted]);
  const Icon = ACTION_ICONS[block.action];
  const hasDetails = block.changes.some((c) => c.fields.length > 0);

  return (
    <li
      ref={rowRef}
      className={cn(
        'relative pl-8',
        highlighted && 'rounded-md bg-primary/5 ring-1 ring-primary/40',
      )}
    >
      <span className="absolute left-0 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border bg-card text-muted-foreground">
        <Icon className="h-3 w-3" aria-hidden="true" />
      </span>
      <button
        type="button"
        disabled={!hasDetails}
        aria-expanded={hasDetails ? open : undefined}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left enabled:cursor-pointer enabled:hover:bg-muted/60"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm wrap-break-word">{block.title}</span>
          <span className="block text-xs text-muted-foreground">
            <span className="tabular-nums">{formatDateTimeDMY(block.at).slice(-5)}</span>
            {' · '}
            <span className="font-medium text-foreground">{block.actor}</span>
            {block.role && ` · ${block.role}`}
            {block.source && block.source !== block.actor && ` · ${block.source}`}
          </span>
        </span>
        {hasDetails && (
          <ChevronDown
            className={cn(
              'mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform',
              open && 'rotate-180',
            )}
          />
        )}
      </button>
      {open && (
        <div className="mx-2 mb-2 mt-1 space-y-3 rounded-md bg-muted/40 p-3">
          {block.changes.map((change, i) => (
            <div key={i} className="space-y-1.5">
              {(block.changes.length > 1 || change.record) && (
                <p className="text-xs font-semibold">
                  {change.entity} {ACTION_TEXT[change.action]}
                  {change.record && (
                    <span className="font-normal text-muted-foreground"> · {change.record}</span>
                  )}
                </p>
              )}
              {change.fields.length > 0 && (
                <ChangeFields fields={change.fields} removed={change.action === 'DELETE'} />
              )}
            </div>
          ))}
        </div>
      )}
    </li>
  );
});

function ChangesTimeline({ entityType, entityId, highlight }: EntityHistoryPanelProps) {
  const { data, isLoading, isError, hasNextPage, isFetching, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery({
      queryKey: queryKeys.recordHistory.changes(entityType, entityId),
      queryFn: ({ pageParam }) =>
        auditApi.getHistory({
          entity_type: entityType,
          entity_id: entityId,
          page: pageParam,
          limit: PAGE_SIZE,
        }),
      initialPageParam: 1,
      getNextPageParam: (last) => (last.meta.hasNextPage ? last.meta.page + 1 : undefined),
      // Xabardan kelinganda keshda bu o'zgarish hali bo'lmasligi mumkin
      staleTime: highlight ? 0 : 30_000,
      enabled: Boolean(entityId),
    });

  const days = useMemo(() => {
    const out: Array<{ label: string; blocks: HistoryBlock[] }> = [];
    const seen = new Set<string>();
    for (const block of data?.pages.flatMap((p) => p.items) ?? []) {
      // Sahifalar orasida yangi saqlash qo'shilsa, blok ikki marta kelishi mumkin
      if (seen.has(block.id)) continue;
      seen.add(block.id);
      const label = dayLabel(block.at);
      const last = out[out.length - 1];
      if (last?.label === label) last.blocks.push(block);
      else out.push({ label, blocks: [block] });
    }
    return out;
  }, [data]);

  const pages = data?.pages;
  const keepSearching =
    Boolean(highlight && pages && hasNextPage) &&
    !isFetching &&
    pages!.length < MAX_SEARCH_PAGES &&
    !pages!.some((p) => p.items.some((b) => b.id === highlight));
  useEffect(() => {
    if (keepSearching) void fetchNextPage();
  }, [keepSearching, fetchNextPage]);

  if (isLoading) return <Note>Tarix yuklanmoqda...</Note>;
  if (isError) return <Note danger>Tarixni yuklab bo‘lmadi</Note>;

  const since = data?.pages[0]?.tracked_since;
  return (
    <div className="space-y-4">
      {days.length === 0 && <Note>Hozircha o‘zgarishlar tarixi yo‘q</Note>}
      {days.map((day) => (
        <section key={day.label}>
          <h4 className="mb-1.5 text-xs font-semibold text-muted-foreground">{day.label}</h4>
          <ul className="relative space-y-1 before:absolute before:bottom-3 before:left-3 before:top-3 before:w-px before:bg-border">
            {day.blocks.map((block) => (
              <HistoryRow key={block.id} block={block} highlighted={block.id === highlight} />
            ))}
          </ul>
        </section>
      ))}
      {hasNextPage && (
        <Button
          size="sm"
          variant="outline"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? 'Yuklanmoqda...' : 'Oldingilarini ko‘rsatish'}
        </Button>
      )}
      {since && !hasNextPage && (
        <p className="text-xs text-muted-foreground">
          Tarix {formatDateDMY(since)} dan yuritiladi, undan oldingi o‘zgarishlar yozilmagan.
        </p>
      )}
    </div>
  );
}

function RecordViewers({ entityType, entityId }: EntityHistoryPanelProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey: queryKeys.recordHistory.viewers(entityType, entityId),
    queryFn: () =>
      staffActivityApi.getRecordViews({ entity_type: entityType, entity_id: entityId }),
    staleTime: 30_000,
    enabled: Boolean(entityId),
  });
  const viewers = data ?? EMPTY_VIEWERS;

  if (isLoading) return <Note>Yuklanmoqda...</Note>;
  if (isError) return <Note danger>Ro‘yxatni yuklab bo‘lmadi</Note>;
  if (viewers.length === 0) return <Note>Bu yozuvni hali hech kim ochmagan</Note>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="py-1.5 pr-3 font-medium">Hodim</th>
            <th className="py-1.5 pr-3 text-right font-medium">Necha marta</th>
            <th className="py-1.5 pr-3 font-medium">Birinchi</th>
            <th className="py-1.5 font-medium">Oxirgi</th>
          </tr>
        </thead>
        <tbody>
          {viewers.map((v, i) => (
            <tr key={v.user_id ?? i} className="border-t">
              <td className="py-2 pr-3">
                <span className="font-medium">{v.name}</span>
                {v.role && <span className="block text-muted-foreground">{v.role}</span>}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">{v.views}</td>
              <td className="whitespace-nowrap py-2 pr-3 tabular-nums">
                {formatDateTimeDMY(v.first_at)}
              </td>
              <td className="whitespace-nowrap py-2 tabular-nums">
                {formatDateTimeDMY(v.last_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface EntityHistoryPanelProps {
  entityType: HistoryEntityType;
  entityId: string;
  /** Ochib ajratib ko'rsatiladigan o'zgarish (blok id) */
  highlight?: string | null;
}

/** Yozuv sahifasidagi «Tarix»: o'zgarishlar vaqt chizig'i va (rahbariyatga) kim ko'rgani. */
function EntityHistoryPanel(props: EntityHistoryPanelProps) {
  const canSeeViewers = useAuthStore((s) => STAFF_ACTIVITY_ROLES.includes(s.user?.role ?? ''));
  if (!canSeeViewers) return <ChangesTimeline {...props} />;

  return (
    <Tabs defaultValue="changes" className="gap-3">
      <TabsList>
        <TabsTrigger value="changes" className="px-3 text-xs">
          <History />
          O‘zgarishlar
        </TabsTrigger>
        <TabsTrigger value="viewers" className="px-3 text-xs">
          <Eye />
          Kim ko‘rgan
        </TabsTrigger>
      </TabsList>
      <TabsContent value="changes">
        <ChangesTimeline {...props} />
      </TabsContent>
      <TabsContent value="viewers">
        <RecordViewers {...props} />
      </TabsContent>
    </Tabs>
  );
}

export default EntityHistoryPanel;
