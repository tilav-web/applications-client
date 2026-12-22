import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeftRight, GitCompareArrows, Info, Loader2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ComparisonMap, type MapDistrictValue } from '@/components/comparison/comparison-map';
import {
  buildIndicators,
  buildMethodRows,
  buildSummarySentence,
  CATEGORY_LABEL,
  type CompareEntity,
  type CompareStatsSet,
  ENTITY_LABEL,
  findDistrict,
  formatMoneyShort,
  normName,
  rankOf,
  totalsFor,
} from '@/components/comparison/comparison-utils';
import {
  DistrictsPanel,
  IndicatorsPanel,
  MethodsPanel,
  PeriodHero,
  Segmented,
} from '@/components/comparison/comparison-widgets';
import { PeriodFilterControl } from '@/components/ui/period-filter-control';
import { usePeriodSelection } from '@/hooks/use-period-selection';
import { applicationsApi, criminalCasesApi, detectedCrimesApi } from '@/lib/api';
import { createDefaultWeekSelection, resolveCalendarPeriodParams } from '@/lib/date';
import {
  buildDistrictComparison,
  type CompareCategory,
  type CompareMode,
  computeDelta,
  type DateRange,
  describeRange,
  resolveComparison,
} from '@/lib/period-compare';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';

type PresetKey = 'day' | 'week' | 'month' | 'year';

const PRESETS: ReadonlyArray<{ key: PresetKey; label: string; title: string }> = [
  { key: 'day', label: 'Kun', title: 'Bugun ↔ Kecha' },
  { key: 'week', label: 'Hafta', title: 'Shu hafta ↔ O‘tgan hafta' },
  { key: 'month', label: 'Oy', title: 'Shu oy ↔ O‘tgan oy' },
  { key: 'year', label: 'Yil', title: 'Shu yil ↔ O‘tgan yil' },
];

const B_MODES: ReadonlyArray<{ key: CompareMode; label: string }> = [
  { key: 'previous', label: 'Oldingi davr' },
  { key: 'last_year', label: 'O‘tgan yil shu kunlar' },
  { key: 'custom', label: 'O‘zim tanlayman' },
];

const ENTITIES: ReadonlyArray<{ key: CompareEntity; label: string }> = [
  { key: 'applications', label: 'Arizalar' },
  { key: 'criminal_cases', label: 'Qo‘zg‘atilgan' },
  { key: 'detected_crimes', label: 'Aniqlangan' },
];

const CATEGORIES = (Object.keys(CATEGORY_LABEL) as CompareCategory[]).map((key) => ({
  key,
  label: CATEGORY_LABEL[key],
}));

/** Bitta davr uchun: 3 ta ob'ektning tuman kesimi + arizalar bo'yicha tuman hisoboti. */
function usePeriodStats(range: DateRange | null) {
  const params = useMemo(
    () => (range ? { period: 'custom', startDate: range.startDate, endDate: range.endDate } : null),
    [range],
  );
  const enabled = Boolean(params);
  const opts = { enabled, placeholderData: keepPreviousData, staleTime: 60_000 } as const;
  const app = useQuery({
    queryKey: [...queryKeys.applications.mapStats, params],
    queryFn: () => applicationsApi.getMapStats(params ?? undefined),
    ...opts,
  });
  const cc = useQuery({
    queryKey: [...queryKeys.criminalCases.mapStats, params],
    queryFn: () => criminalCasesApi.getMapStats(params ?? undefined),
    ...opts,
  });
  const dc = useQuery({
    queryKey: [...queryKeys.detectedCrimes.mapStats, params],
    queryFn: () => detectedCrimesApi.getMapStats(params ?? undefined),
    ...opts,
  });
  const report = useQuery({
    queryKey: queryKeys.applications.districtReport(params ?? {}),
    queryFn: () => applicationsApi.getDistrictReport(params ?? undefined),
    ...opts,
  });
  const set: CompareStatsSet = useMemo(
    () => ({ applications: app.data, criminal_cases: cc.data, detected_crimes: dc.data }),
    [app.data, cc.data, dc.data],
  );
  return {
    set,
    report: report.data,
    scoped: app.data?.scopedDistrictNames ?? null,
    isFetching: app.isFetching || cc.isFetching || dc.isFetching || report.isFetching,
  };
}

export function ComparisonPage() {
  const navigate = useNavigate();
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();

  const A = usePeriodSelection({ period: 'month', year: currentYear, month: now.getMonth() });
  const B = usePeriodSelection({
    period: 'month',
    year: now.getMonth() === 0 ? currentYear - 1 : currentYear,
    month: (now.getMonth() + 11) % 12,
  });
  const [mode, setMode] = useState<CompareMode>('previous');
  const [entity, setEntity] = useState<CompareEntity>('applications');
  const [category, setCategory] = useState<CompareCategory>('all');
  const [district, setDistrict] = useState<string | null>(null);

  const comparison = useMemo(
    () =>
      resolveComparison({
        primary: A.range,
        kind: A.period,
        mode,
        customCompare: B.range,
      }),
    [A.range, A.period, mode, B.range],
  );

  const statsA = usePeriodStats(comparison?.primary ?? null);
  const statsB = usePeriodStats(comparison?.compare ?? null);
  const loading = statsA.isFetching || statsB.isFetching;

  // Tez tanlashning faol holati (dashboard'dagi bilan bir xil qoida)
  const currentWeek = useMemo(
    () =>
      resolveCalendarPeriodParams({
        period: 'week',
        selectedYear: currentYear,
        selectedMonth: 0,
        week: createDefaultWeekSelection(),
      }),
    [currentYear],
  );
  const activePreset: PresetKey | null =
    mode !== 'previous'
      ? null
      : A.period === 'today'
        ? 'day'
        : A.period === 'week' &&
            A.range?.startDate === currentWeek.startDate &&
            A.range?.endDate === currentWeek.endDate
          ? 'week'
          : A.period === 'month' &&
              A.controlProps.selectedYear === currentYear &&
              A.controlProps.selectedMonth === now.getMonth()
            ? 'month'
            : A.period === 'year' && A.controlProps.selectedYear === currentYear
              ? 'year'
              : null;

  const { actions: aActions } = A;
  const { actions: bActions } = B;
  const applyPreset = useCallback(
    (p: PresetKey) => {
      setMode('previous');
      if (p === 'day') aActions.setToday();
      else if (p === 'week') aActions.setCurrentWeek();
      else if (p === 'month') aActions.setMonth(currentYear, now.getMonth());
      else aActions.setYear(currentYear);
    },
    [aActions, currentYear, now],
  );

  const swap = useCallback(() => {
    if (!comparison) return;
    const { primary, compare } = comparison;
    aActions.setCustomRange(compare.startDate, compare.endDate);
    bActions.setCustomRange(primary.startDate, primary.endDate);
    setMode('custom');
  }, [comparison, aActions, bActions]);

  // Hudud ro'yxati (tuman hodimi — faqat o'z tumanlari)
  const scoped = statsA.scoped ?? statsB.scoped;
  const districtNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const s of [statsA.set.applications, statsB.set.applications]) {
      for (const d of s?.byDistrict ?? []) names.set(normName(d.name), d.name);
    }
    const all = [...names.values()];
    const allowed = scoped?.length ? new Set(scoped.map(normName)) : null;
    return all
      .filter((n) => !allowed || allowed.has(normName(n)))
      .sort((x, y) => x.localeCompare(y));
  }, [statsA.set.applications, statsB.set.applications, scoped]);

  const scopeLabel = district ?? (scoped?.length === 1 ? scoped[0] : 'Viloyat');

  const totA = totalsFor(statsA.set[entity], category, district);
  const totB = totalsFor(statsB.set[entity], category, district);

  const districtRows = useMemo(
    () =>
      buildDistrictComparison(
        statsA.set[entity]?.byDistrict ?? [],
        statsB.set[entity]?.byDistrict ?? [],
        category,
      ),
    [statsA.set, statsB.set, entity, category],
  );
  const mapValues = useMemo(() => {
    const m = new Map<string, MapDistrictValue>();
    for (const r of districtRows)
      m.set(normName(r.name), { a: r.count.current, b: r.count.previous });
    return m;
  }, [districtRows]);

  const indicators = useMemo(
    () =>
      buildIndicators({
        a: statsA.set,
        b: statsB.set,
        reportA: statsA.report,
        reportB: statsB.report,
        category,
        district,
      }),
    [statsA.set, statsB.set, statsA.report, statsB.report, category, district],
  );
  const methods = useMemo(
    () => buildMethodRows(statsA.report, statsB.report, district),
    [statsA.report, statsB.report, district],
  );

  const summary = useMemo(() => {
    const riser = district
      ? null
      : [...districtRows]
          .filter((r) => r.count.diff > 0)
          .sort((x, y) => y.count.diff - x.count.diff)[0];
    return buildSummarySentence({
      scopeLabel,
      entity,
      count: computeDelta(totA.count, totB.count),
      loss: entity === 'applications' ? computeDelta(totA.loss, totB.loss) : null,
      methods: entity === 'applications' ? methods : [],
      topRiser: riser ? { name: riser.name, diff: riser.count.diff } : null,
    });
  }, [
    district,
    districtRows,
    scopeLabel,
    entity,
    totA.count,
    totB.count,
    totA.loss,
    totB.loss,
    methods,
  ]);

  const heroDetail = (set: CompareStatsSet, loss: number) => {
    if (district) {
      const r = rankOf(set[entity], category, district);
      return r ? `Soni bo‘yicha viloyatda ${r.rank}-o‘rin` : 'Bu davrda yo‘q';
    }
    return entity === 'applications' ? `Zarar: ${formatMoneyShort(loss)} so‘m` : null;
  };

  const openList = useCallback(
    (range: DateRange) => {
      const q = new URLSearchParams({ date_from: range.startDate, date_to: range.endDate });
      const id = district ? findDistrict(statsA.set.applications?.byDistrict, district)?.id : null;
      if (id) q.set('district_id', id);
      navigate(`/applications?${q.toString()}`);
    },
    [district, statsA.set.applications, navigate],
  );

  const caption = `${ENTITY_LABEL[entity]}${category === 'all' ? '' : ` · ${CATEGORY_LABEL[category]}`} · ${scopeLabel}`;

  return (
    <div className="w-full space-y-4 pb-12">
      {/* Boshqaruv qatori */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Segmented
          label="Tez tanlash"
          value={activePreset}
          options={PRESETS}
          onChange={applyPreset}
        />
        <Segmented label="Ko‘rsatkich" value={entity} options={ENTITIES} onChange={setEntity} />
        <Segmented label="Toifa" value={category} options={CATEGORIES} onChange={setCategory} />
        {loading && (
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-label="Yuklanmoqda" />
        )}
        <button
          type="button"
          onClick={swap}
          disabled={!comparison}
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold text-foreground shadow-sm hover:bg-muted disabled:opacity-40 cursor-pointer"
          title="1-davr va 2-davr o‘rnini almashtirish"
        >
          <ArrowLeftRight className="h-4 w-4" />
          O‘rnini almashtirish
        </button>
      </div>

      {!comparison ? (
        <div className="flex items-start gap-2 rounded-2xl bg-warning/10 p-4 text-sm text-warning">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          1-davr “Barchasi” bo‘lsa yoki 2-davr tanlanmagan bo‘lsa solishtirib bo‘lmaydi. Tez
          tanlashdan birini bosing yoki davrni kartadagi tugma orqali tanlang.
        </div>
      ) : (
        <>
          {/* 1-davr | xarita | 2-davr */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-[1fr_1.25fr_1fr]">
            <PeriodHero
              tone="a"
              index={1}
              rangeLabel={describeRange(comparison.primary)}
              value={totA.count}
              caption={caption}
              detail={heroDetail(statsA.set, totA.loss)}
              loading={statsA.isFetching}
              picker={
                <PeriodFilterControl
                  {...A.controlProps}
                  currentYear={currentYear}
                  dateBadgePosition="below"
                />
              }
              action={
                entity === 'applications'
                  ? { label: 'Arizalarni ko‘rish', onClick: () => openList(comparison.primary) }
                  : null
              }
            />

            <section className="order-last flex min-h-[340px] flex-col rounded-3xl bg-card p-3 shadow-sm lg:col-span-2 2xl:order-none 2xl:col-span-1">
              <div className="flex items-center gap-2 px-1 pb-2">
                <GitCompareArrows className="h-4 w-4 text-primary" />
                <select
                  aria-label="Hudud"
                  value={district ?? ''}
                  onChange={(e) => setDistrict(e.target.value || null)}
                  className="h-9 min-w-0 flex-1 cursor-pointer rounded-full border-0 bg-muted px-3 text-sm font-semibold text-foreground"
                >
                  {!(scoped?.length === 1) && <option value="">Butun viloyat</option>}
                  {districtNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <ComparisonMap
                  values={mapValues}
                  selected={district}
                  onSelect={setDistrict}
                  allowedDistrictNames={scoped}
                  entityLabel={ENTITY_LABEL[entity]}
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-1 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-danger/60" />
                  1-davrda ko‘p
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-success/60" />
                  1-davrda kam
                </span>
                <span>Tuman bosilsa tanlanadi, yana bosilsa — butun viloyat</span>
              </div>
            </section>

            <PeriodHero
              tone="b"
              index={2}
              rangeLabel={describeRange(comparison.compare)}
              value={totB.count}
              caption={caption}
              detail={heroDetail(statsB.set, totB.loss)}
              loading={statsB.isFetching}
              picker={
                <div className="space-y-2">
                  <Segmented
                    label="2-davr turi"
                    value={mode}
                    options={B_MODES}
                    onChange={setMode}
                  />
                  {mode === 'custom' && (
                    <PeriodFilterControl
                      {...B.controlProps}
                      currentYear={currentYear}
                      dateBadgePosition="below"
                    />
                  )}
                </div>
              }
              action={
                entity === 'applications'
                  ? { label: 'Arizalarni ko‘rish', onClick: () => openList(comparison.compare) }
                  : null
              }
            />
          </div>

          {comparison.clippedToToday && (
            <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
              <Info className="h-3.5 w-3.5" />
              1-davr hali tugamagan, shuning uchun ikkala davrdan bir xil kunlar soni olindi.
            </p>
          )}

          {/* Xulosa */}
          <section
            className="flex items-start gap-3 rounded-3xl bg-card px-5 py-4 shadow-sm"
            aria-live="polite"
            data-testid="comparison-summary"
          >
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <GitCompareArrows className="h-4 w-4" />
            </span>
            <p className="text-[17px] font-medium leading-snug text-foreground">{summary}</p>
          </section>

          <div className={cn('grid grid-cols-1 gap-4 xl:grid-cols-3')}>
            <IndicatorsPanel rows={indicators} />
            <DistrictsPanel
              rows={districtRows}
              selected={district}
              onSelect={setDistrict}
              entityLabel={ENTITY_LABEL[entity]}
            />
            <MethodsPanel rows={methods} />
          </div>
        </>
      )}
    </div>
  );
}

export default ComparisonPage;
