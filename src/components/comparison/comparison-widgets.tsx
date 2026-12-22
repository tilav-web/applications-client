import { ArrowRight, ChevronDown, Loader2 } from 'lucide-react';
import { memo, type ReactNode, useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { DistrictComparisonRow } from '@/lib/period-compare';
import { cn } from '@/lib/utils';

import {
  diffShort,
  fmtInt,
  formatIndicator,
  type IndicatorRow,
  indicatorTrend,
  type MethodRow,
  normName,
} from './comparison-utils';

/* ---------------------------------- Umumiy --------------------------------- */

export const SURFACE = 'rounded-2xl bg-card ring-1 ring-foreground/[0.06] shadow-xs';

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T | null;
  options: ReadonlyArray<{ key: T; label: ReactNode; title?: string }>;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex items-center gap-0.5 rounded-full bg-muted p-0.5', className)}
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          title={o.title}
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            'h-8 rounded-full px-3.5 text-[13px] whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 cursor-pointer',
            value === o.key
              ? 'bg-card font-semibold text-foreground shadow-sm ring-1 ring-foreground/[0.06]'
              : 'font-medium text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Dot({ tone }: { tone: 'a' | 'b' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-block h-2 w-2 rounded-full',
        tone === 'a' ? 'bg-primary' : 'bg-muted-foreground/45',
      )}
    />
  );
}

export function Panel({
  title,
  aside,
  children,
  className,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn(SURFACE, 'p-5 min-w-0', className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold tracking-tight text-foreground">{title}</h2>
        {aside}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function PeriodLegend() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <Dot tone="a" />
        1-davr
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Dot tone="b" />
        2-davr
      </span>
    </div>
  );
}

const TREND_CHIP = {
  bad: 'bg-danger/10 text-danger',
  good: 'bg-success/10 text-success',
  same: 'bg-muted text-muted-foreground',
} as const;

/* ------------------------------- Davr kartasi ------------------------------ */

export interface PeriodFact {
  label: string;
  value: string;
}

interface PeriodCardProps {
  tone: 'a' | 'b';
  index: 1 | 2;
  rangeLabel: string;
  value: number;
  caption: string;
  change?: { text: string; trend: 'good' | 'bad' | 'same' } | null;
  facts: PeriodFact[];
  picker: ReactNode;
  action?: { label: string; onClick: () => void } | null;
  loading?: boolean;
}

export const PeriodCard = memo(function PeriodCard({
  tone,
  index,
  rangeLabel,
  value,
  caption,
  change,
  facts,
  picker,
  action,
  loading,
}: PeriodCardProps) {
  return (
    <section
      data-testid={`period-hero-${index}`}
      className={cn(SURFACE, 'relative flex min-h-[340px] min-w-0 flex-col overflow-hidden p-5')}
    >
      {/* Davr rangini bildiruvchi ingichka chiziq */}
      <span
        aria-hidden
        className={cn(
          'absolute inset-x-0 top-0 h-1',
          tone === 'a' ? 'bg-primary' : 'bg-muted-foreground/45',
        )}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
          <Dot tone={tone} />
          {index}-davr
        </span>
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      </div>

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="-ml-2 mt-1 inline-flex max-w-full items-center gap-1.5 self-start rounded-lg px-2 py-1 text-left text-xl font-semibold tracking-tight text-foreground transition-colors hover:bg-muted cursor-pointer"
            aria-label={`${index}-davrni tanlash: ${rangeLabel}`}
          >
            <span className="truncate">{rangeLabel}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto max-w-[min(92vw,640px)] p-3">
          {picker}
        </PopoverContent>
      </Popover>

      <div
        className={cn(
          'mt-6 text-[56px] leading-none font-semibold tracking-tight tabular-nums text-foreground transition-opacity',
          loading && 'opacity-50',
        )}
      >
        {fmtInt(value)}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{caption}</p>
      {change && (
        <span
          className={cn(
            'mt-3 inline-flex items-center self-start rounded-full px-2.5 py-1 text-xs font-semibold',
            TREND_CHIP[change.trend],
          )}
        >
          {change.text}
        </span>
      )}

      <div className="mt-auto pt-5">
        {facts.length > 0 && (
          <dl className="grid grid-cols-2 gap-4 border-t border-border/70 pt-4">
            {facts.map((f) => (
              <div key={f.label} className="min-w-0">
                <dt className="truncate text-xs text-muted-foreground">{f.label}</dt>
                <dd className="mt-0.5 truncate text-[15px] font-semibold tabular-nums text-foreground">
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="group mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary cursor-pointer"
          >
            {action.label}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
      </div>
    </section>
  );
});

/* ------------------------------ Ko'rsatkichlar ----------------------------- */

export const IndicatorsPanel = memo(function IndicatorsPanel({ rows }: { rows: IndicatorRow[] }) {
  return (
    <Panel title="Ko‘rsatkichlar">
      <table className="w-full text-sm" data-testid="indicators">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="pb-2 text-left font-medium">Ko‘rsatkich</th>
            <th className="whitespace-nowrap pb-2 pl-3 text-right font-medium">
              <span className="inline-flex items-center gap-1.5">
                <Dot tone="a" />
                1-davr
              </span>
            </th>
            <th className="whitespace-nowrap pb-2 pl-3 text-right font-medium">
              <span className="inline-flex items-center gap-1.5">
                <Dot tone="b" />
                2-davr
              </span>
            </th>
            <th className="whitespace-nowrap pb-2 pl-3 text-right font-medium">Farq</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const trend = indicatorTrend(r);
            return (
              <tr key={r.key} className="border-t border-border/60">
                <td className="py-2.5 pr-2 text-foreground">
                  {r.label}
                  {r.allCategories && (
                    <span className="sr-only"> (toifa filtri taʼsir qilmaydi)</span>
                  )}
                </td>
                <td className="whitespace-nowrap py-2.5 pl-3 text-right font-semibold tabular-nums text-foreground">
                  {formatIndicator(r.a, r.format)}
                </td>
                <td className="whitespace-nowrap py-2.5 pl-3 text-right tabular-nums text-muted-foreground">
                  {formatIndicator(r.b, r.format)}
                </td>
                <td className="whitespace-nowrap py-2.5 pl-3 text-right">
                  <span
                    className={cn(
                      'inline-flex min-w-12 justify-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
                      TREND_CHIP[trend],
                    )}
                  >
                    {diffShort(r)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted-foreground">
        Qizil — holat yomonlashgan, yashil — yaxshilangan.
      </p>
    </Panel>
  );
});

/* ------------------------------ Jinoyat usullari ---------------------------- */

export const MethodsPanel = memo(function MethodsPanel({ rows }: { rows: MethodRow[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.a, r.b)));
  const w = (v: number) => `${v > 0 ? Math.max(2, (v / max) * 100) : 0}%`;
  return (
    <Panel title="Jinoyat usullari" aside={<PeriodLegend />}>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Ikkala davrda ham usul ko‘rsatilgan arizalar yo‘q
        </p>
      ) : (
        <ul className="space-y-3.5" data-testid="methods">
          {rows.map((r) => (
            <li key={r.id}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-foreground" title={r.name}>
                  {r.name}
                </span>
                <span className="shrink-0 tabular-nums">
                  <span className="font-semibold text-foreground">{fmtInt(r.a)}</span>
                  <span className="text-muted-foreground"> / {fmtInt(r.b)}</span>
                </span>
              </div>
              <div className="mt-1.5 space-y-1">
                <div className="h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: w(r.a) }} />
                </div>
                <div className="h-1.5 rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-muted-foreground/40"
                    style={{ width: w(r.b) }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
});

/* ------------------------------ Tumanlar kesimi ----------------------------- */

export const DistrictsPanel = memo(function DistrictsPanel({
  rows,
  selected,
  onSelect,
  entityLabel,
}: {
  rows: DistrictComparisonRow[];
  selected: string | null;
  onSelect: (name: string | null) => void;
  entityLabel: string;
}) {
  const data = useMemo(
    () =>
      [...rows]
        .filter((r) => r.count.current > 0 || r.count.previous > 0)
        .sort((a, b) => b.count.current + b.count.previous - (a.count.current + a.count.previous))
        .map((r) => ({ name: r.name, A: r.count.current, B: r.count.previous })),
    [rows],
  );
  const sel = selected ? normName(selected) : null;
  const risers = rows.filter((r) => r.count.diff > 0).slice(0, 3);
  const fallers = rows
    .filter((r) => r.count.diff < 0)
    .sort((a, b) => a.count.diff - b.count.diff)
    .slice(0, 3);

  return (
    <Panel title={`${entityLabel}: tumanlar kesimida`} aside={<PeriodLegend />}>
      {data.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Ikkala davrda ham maʼlumot yo‘q
        </p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart
              data={data}
              margin={{ top: 4, right: 0, left: -24, bottom: 0 }}
              barGap={1}
              barCategoryGap="24%"
              onClick={(s) => {
                const label = (s as { activeLabel?: string } | null)?.activeLabel;
                if (label) onSelect(sel === normName(label) ? null : label);
              }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.7} />
              <XAxis
                dataKey="name"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                interval={0}
                angle={-40}
                textAnchor="end"
                height={58}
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
                cursor={{ fill: 'var(--muted)', fillOpacity: 0.6 }}
                contentStyle={{
                  backgroundColor: 'var(--popover)',
                  color: 'var(--popover-foreground)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
                formatter={(v: unknown, n: unknown) => [
                  `${Number(v) || 0} ta`,
                  n === 'A' ? '1-davr' : '2-davr',
                ]}
              />
              <Bar
                dataKey="A"
                fill="var(--primary)"
                radius={[3, 3, 0, 0]}
                maxBarSize={14}
                cursor="pointer"
              >
                {data.map((d) => (
                  <Cell key={d.name} fillOpacity={!sel || sel === normName(d.name) ? 1 : 0.3} />
                ))}
              </Bar>
              <Bar
                dataKey="B"
                fill="var(--muted-foreground)"
                radius={[3, 3, 0, 0]}
                maxBarSize={14}
                cursor="pointer"
              >
                {data.map((d) => (
                  <Cell key={d.name} fillOpacity={!sel || sel === normName(d.name) ? 0.45 : 0.15} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-4 border-t border-border/70 pt-4">
        <Movers title="Ko‘proq bo‘lgan" rows={risers} tone="up" onSelect={onSelect} />
        <Movers title="Kamroq bo‘lgan" rows={fallers} tone="down" onSelect={onSelect} />
      </div>
    </Panel>
  );
});

function Movers({
  title,
  rows,
  tone,
  onSelect,
}: {
  title: string;
  rows: DistrictComparisonRow[];
  tone: 'up' | 'down';
  onSelect: (name: string) => void;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-xs text-muted-foreground">{title}</div>
      {rows.length === 0 ? (
        <div className="text-sm text-muted-foreground">—</div>
      ) : (
        <ul className="-mx-1.5">
          {rows.map((r) => (
            <li key={r.name}>
              <button
                type="button"
                onClick={() => onSelect(r.name)}
                className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-sm hover:bg-muted cursor-pointer"
              >
                <span className="truncate text-foreground">{r.name}</span>
                <span
                  className={cn(
                    'shrink-0 text-xs font-semibold tabular-nums',
                    tone === 'up' ? 'text-danger' : 'text-success',
                  )}
                >
                  {tone === 'up' ? '+' : '−'}
                  {fmtInt(Math.abs(r.count.diff))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
