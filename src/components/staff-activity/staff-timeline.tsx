import { useInfiniteQuery } from '@tanstack/react-query';
import {
  Download,
  Eye,
  FileUp,
  ListChecks,
  LogIn,
  type LucideIcon,
  Pencil,
  Plus,
} from 'lucide-react';
import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  staffActivityApi,
  type StaffPeriodParams,
  type StaffTimelineFilter,
  type StaffTimelineItem,
  type StaffWorkKind,
} from '@/lib/api';
import { formatDateDMY, formatDateTimeDMY } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { recordPath, TIMELINE_FILTERS, workText } from '@/lib/staff-activity';

const PAGE_SIZE = 30;

const ICONS: Record<StaffWorkKind, LucideIcon> = {
  created: Plus,
  changed: Pencil,
  status: ListChecks,
  viewed: Eye,
  export: Download,
  import: FileUp,
  login: LogIn,
  other: Plus,
};

const time = (iso: string) => formatDateTimeDMY(iso).slice(-5);

const TimelineRow = memo(function TimelineRow({ item }: { item: StaffTimelineItem }) {
  const Icon = ICONS[item.kind];
  const path = recordPath(item);
  const isFile = item.kind === 'export' || item.kind === 'import';
  const name = item.record ?? (item.entity_id ? 'O‘chirilgan yozuv' : null);
  return (
    <li className="flex items-start gap-3 rounded-md px-2 py-1.5 hover:bg-muted/50">
      <span className="w-10 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">
        {time(item.at)}
      </span>
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm wrap-break-word">
        {!isFile && name && (
          <>
            {path ? (
              <Link to={path} className="font-medium text-primary hover:underline">
                {name}
              </Link>
            ) : (
              <span className="font-medium">{name}</span>
            )}{' '}
          </>
        )}
        {workText(item)}
        {isFile && item.record && (
          <>
            {' · '}
            {path ? (
              <Link to={path} className="text-primary hover:underline">
                {item.record}
              </Link>
            ) : (
              item.record
            )}
          </>
        )}
        {item.count > 1 && (
          <span className="ml-1.5 whitespace-nowrap rounded bg-muted px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground">
            {item.count} marta{item.from && `, ${time(item.from)} dan`}
          </span>
        )}
        {!isFile && item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
      </div>
    </li>
  );
});

/** Hodimning ishlar lentasi, kunlar bo'yicha */
export function StaffTimeline({
  userId,
  period,
  filter,
  onFilterChange,
}: {
  userId: string;
  period: StaffPeriodParams;
  filter: StaffTimelineFilter | 'all';
  onFilterChange: (next: StaffTimelineFilter | 'all') => void;
}) {
  const params = { ...period, ...(filter === 'all' ? {} : { kind: filter }) };
  const query = useInfiniteQuery({
    queryKey: queryKeys.staffActivity.timeline(userId, params),
    queryFn: ({ pageParam }) =>
      staffActivityApi.getTimeline(userId, { ...params, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasNextPage ? last.meta.page + 1 : undefined),
    staleTime: 45_000,
  });

  const groups = useMemo(() => {
    const out: { day: string; items: StaffTimelineItem[] }[] = [];
    const seen = new Set<string>();
    for (const item of query.data?.pages.flatMap((p) => p.items) ?? []) {
      // Yangi ish qo'shilib sahifalar siljisa, qator ikki marta kelishi mumkin
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const day = formatDateDMY(item.at);
      const last = out[out.length - 1];
      if (last?.day === day) last.items.push(item);
      else out.push({ day, items: [item] });
    }
    return out;
  }, [query.data]);

  return (
    <div className="space-y-3">
      <Tabs value={filter} onValueChange={(v) => onFilterChange(v as StaffTimelineFilter | 'all')}>
        <TabsList aria-label="Ish turi" className="h-auto! flex-wrap justify-start">
          {TIMELINE_FILTERS.map((f) => (
            <TabsTrigger key={f.value} value={f.value} className="h-7 px-2.5 text-xs">
              {f.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {query.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <p className="py-6 text-center text-xs text-danger">
          Yuklashda xatolik: {getErrorMessage(query.error)}
        </p>
      ) : groups.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">Bu davrda ish yo‘q</p>
      ) : (
        groups.map((g) => (
          <section key={g.day}>
            <h3 className="mb-1 border-b border-border/60 pb-1 text-xs font-semibold text-muted-foreground">
              {g.day}
            </h3>
            <ul>
              {g.items.map((item) => (
                <TimelineRow key={item.id} item={item} />
              ))}
            </ul>
          </section>
        ))
      )}
      {query.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
          className="w-full cursor-pointer text-xs"
        >
          Yana ko‘rsatish
        </Button>
      )}
    </div>
  );
}
