import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { InfoTooltip } from '@/components/ui/info-tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlParam } from '@/hooks/use-url-param';
import {
  staffActivityApi,
  type StaffPeriodParams,
  type StaffResponsibleFilter,
  type StaffResponsibleItem,
} from '@/lib/api';
import { formatDateDMY } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { recordPath, RESPONSIBLE_FILTERS } from '@/lib/staff-activity';
import { oneOf } from '@/lib/url-parsers';

const PAGE_SIZE = 20;
const EMPTY_ITEMS: StaffResponsibleItem[] = [];

function stateText(item: StaffResponsibleItem): string {
  if (item.state === 'changed') return 'O‘zgartirgan yoki kiritgan';
  if (item.state === 'opened') return 'Ochib ko‘rgan';
  if (item.state === 'other') return `Boshqa mas’ul ishlagan: ${item.others.join(', ')}`;
  return 'Tegmagan';
}

/** "O'ziga tegishli murojaatlar bilan ishlayaptimi?" */
export function StaffResponsibility({
  userId,
  period,
}: {
  userId: string;
  period: StaffPeriodParams;
}) {
  const [filter, setFilter] = useUrlParam<StaffResponsibleFilter | 'total'>('state', 'untouched', {
    parse: oneOf(...RESPONSIBLE_FILTERS.map((f) => f.value)),
  });
  const params = { ...period, ...(filter === 'total' ? {} : { state: filter }) };
  const query = useInfiniteQuery({
    queryKey: queryKeys.staffActivity.responsibility(userId, params),
    queryFn: ({ pageParam }) =>
      staffActivityApi.getResponsibility(userId, { ...params, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasNextPage ? last.meta.page + 1 : undefined),
    staleTime: 45_000,
    // Filtr almashganda sonlar va sarlavha miltillamasin; boshqa hodimniki ko'rsatilmaydi
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[2] === userId ? prev : undefined),
  });
  const first = query.data?.pages[0];
  const items = query.data?.pages.flatMap((p) => p.items) ?? EMPTY_ITEMS;

  return (
    <Card className="gap-3 border-border/80 bg-card/60 p-4">
      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        Mas’uliyati bo‘yicha
        <InfoTooltip
          size="xs"
          title="Mas’uliyati bo‘yicha"
          text="Davrda tushgan va hodimning hozirgi mas’uliyatiga mos yozuvlar. Ish keyinroq qilingan bo‘lsa ham hisoblanadi. Bitta yozuvga bir necha hodim mas’ul bo‘lishi mumkin."
        />
      </h2>
      {query.isError && !first ? (
        <p className="py-4 text-center text-xs text-danger">
          Yuklashda xatolik: {getErrorMessage(query.error)}
        </p>
      ) : !first ? (
        <Skeleton className="h-24 w-full" />
      ) : !first.assigned ? (
        <p className="text-xs text-muted-foreground">Bu hodimga mas’uliyat belgilanmagan.</p>
      ) : first.totals.total === 0 ? (
        <p className="text-xs text-muted-foreground">
          Bu davrda mas’uliyatiga mos yozuv tushmagan.
        </p>
      ) : (
        <>
          <Tabs
            value={filter}
            onValueChange={(v) => setFilter(v as StaffResponsibleFilter | 'total')}
          >
            <TabsList aria-label="Holat" className="h-auto! flex-wrap justify-start">
              {RESPONSIBLE_FILTERS.map((f) => (
                <TabsTrigger key={f.value} value={f.value} className="h-7 gap-1.5 px-2.5 text-xs">
                  {f.label}
                  <span className="tabular-nums opacity-70">{first.totals[f.value]}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {items.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">Bunday yozuv yo‘q</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {items.map((item) => {
                const path = recordPath(item);
                return (
                  <li
                    key={`${item.entity_type}:${item.entity_id}`}
                    className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-2 py-2 text-sm"
                  >
                    {path ? (
                      <Link to={path} className="font-medium text-primary hover:underline">
                        {item.record ?? item.entity}
                      </Link>
                    ) : (
                      <span className="font-medium">{item.record ?? item.entity}</span>
                    )}
                    <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                      {[
                        ...(item.entity_type === 'application' ? [] : [item.entity]),
                        ...item.reasons,
                        stateText(item),
                      ].join(' · ')}
                    </span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      tushgan {formatDateDMY(item.created_at)}
                      {item.deadline_at && (
                        <span className={item.overdue ? 'font-medium text-danger' : undefined}>
                          {' · '}
                          {item.overdue ? 'muddati o‘tgan' : 'muddat'}{' '}
                          {formatDateDMY(item.deadline_at)}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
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
        </>
      )}
    </Card>
  );
}
