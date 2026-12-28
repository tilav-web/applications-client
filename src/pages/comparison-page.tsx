import { ArrowLeftRight, Info, Loader2 } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import { ComparisonMap, type MapDistrictValue } from '@/components/comparison/comparison-map';
import {
  buildCaseIndicators,
  buildIndicators,
  buildMethodRows,
  buildSummarySentence,
  caseReportRowFor,
  CATEGORY_LABEL,
  type CompareEntity,
  type CompareStatsSet,
  ENTITY_LABEL,
  findDistrict,
  fmtInt,
  formatMoneyShort,
  normName,
  percentWords,
  rankOf,
  reportRowFor,
  totalsFor,
} from '@/components/comparison/comparison-utils';
import {
  DistrictsPanel,
  IndicatorsPanel,
  MethodsPanel,
  PeriodCard,
  type PeriodFact,
  Segmented,
  SURFACE,
} from '@/components/comparison/comparison-widgets';
import { PeriodFilterControl } from '@/components/ui/period-filter-control';
import { usePeriodSelection } from '@/hooks/use-period-selection';
import { useCriminalCaseReport, usePeriodStats } from '@/hooks/use-period-stats';
import { useUrlParam } from '@/hooks/use-url-param';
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
import { oneOf } from '@/lib/url-parsers';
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

export function ComparisonPage() {
  const navigate = useNavigate();
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();

  const A = usePeriodSelection({ period: 'month', year: currentYear, month: now.getMonth() });
  const B = usePeriodSelection({
    prefix: 'b_',
    period: 'month',
    year: now.getMonth() === 0 ? currentYear - 1 : currentYear,
    month: (now.getMonth() + 11) % 12,
  });
  const [mode, setMode] = useUrlParam<CompareMode>('mode', 'previous', {
    parse: oneOf<CompareMode>('previous', 'last_year', 'custom'),
  });
  const [entity, setEntity] = useUrlParam<CompareEntity>('entity', 'applications', {
    parse: oneOf<CompareEntity>('applications', 'criminal_cases', 'detected_crimes'),
  });
  const [category, setCategory] = useUrlParam<CompareCategory>('category', 'all', {
    parse: oneOf(...(Object.keys(CATEGORY_LABEL) as CompareCategory[])),
  });
  const [districtParam, setDistrictParam] = useUrlParam('district', '');
  const district = districtParam || null;
  const setDistrict = useCallback(
    (name: string | null) => setDistrictParam(name ?? ''),
    [setDistrictParam],
  );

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
  const isCases = entity === 'criminal_cases';
  const caseReportA = useCriminalCaseReport(comparison?.primary ?? null, isCases);
  const caseReportB = useCriminalCaseReport(comparison?.compare ?? null, isCases);
  const loading =
    statsA.isFetching || statsB.isFetching || caseReportA.isFetching || caseReportB.isFetching;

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
    [aActions, currentYear, now, setMode],
  );

  const swap = useCallback(() => {
    if (!comparison) return;
    const { primary, compare } = comparison;
    aActions.setCustomRange(compare.startDate, compare.endDate);
    bActions.setCustomRange(primary.startDate, primary.endDate);
    setMode('custom');
  }, [comparison, aActions, bActions, setMode]);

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
      m.set(normName(r.name), { name: r.name, a: r.count.current, b: r.count.previous });
    return m;
  }, [districtRows]);

  const indicators = useMemo(
    () =>
      isCases
        ? buildCaseIndicators({
            a: statsA.set,
            b: statsB.set,
            reportA: caseReportA.data,
            reportB: caseReportB.data,
            category,
            district,
          })
        : buildIndicators({
            a: statsA.set,
            b: statsB.set,
            reportA: statsA.report,
            reportB: statsB.report,
            category,
            district,
          }),
    [
      isCases,
      statsA.set,
      statsB.set,
      statsA.report,
      statsB.report,
      caseReportA.data,
      caseReportB.data,
      category,
      district,
    ],
  );
  const methods = useMemo(
    () =>
      isCases
        ? buildMethodRows(caseReportA.data, caseReportB.data, district)
        : buildMethodRows(statsA.report, statsB.report, district),
    [isCases, statsA.report, statsB.report, caseReportA.data, caseReportB.data, district],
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
      loss: entity === 'detected_crimes' ? null : computeDelta(totA.loss, totB.loss),
      methods: entity === 'detected_crimes' ? [] : methods,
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

  const factsFor = (
    set: CompareStatsSet,
    report: typeof statsA.report,
    caseReport: typeof caseReportA.data,
    loss: number,
  ): PeriodFact[] => {
    const facts: PeriodFact[] = [];
    if (entity !== 'detected_crimes')
      facts.push({ label: 'Zarar', value: `${formatMoneyShort(loss)} so‘m` });
    if (district) {
      const r = rankOf(set[entity], category, district);
      facts.push({ label: 'Viloyatdagi o‘rni', value: r ? `${r.rank}-o‘rin` : '—' });
    } else if (isCases) {
      const row = caseReportRowFor(caseReport, null);
      if (row) facts.push({ label: 'Fosh etilgan', value: `${Math.round(row.solvedRate)}%` });
    } else {
      const row = reportRowFor(report, null);
      if (row) facts.push({ label: 'Hal qilingan', value: `${Math.round(row.resolutionRate)}%` });
    }
    return facts;
  };

  const countDelta = computeDelta(totA.count, totB.count);
  const change =
    countDelta.direction === 'same'
      ? { text: '2-davr bilan teng', trend: 'same' as const }
      : {
          text: `2-davrdan ${fmtInt(Math.abs(countDelta.diff))} ta ${countDelta.direction === 'up' ? 'ko‘p' : 'kam'} · ${percentWords(countDelta)}`,
          trend:
            (countDelta.direction === 'up') === (entity !== 'detected_crimes')
              ? ('bad' as const)
              : ('good' as const),
        };

  const openList = useCallback(
    (range: DateRange) => {
      const q = new URLSearchParams({ date_from: range.startDate, date_to: range.endDate });
      const id = district ? findDistrict(statsA.set.applications?.byDistrict, district)?.id : null;
      if (id) q.set('district_id', id);
      navigate(`${isCases ? '/criminal-cases' : '/applications'}?${q.toString()}`);
    },
    [district, statsA.set.applications, navigate, isCases],
  );

  const listLabel = isCases
    ? 'Jinoyat ishlarini ko‘rish'
    : entity === 'applications'
      ? 'Arizalarni ko‘rish'
      : null;

  const caption = `${ENTITY_LABEL[entity]}${category === 'all' ? '' : ` · ${CATEGORY_LABEL[category]}`} · ${scopeLabel}`;

  return (
    <div className="w-full space-y-4 pb-12">
      {/* Boshqaruv qatori */}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label="Tez tanlash"
          value={activePreset}
          options={PRESETS}
          onChange={applyPreset}
        />
        <Segmented label="Ko‘rsatkich" value={entity} options={ENTITIES} onChange={setEntity} />
        <Segmented label="Toifa" value={category} options={CATEGORIES} onChange={setCategory} />
        {loading && (
          <Loader2
            className="h-4 w-4 animate-spin text-muted-foreground"
            aria-label="Yuklanmoqda"
          />
        )}
        <button
          type="button"
          onClick={swap}
          disabled={!comparison}
          className="ml-auto inline-flex h-9 items-center gap-2 rounded-full bg-card px-4 text-[13px] font-medium text-foreground ring-1 ring-foreground/[0.08] shadow-xs transition-colors hover:bg-muted disabled:opacity-40 cursor-pointer"
          title="1-davr va 2-davr o‘rnini almashtirish"
        >
          <ArrowLeftRight className="h-4 w-4 text-muted-foreground" />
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
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-[1fr_1.35fr_1fr]">
            <PeriodCard
              tone="a"
              index={1}
              rangeLabel={describeRange(comparison.primary)}
              value={totA.count}
              caption={caption}
              change={change}
              facts={factsFor(statsA.set, statsA.report, caseReportA.data, totA.loss)}
              loading={statsA.isFetching}
              picker={
                <PeriodFilterControl
                  {...A.controlProps}
                  currentYear={currentYear}
                  dateBadgePosition="below"
                />
              }
              action={
                listLabel ? { label: listLabel, onClick: () => openList(comparison.primary) } : null
              }
            />

            <section
              className={cn(
                SURFACE,
                'relative order-last min-h-[340px] overflow-hidden lg:col-span-2 2xl:order-none 2xl:col-span-1',
              )}
            >
              <ComparisonMap
                values={mapValues}
                selected={district}
                onSelect={setDistrict}
                allowedDistrictNames={scoped}
                entityLabel={ENTITY_LABEL[entity]}
              />
              <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2">
                <select
                  aria-label="Hudud"
                  value={district ?? ''}
                  onChange={(e) => setDistrict(e.target.value || null)}
                  className="pointer-events-auto h-9 max-w-[55%] cursor-pointer rounded-full border-0 bg-card/95 pl-3.5 pr-8 text-[13px] font-semibold text-foreground shadow-sm ring-1 ring-foreground/[0.08] backdrop-blur"
                >
                  {!(scoped?.length === 1) && <option value="">Butun viloyat</option>}
                  {districtNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-3 rounded-full bg-card/95 px-3 py-1.5 text-xs text-muted-foreground shadow-sm ring-1 ring-foreground/[0.08] backdrop-blur">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-danger/50" />
                    Ko‘paygan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-success/50" />
                    Kamaygan
                  </span>
                </div>
              </div>
            </section>

            <PeriodCard
              tone="b"
              index={2}
              rangeLabel={describeRange(comparison.compare)}
              value={totB.count}
              caption={caption}
              facts={factsFor(statsB.set, statsB.report, caseReportB.data, totB.loss)}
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
                listLabel ? { label: listLabel, onClick: () => openList(comparison.compare) } : null
              }
            />
          </div>

          {/* Xulosa */}
          <section
            className={cn(SURFACE, 'px-5 py-4')}
            aria-live="polite"
            data-testid="comparison-summary"
          >
            <div className="text-xs font-medium text-muted-foreground">Xulosa</div>
            <p className="mt-1 text-[15px] leading-relaxed text-foreground">{summary}</p>
            {comparison.clippedToToday && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Info className="h-3.5 w-3.5" />
                1-davr hali tugamagan, shuning uchun ikkala davrdan bir xil kunlar soni olindi.
              </p>
            )}
          </section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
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
