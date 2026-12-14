import {
  FileText,
  GitCompareArrows,
  Loader2,
  Radar,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { CompareDelta } from '@/components/dashboard/compare-delta';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  buildDistrictComparison,
  type CompareCategory,
  computeDelta,
  type DistrictLike,
  sumDistricts,
} from '@/lib/period-compare';
import { cn } from '@/lib/utils';

export type CompareEntity = 'applications' | 'criminal_cases' | 'detected_crimes';

export interface CompareEntityStats {
  byDistrict: readonly DistrictLike[];
  unassignedCount?: number;
  total?: number;
  totalDamage?: number;
}

export type CompareStatsSet = Partial<Record<CompareEntity, CompareEntityStats | undefined>>;

const ENTITIES: Array<{
  key: CompareEntity;
  label: string;
  icon: typeof FileText;
  accent: string;
}> = [
  { key: 'applications', label: 'Arizalar', icon: FileText, accent: 'text-primary' },
  {
    key: 'criminal_cases',
    label: 'Qo‘zg‘atilgan jinoyatlar',
    icon: Scale,
    accent: 'text-amber-600 dark:text-amber-400',
  },
  {
    key: 'detected_crimes',
    label: 'Aniqlangan jinoyatlar',
    icon: Radar,
    accent: 'text-rose-600 dark:text-rose-400',
  },
];

const CATEGORIES: Array<{ key: CompareCategory; label: string }> = [
  { key: 'all', label: 'Barchasi' },
  { key: 'fraud', label: 'Firibgarlik' },
  { key: 'theft', label: 'O‘g‘rilik' },
  { key: 'other', label: 'Boshqa' },
];

const formatMoney = (v: number) =>
  `${new Intl.NumberFormat('uz-UZ', { notation: v >= 1e6 ? 'compact' : 'standard' }).format(Math.round(v))} so‘m`;

const normName = (n: string) =>
  n
    .toLowerCase()
    .replace(/['`‘’ʻʼ]/g, '')
    .trim();

function totalsFor(
  stats: CompareEntityStats | undefined,
  category: CompareCategory,
  district: string | null,
): { count: number; loss: number } {
  if (!stats) return { count: 0, loss: 0 };
  if (district) {
    const d = stats.byDistrict.find((x) => normName(x.name) === normName(district));
    return d ? sumDistricts([d], category) : { count: 0, loss: 0 };
  }
  const sum = sumDistricts(stats.byDistrict, category, stats.unassignedCount ?? 0);
  if (category === 'all') {
    return {
      count: typeof stats.total === 'number' ? stats.total : sum.count,
      loss: typeof stats.totalDamage === 'number' ? stats.totalDamage : sum.loss,
    };
  }
  return sum;
}

interface Props {
  primary: CompareStatsSet;
  compare: CompareStatsSet;
  primaryLabel: string;
  compareLabel: string;
  activeEntity: CompareEntity;
  onEntityChange: (entity: CompareEntity) => void;
  selectedDistrictName: string | null;
  onDistrictSelect?: (name: string | null) => void;
  isLoading?: boolean;
  /** A davri bugungacha qisqartirilganda izoh */
  note?: string | null;
}

export default function PeriodComparisonPanel({
  primary,
  compare,
  primaryLabel,
  compareLabel,
  activeEntity,
  onEntityChange,
  selectedDistrictName,
  onDistrictSelect,
  isLoading,
  note,
}: Props) {
  const [category, setCategory] = useState<CompareCategory>('all');

  const rows = useMemo(
    () =>
      buildDistrictComparison(
        primary[activeEntity]?.byDistrict ?? [],
        compare[activeEntity]?.byDistrict ?? [],
        category,
      ),
    [primary, compare, activeEntity, category],
  );

  const chartData = useMemo(
    () =>
      [...rows]
        .sort((a, b) => b.count.current + b.count.previous - (a.count.current + a.count.previous))
        .map((r) => ({ name: r.name, A: r.count.current, B: r.count.previous, delta: r.count })),
    [rows],
  );

  const risers = rows.filter((r) => r.count.diff > 0).slice(0, 3);
  const fallers = rows
    .filter((r) => r.count.diff < 0)
    .sort((a, b) => a.count.diff - b.count.diff)
    .slice(0, 3);

  const activeEntityLabel = ENTITIES.find((e) => e.key === activeEntity)?.label ?? '';

  return (
    <Card
      className="border-primary/25 bg-card/70 shadow-sm overflow-hidden"
      data-testid="period-comparison-panel"
    >
      <CardHeader className="p-4 pb-3 border-b border-border/40 bg-primary/[0.03]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-primary" />
            <span>Davrlarni solishtirish</span>
            {selectedDistrictName && (
              <button
                type="button"
                onClick={() => onDistrictSelect?.(null)}
                className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                title="Viloyat bo‘yicha ko‘rish"
              >
                {selectedDistrictName} ✕
              </button>
            )}
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2 py-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
              <span className="text-muted-foreground">Joriy:</span>
              <span className="font-mono font-semibold">{primaryLabel}</span>
            </span>
            <span className="text-muted-foreground">vs</span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2 py-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-muted-foreground/45" />
              <span className="text-muted-foreground">Solishtirish:</span>
              <span className="font-mono font-semibold">{compareLabel}</span>
            </span>
          </div>
        </div>
        {note && <p className="mt-1.5 text-[11px] text-muted-foreground">{note}</p>}
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        {/* Toifa filtri */}
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-border/80 bg-muted/30 p-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={cn(
                'rounded-lg px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                category === c.key
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/70',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* KPI kartalari */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ENTITIES.map((e) => {
            const a = totalsFor(primary[e.key], category, selectedDistrictName);
            const b = totalsFor(compare[e.key], category, selectedDistrictName);
            const countDelta = computeDelta(a.count, b.count);
            const lossDelta = computeDelta(a.loss, b.loss);
            const Icon = e.icon;
            const active = activeEntity === e.key;
            return (
              <button
                key={e.key}
                type="button"
                onClick={() => onEntityChange(e.key)}
                className={cn(
                  'text-left rounded-xl border p-3.5 transition-all cursor-pointer',
                  active
                    ? 'border-primary/50 bg-primary/[0.06] ring-1 ring-primary/30'
                    : 'border-border/70 bg-background/40 hover:border-primary/30 hover:bg-muted/30',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                    <Icon className={cn('h-3.5 w-3.5', e.accent)} />
                    {e.label}
                  </span>
                  <CompareDelta delta={countDelta} />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold font-mono text-foreground">
                    {a.count.toLocaleString('uz-UZ')}
                  </span>
                  <span className="text-xs text-muted-foreground font-mono">
                    ← {b.count.toLocaleString('uz-UZ')}
                  </span>
                  <CompareDelta
                    variant="text"
                    showDiff
                    delta={countDelta}
                    className="text-[11px] ml-auto"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/40 pt-2 text-[11px]">
                  <span className="text-muted-foreground">Zarar:</span>
                  <span className="flex items-center gap-1.5">
                    <span className="font-mono font-semibold text-foreground">
                      {formatMoney(a.loss)}
                    </span>
                    <CompareDelta variant="text" delta={lossDelta} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Tumanlar kesimi */}
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
          <div className="xl:col-span-3 rounded-xl border border-border/60 bg-background/30 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold">{activeEntityLabel}: tumanlar kesimida</span>
              <span className="text-muted-foreground">Ustunni bosib tumanni tanlang</span>
            </div>
            {chartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-muted-foreground">
                Ikkala davrda ham ma‘lumot yo‘q
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                  <BarChart
                    data={chartData}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                    barGap={2}
                    barCategoryGap="22%"
                    onClick={(state) => {
                      const label = (state as { activeLabel?: string } | null)?.activeLabel;
                      if (label && onDistrictSelect) {
                        onDistrictSelect(
                          selectedDistrictName && normName(selectedDistrictName) === normName(label)
                            ? null
                            : label,
                        );
                      }
                    }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--border)"
                      strokeOpacity={0.6}
                    />
                    <XAxis
                      dataKey="name"
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      interval={0}
                      angle={-35}
                      textAnchor="end"
                      height={64}
                      tick={{ fill: 'var(--muted-foreground)' }}
                    />
                    <YAxis
                      fontSize={10}
                      tickLine={false}
                      axisLine={false}
                      allowDecimals={false}
                      tick={{ fill: 'var(--muted-foreground)' }}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--muted)', fillOpacity: 0.5 }}
                      contentStyle={{
                        backgroundColor: 'var(--popover)',
                        color: 'var(--popover-foreground)',
                        border: '1px solid var(--border)',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                      }}
                      formatter={(value: unknown, name: unknown) => [
                        `${Number(value) || 0} ta`,
                        name === 'A' ? `Joriy (${primaryLabel})` : `Solishtirish (${compareLabel})`,
                      ]}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="square"
                      wrapperStyle={{ paddingBottom: '6px', fontSize: '11px' }}
                      formatter={(value) => (value === 'A' ? 'Joriy davr' : 'Solishtirish davri')}
                    />
                    <Bar
                      dataKey="B"
                      fill="var(--muted-foreground)"
                      fillOpacity={0.45}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                      cursor="pointer"
                    />
                    <Bar
                      dataKey="A"
                      fill="var(--primary)"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                      cursor="pointer"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <MoversList
              title="Eng ko‘p o‘sgan"
              icon={<TrendingUp className="h-3.5 w-3.5 text-rose-500" />}
              rows={risers}
              onSelect={onDistrictSelect}
              empty="O‘sish kuzatilmadi"
            />
            <MoversList
              title="Eng ko‘p kamaygan"
              icon={<TrendingDown className="h-3.5 w-3.5 text-emerald-500" />}
              rows={fallers}
              onSelect={onDistrictSelect}
              empty="Kamayish kuzatilmadi"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function MoversList({
  title,
  icon,
  rows,
  onSelect,
  empty,
}: {
  title: string;
  icon: ReactNode;
  rows: ReturnType<typeof buildDistrictComparison>;
  onSelect?: (name: string | null) => void;
  empty: string;
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-background/30 p-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
        {icon}
        {title}
      </div>
      {rows.length === 0 ? (
        <div className="text-[11px] text-muted-foreground">{empty}</div>
      ) : (
        <ul className="space-y-1">
          {rows.map((r) => (
            <li key={r.name}>
              <button
                type="button"
                onClick={() => onSelect?.(r.name)}
                className="w-full flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-[11px] hover:bg-muted/60 cursor-pointer"
              >
                <span className="truncate text-foreground">{r.name}</span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-muted-foreground">
                    {r.count.previous} → {r.count.current}
                  </span>
                  <CompareDelta delta={r.count} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
