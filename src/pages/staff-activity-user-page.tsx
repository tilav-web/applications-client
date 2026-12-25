import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { StatTile } from '@/components/staff-activity/metric-value';
import { StaffExportButton } from '@/components/staff-activity/staff-export-button';
import { StaffPeriodFilter } from '@/components/staff-activity/staff-period-filter';
import { StaffResponsibility } from '@/components/staff-activity/staff-responsibility';
import { StaffTimeline } from '@/components/staff-activity/staff-timeline';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { staffActivityApi, type StaffPeriodParams } from '@/lib/api';
import { formatDateTimeDMY } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import {
  formatMinutes,
  NO_DATA,
  periodFromSearch,
  periodSearch,
  SECTION_LABELS,
  TIMELINE_FILTERS,
  trackingNotes,
} from '@/lib/staff-activity';

const StaffActivityCharts = lazy(() =>
  import('@/components/staff-activity/staff-activity-charts').then((m) => ({
    default: m.StaffActivityCharts,
  })),
);

/** Bitta hodim: "shu davrda nima qildi?" */
export function StaffActivityUserPage() {
  const { userId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const period = useMemo(() => periodFromSearch(searchParams), [searchParams]);
  const filter = TIMELINE_FILTERS.find((f) => f.value === searchParams.get('kind'))?.value ?? 'all';
  const [mode, setMode] = useState<'days' | 'hours' | null>(null);

  const query = useQuery({
    queryKey: queryKeys.staffActivity.user(userId, period),
    queryFn: () => staffActivityApi.getUser(userId, period),
    staleTime: 45_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
  const data = query.data;
  // Bir kunlik davrda kunlar grafigi bitta ustun bo'lib qoladi — soatlardan boshlanadi
  const shownMode = mode ?? (data && data.days.length <= 1 ? 'hours' : 'days');
  const notes = data ? trackingNotes(data) : [];
  const maxSection = data?.sections[0]?.minutes ?? 0;

  const setPeriod = (p: StaffPeriodParams) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(periodSearch(p));
        const kind = prev.get('kind');
        if (kind) next.set('kind', kind);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button asChild variant="outline" size="icon" className="h-9 w-9 shrink-0">
            <Link to={`/staff-activity${periodSearch(period)}`} aria-label="Hodimlar ro‘yxatiga">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            {data ? (
              <>
                <h1 className="text-xl font-bold text-foreground">{data.user.name}</h1>
                <p className="text-xs text-muted-foreground">
                  {data.user.role_label} ·{' '}
                  {data.user.last_active_at
                    ? `oxirgi faolligi ${formatDateTimeDMY(data.user.last_active_at)}`
                    : 'hech qachon kirmagan'}
                </p>
              </>
            ) : (
              <h1 className="text-xl font-bold text-foreground">Hodim faoliyati</h1>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StaffPeriodFilter value={period} onChange={setPeriod} />
          <StaffExportButton
            fileName="hodim_faoliyati"
            disabled={!data}
            load={() =>
              staffActivityApi.exportUser(userId, {
                ...period,
                ...(filter === 'all' ? {} : { kind: filter }),
              })
            }
          />
        </div>
      </div>

      {query.isError && !data ? (
        <Card className="p-6 text-center text-xs text-danger">
          Yuklashda xatolik: {getErrorMessage(query.error)}
        </Card>
      ) : !data ? (
        <>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-64 w-full" />
        </>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
            <StatTile label="Faol vaqt" value={data.user.active_minutes} minutes />
            <StatTile label="Kiritgan" value={data.user.created} />
            <StatTile label="O‘zgartirgan" value={data.user.changed} />
            <StatTile label="Holatini o‘zgartirgan" value={data.user.status_changed} />
            <StatTile label="Ko‘rgan" value={data.user.viewed} />
            <StatTile label="Eksport / hujjat" value={data.user.exported} />
            <StatTile label="Import" value={data.user.imported} />
          </dl>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <Card className="gap-4 border-border/80 bg-card/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">Qachon ishlagan</h2>
                <Tabs value={shownMode} onValueChange={(v) => setMode(v as 'days' | 'hours')}>
                  <TabsList aria-label="Kesim">
                    <TabsTrigger value="days" className="h-7 px-2.5 text-xs">
                      Kunlar
                    </TabsTrigger>
                    <TabsTrigger value="hours" className="h-7 px-2.5 text-xs">
                      Soatlar
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
              <Suspense fallback={<Skeleton className="h-52 w-full" />}>
                <StaffActivityCharts days={data.days} hours={data.hours} mode={shownMode} />
              </Suspense>
            </Card>

            <Card className="gap-3 border-border/80 bg-card/60 p-4">
              <h2 className="text-sm font-semibold text-foreground">Vaqt qayerda o‘tgan</h2>
              {data.sections.length ? (
                <ul className="space-y-2.5">
                  {data.sections.map((s) => (
                    <li key={s.section} className="text-xs">
                      <div className="mb-1 flex justify-between gap-2">
                        <span className="text-foreground">
                          {SECTION_LABELS[s.section] ?? SECTION_LABELS.other}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatMinutes(s.minutes)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-chart-1"
                          style={{ width: `${Math.max(2, (s.minutes / maxSection) * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {data.user.active_minutes === null
                    ? `Bu davr uchun ${NO_DATA}`
                    : 'Bu davrda faol vaqt yo‘q'}
                </p>
              )}
            </Card>
          </div>
          {notes.length > 0 && (
            <p className="text-[11.5px] text-muted-foreground">{notes.join('. ')}.</p>
          )}

          <StaffResponsibility userId={userId} period={period} />

          <Card className="gap-3 border-border/80 bg-card/60 p-4">
            <h2 className="text-sm font-semibold text-foreground">Nima qilgan</h2>
            <StaffTimeline
              userId={userId}
              period={period}
              filter={filter}
              onFilterChange={(v) =>
                setSearchParams(
                  (prev) => {
                    const next = new URLSearchParams(prev);
                    if (v === 'all') next.delete('kind');
                    else next.set('kind', v);
                    return next;
                  },
                  { replace: true },
                )
              }
            />
          </Card>
        </>
      )}
    </div>
  );
}
