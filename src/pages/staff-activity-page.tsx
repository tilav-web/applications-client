import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, RefreshCw, Search, UserCheck } from 'lucide-react';
import { memo, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { MetricValue, StatTile } from '@/components/staff-activity/metric-value';
import { StaffExportButton } from '@/components/staff-activity/staff-export-button';
import { StaffPeriodFilter } from '@/components/staff-activity/staff-period-filter';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { InfoTooltip } from '@/components/ui/info-tooltip';
import { Input } from '@/components/ui/input';
import { TableRowsSkeleton } from '@/components/ui/page-skeletons';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { staffActivityApi, type StaffOverviewRow, type StaffPeriodParams } from '@/lib/api';
import { formatDateDMY, formatDateTimeDMY } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import {
  filterStaff,
  periodFromSearch,
  periodSearch,
  SORT_KEYS,
  sortStaff,
  STAFF_STATES,
  type StaffSortKey,
  type StaffState,
  stateOf,
  trackingNotes,
} from '@/lib/staff-activity';
import { cn } from '@/lib/utils';

const EMPTY_ROWS: StaffOverviewRow[] = [];

const COLUMNS: { key: StaffSortKey; label: string; hint: string }[] = [
  { key: 'name', label: 'Hodim', hint: '' },
  {
    key: 'last_active_at',
    label: 'Oxirgi faolligi',
    hint: 'Tanlangan davrdan qat’i nazar, eng oxirgi ishi yoki kirishi.',
  },
  {
    key: 'active_minutes',
    label: 'Faol vaqt',
    hint: 'Tizim oynasi ochiq turgan va sichqoncha yoki klaviatura ishlatilgan daqiqalar. Shunchaki ochiq qolgan oyna qo‘shilmaydi.',
  },
  {
    key: 'created',
    label: 'Kiritgan',
    hint: 'Qo‘lda kiritilgan murojaat, jinoyat ishi va aniqlangan jinoyatlar. Excel import qo‘shilmaydi.',
  },
  {
    key: 'changed',
    label: 'O‘zgartirgan',
    hint: 'Kamida bitta maydoni o‘zgargan turli yozuvlar. Bitta yozuv bir necha marta saqlansa ham 1 ta.',
  },
  {
    key: 'status_changed',
    label: 'Holatini o‘zgartirgan',
    hint: 'Statusi, muddati yoki qarori o‘zgartirilgan murojaatlar.',
  },
  {
    key: 'viewed',
    label: 'Ko‘rgan',
    hint: 'Ochib ko‘rilgan turli yozuvlar va dosyelar.',
  },
  {
    key: 'responsible',
    label: 'Mas’uliyati',
    hint: 'Davrda tushgan va hodim mas’uliyatiga mos yozuvlardan nechtasini u ochgan yoki o‘zgartirgan. Bitta yozuvga bir necha hodim mas’ul bo‘lishi mumkin.',
  },
];

const StaffRowView = memo(function StaffRowView({
  row,
  search,
}: {
  row: StaffOverviewRow;
  search: string;
}) {
  return (
    <TableRow className="[content-visibility:auto] [contain-intrinsic-size:auto_48px]">
      <TableCell className="min-w-52">
        <Link
          to={`/staff-activity/${row.id}${search}`}
          className="text-[13px] font-semibold text-foreground hover:text-primary hover:underline"
        >
          {row.name}
        </Link>
        <div className="text-[11px] text-muted-foreground">{row.role_label}</div>
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        {row.last_active_at ? (
          formatDateTimeDMY(row.last_active_at)
        ) : (
          <span className="text-muted-foreground">Hech qachon kirmagan</span>
        )}
      </TableCell>
      {(['active_minutes', 'created', 'changed', 'status_changed', 'viewed'] as const).map((k) => (
        <TableCell key={k} className="whitespace-nowrap text-right text-[13px] tabular-nums">
          <MetricValue value={row[k]} minutes={k === 'active_minutes'} />
        </TableCell>
      ))}
      <TableCell className="whitespace-nowrap text-right text-[13px] tabular-nums">
        {row.responsible ? (
          `${row.responsible.worked} / ${row.responsible.total}`
        ) : (
          <span className="text-[11px] text-muted-foreground">belgilanmagan</span>
        )}
      </TableCell>
    </TableRow>
  );
});

/** Hodimlar faoliyati: kim ishlagan va nima qilgan. Baho yoki reyting emas. */
export function StaffActivityPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const period = useMemo(() => periodFromSearch(searchParams), [searchParams]);
  const search = searchParams.get('q') ?? '';
  const role = searchParams.get('role') ?? '';
  const state = STAFF_STATES.find((s) => s.value === searchParams.get('state'))?.value ?? 'all';
  const sort = SORT_KEYS.find((k) => k === searchParams.get('sort')) ?? 'name';
  const desc = searchParams.get('dir') === 'desc';

  const query = useQuery({
    queryKey: queryKeys.staffActivity.overview(period),
    queryFn: () => staffActivityApi.getOverview(period),
    staleTime: 45_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
  const rows = query.data?.items ?? EMPTY_ROWS;

  const setParams = (patch: Record<string, string | null | undefined>) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );
  const setPeriod = (p: StaffPeriodParams) =>
    setParams({ period: p.period, from: p.startDate, to: p.endDate });
  const toggleSort = (key: StaffSortKey) => {
    // Ism alifbo bo'yicha, sonlar kattasidan boshlanadi
    const nextDesc = key === sort ? !desc : key !== 'name';
    setParams({ sort: key, dir: nextDesc ? 'desc' : 'asc' });
  };

  const visible = useMemo(
    () => sortStaff(filterStaff(rows, { search, role, state }), sort, desc),
    [rows, search, role, state, sort, desc],
  );
  const roles = useMemo(
    () =>
      [...new Map(rows.map((r) => [r.role, r.role_label]))].sort((a, b) =>
        a[1].localeCompare(b[1]),
      ),
    [rows],
  );
  const totals = useMemo(() => {
    const counts: Record<StaffState, number> = { all: rows.length, active: 0, idle: 0, never: 0 };
    let created = 0;
    let changed: number | null = null;
    for (const r of rows) {
      counts[stateOf(r)] += 1;
      created += r.created;
      if (r.changed !== null) changed = (changed ?? 0) + r.changed;
    }
    return { counts, created, changed };
  }, [rows]);
  const notes = useMemo(() => (query.data ? trackingNotes(query.data) : []), [query.data]);
  const linkSearch = periodSearch(period);
  const range = query.data?.period;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <UserCheck className="h-5 w-5 shrink-0 text-primary" />
          <div>
            <h1 className="text-xl font-bold text-foreground">Hodimlar faoliyati</h1>
            <p className="text-xs text-muted-foreground">
              Kim qachon ishlagan, nima kiritgan va nimani o‘zgartirgan
              {range &&
                ` · ${formatDateDMY(range.start_day)}${range.end_day === range.start_day ? '' : ` – ${formatDateDMY(range.end_day)}`}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StaffPeriodFilter value={period} onChange={setPeriod} />
          <StaffExportButton
            fileName="hodimlar_faoliyati"
            disabled={!visible.length}
            load={() =>
              staffActivityApi.exportOverview({ ...period, ids: visible.map((r) => r.id) })
            }
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Yangilash"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
            className="h-9 w-9 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {query.data && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatTile label="Jami hodim" value={totals.counts.all} />
          <StatTile label="Davrda faol" value={totals.counts.active} />
          <StatTile label="Kiritilgan" value={totals.created} />
          <StatTile
            label="O‘zgartirilgan"
            value={totals.changed}
            hint="Hodimlar bo‘yicha yig‘indi: bitta yozuvni ikki hodim o‘zgartirgan bo‘lsa, 2 ta"
          />
          <StatTile label="Umuman kirmagan" value={totals.counts.never} />
        </dl>
      )}

      <Card className="gap-0 overflow-hidden border-border/80 bg-card/60 py-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-muted/25 p-3">
          <Tabs value={state} onValueChange={(v) => setParams({ state: v === 'all' ? null : v })}>
            <TabsList aria-label="Holat" className="h-auto! flex-wrap justify-start">
              {STAFF_STATES.map((s) => (
                <TabsTrigger key={s.value} value={s.value} className="h-7 gap-1.5 px-2.5 text-xs">
                  {s.label}
                  <span className="tabular-nums opacity-70">{totals.counts[s.value]}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <select
            aria-label="Rol"
            value={role}
            onChange={(e) => setParams({ role: e.target.value })}
            className="h-8 cursor-pointer rounded-md border border-input bg-background px-2 text-xs text-foreground sm:ml-auto"
          >
            <option value="">Barcha rollar</option>
            {roles.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Ism bo‘yicha qidirish"
              placeholder="Ism bo‘yicha…"
              value={search}
              onChange={(e) => setParams({ q: e.target.value })}
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              {COLUMNS.map((c, i) => (
                <TableHead
                  key={c.key}
                  aria-sort={sort === c.key ? (desc ? 'descending' : 'ascending') : 'none'}
                  className="text-[11px] normal-case tracking-normal"
                >
                  <span className={cn('flex items-center gap-1.5', i > 1 && 'justify-end')}>
                    <button
                      type="button"
                      onClick={() => toggleSort(c.key)}
                      className={cn(
                        'inline-flex cursor-pointer items-center gap-1 hover:text-foreground',
                        sort === c.key && 'text-foreground',
                      )}
                    >
                      {c.label}
                      {sort === c.key &&
                        (desc ? (
                          <ArrowDown className="h-3 w-3" />
                        ) : (
                          <ArrowUp className="h-3 w-3" />
                        ))}
                    </button>
                    {c.hint && <InfoTooltip size="xs" title={c.label} text={c.hint} />}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isLoading ? (
              <TableRowsSkeleton columns={COLUMNS.length} rows={8} />
            ) : query.isError && !query.data ? (
              <TableRow>
                <TableCell colSpan={COLUMNS.length} className="py-10 text-center text-danger">
                  Yuklashda xatolik: {getErrorMessage(query.error)}
                </TableCell>
              </TableRow>
            ) : visible.length ? (
              visible.map((row) => <StaffRowView key={row.id} row={row} search={linkSearch} />)
            ) : (
              <TableRow>
                <TableCell
                  colSpan={COLUMNS.length}
                  className="py-10 text-center text-muted-foreground"
                >
                  Hodim topilmadi
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
      <p className="text-[11.5px] text-muted-foreground">
        Bu faollik, ish sifatining bahosi emas.
        {notes.length > 0 && ` ${notes.join('. ')}.`}
      </p>
    </div>
  );
}
