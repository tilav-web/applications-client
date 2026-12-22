import { ArrowRight, ChevronDown } from 'lucide-react';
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
  describeIndicatorDiff,
  formatIndicator,
  type IndicatorRow,
  indicatorTrend,
  type MethodRow,
  normName,
} from './comparison-utils';

/* ---------------------------------- Umumiy --------------------------------- */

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
      className={cn('inline-flex items-center gap-0.5 rounded-full bg-muted p-1', className)}
    >
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          title={o.title}
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            'h-8 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer',
            value === o.key
              ? 'bg-card text-foreground font-semibold shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Panel({
  title,
  legend,
  children,
  className,
}: {
  title: string;
  legend?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-3xl bg-card p-5 shadow-sm min-w-0', className)}>
      <h2 className="text-[17px] font-semibold tracking-tight text-foreground">{title}</h2>
      {legend && <PeriodLegend />}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function PeriodLegend() {
  return (
    <div className="mt-1.5 flex items-center gap-4 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
        1-davr
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm bg-warning" />
        2-davr
      </span>
    </div>
  );
}

/* ------------------------------- Davr kartasi ------------------------------ */

interface PeriodHeroProps {
  tone: 'a' | 'b';
  index: 1 | 2;
  rangeLabel: string;
  value: number;
  caption: string;
  detail: string | null;
  picker: ReactNode;
  action?: { label: string; onClick: () => void } | null;
  loading?: boolean;
}

export const PeriodHero = memo(function PeriodHero({
  tone,
  index,
  rangeLabel,
  value,
  caption,
  detail,
  picker,
  action,
  loading,
}: PeriodHeroProps) {
  const fg = tone === 'a' ? 'text-primary-foreground' : 'text-warning-foreground';
  return (
    <section
      data-testid={`period-hero-${index}`}
      className={cn(
        'relative flex min-h-[300px] flex-col rounded-3xl p-5 shadow-sm min-w-0',
        tone === 'a'
          ? 'bg-gradient-to-br from-primary to-primary/80'
          : 'bg-gradient-to-br from-warning to-warning/80',
        fg,
      )}
    >
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              'inline-flex max-w-full items-center gap-2 self-start rounded-2xl px-4 py-2 text-left text-lg font-bold cursor-pointer transition-colors',
              tone === 'a'
                ? 'bg-primary-foreground/15 hover:bg-primary-foreground/25'
                : 'bg-warning-foreground/15 hover:bg-warning-foreground/25',
            )}
            aria-label={`${index}-davrni tanlash`}
          >
            <span className="truncate">{rangeLabel}</span>
            <ChevronDown className="h-4 w-4 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto max-w-[min(92vw,640px)] p-3">
          <div className="mb-2 text-xs font-semibold text-muted-foreground">{index}-davr</div>
          {picker}
        </PopoverContent>
      </Popover>

      <div
        className={cn(
          'mt-5 text-[88px] leading-none font-extrabold tracking-tighter tabular-nums transition-opacity',
          loading && 'opacity-60',
        )}
      >
        {value.toLocaleString('uz-UZ')}
      </div>
      <p className="mt-4 text-[15px] font-semibold">{caption}</p>
      {detail && <p className="mt-0.5 text-sm font-medium opacity-90">{detail}</p>}

      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className={cn(
            'mt-auto inline-flex items-center gap-1.5 self-start rounded-full px-4 py-2 text-sm font-semibold cursor-pointer transition-colors',
            tone === 'a'
              ? 'bg-primary-foreground/15 hover:bg-primary-foreground/25'
              : 'bg-warning-foreground/15 hover:bg-warning-foreground/25',
          )}
        >
          {action.label}
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </section>
  );
});

/* ------------------------------ Ko'rsatkichlar ----------------------------- */

function Bars({
  value,
  max,
  tone,
  align,
}: {
  value: number;
  max: number;
  tone: 'a' | 'b';
  align: 'left' | 'right';
}) {
  const pct = max > 0 ? Math.max(value > 0 ? 4 : 0, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-500',
          tone === 'a' ? 'bg-primary' : 'bg-warning',
          align === 'left' && 'ml-auto',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export const IndicatorsPanel = memo(function IndicatorsPanel({ rows }: { rows: IndicatorRow[] }) {
  return (
    <Panel title="Ko‘rsatkichlar" legend>
      <div className="space-y-3.5" data-testid="indicators">
        {rows.map((r) => {
          const max = Math.max(r.a, r.b, r.format === 'percent' ? 100 : 0);
          const trend = indicatorTrend(r);
          return (
            <div
              key={r.key}
              className="grid grid-cols-[minmax(64px,auto)_1fr_minmax(120px,1.3fr)_1fr_minmax(64px,auto)] items-center gap-2.5"
            >
              <span className="text-right text-[15px] font-semibold tabular-nums text-foreground">
                {formatIndicator(r.a, r.format)}
              </span>
              <Bars value={r.a} max={max} tone="a" align="left" />
              <div className="text-center leading-tight">
                <div className="text-[13px] font-semibold text-foreground">{r.label}</div>
                <div
                  className={cn(
                    'text-[11.5px]',
                    trend === 'bad'
                      ? 'text-danger'
                      : trend === 'good'
                        ? 'text-success'
                        : 'text-muted-foreground',
                  )}
                  title={
                    r.allCategories ? 'Toifa filtri bu ko‘rsatkichga taʼsir qilmaydi' : undefined
                  }
                >
                  {describeIndicatorDiff(r)}
                </div>
              </div>
              <Bars value={r.b} max={max} tone="b" align="right" />
              <span className="text-[15px] font-semibold tabular-nums text-foreground">
                {formatIndicator(r.b, r.format)}
              </span>
            </div>
          );
        })}
      </div>
    </Panel>
  );
});

/* ------------------------------ Jinoyat usullari ---------------------------- */

export const MethodsPanel = memo(function MethodsPanel({ rows }: { rows: MethodRow[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.a, r.b)));
  return (
    <Panel title="Jinoyat usullari" legend>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Ikkala davrda ham usul ko‘rsatilgan arizalar yo‘q
        </p>
      ) : (
        <div className="space-y-3" data-testid="methods">
          {rows.map((r) => (
            <div
              key={r.id}
              className="grid grid-cols-[28px_1fr_minmax(110px,1.4fr)_1fr_28px] items-center gap-2.5"
            >
              <span className="text-right text-[15px] font-semibold tabular-nums">{r.a}</span>
              <Bars value={r.a} max={max} tone="a" align="left" />
              <span
                className="truncate text-center text-[13px] font-medium text-foreground"
                title={r.name}
              >
                {r.name}
              </span>
              <Bars value={r.b} max={max} tone="b" align="right" />
              <span className="text-[15px] font-semibold tabular-nums">{r.b}</span>
            </div>
          ))}
        </div>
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
    <Panel title={`${entityLabel}: tumanlar kesimida`} legend>
      {data.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Ikkala davrda ham maʼlumot yo‘q
        </p>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%" debounce={80}>
            <BarChart
              data={data}
              margin={{ top: 4, right: 4, left: -22, bottom: 0 }}
              barGap={1}
              barCategoryGap="20%"
              onClick={(s) => {
                const label = (s as { activeLabel?: string } | null)?.activeLabel;
                if (label) onSelect(sel === normName(label) ? null : label);
              }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
              <XAxis
                dataKey="name"
                fontSize={10}
                tickLine={false}
                axisLine={false}
                interval={0}
                angle={-35}
                textAnchor="end"
                height={56}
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
                formatter={(v: unknown, n: unknown) => [
                  `${Number(v) || 0} ta`,
                  n === 'A' ? '1-davr' : '2-davr',
                ]}
              />
              <Bar
                dataKey="A"
                fill="var(--primary)"
                radius={[4, 4, 0, 0]}
                maxBarSize={16}
                cursor="pointer"
              >
                {data.map((d) => (
                  <Cell key={d.name} fillOpacity={!sel || sel === normName(d.name) ? 1 : 0.35} />
                ))}
              </Bar>
              <Bar
                dataKey="B"
                fill="var(--warning)"
                radius={[4, 4, 0, 0]}
                maxBarSize={16}
                cursor="pointer"
              >
                {data.map((d) => (
                  <Cell key={d.name} fillOpacity={!sel || sel === normName(d.name) ? 1 : 0.35} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Movers title="Eng ko‘p o‘sgan" rows={risers} tone="up" onSelect={onSelect} />
        <Movers title="Eng ko‘p kamaygan" rows={fallers} tone="down" onSelect={onSelect} />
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
    <div>
      <div className="mb-1 text-xs font-semibold text-muted-foreground">{title}</div>
      {rows.length === 0 ? (
        <div className="text-xs text-muted-foreground">—</div>
      ) : (
        <ul className="space-y-0.5">
          {rows.map((r) => (
            <li key={r.name}>
              <button
                type="button"
                onClick={() => onSelect(r.name)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1 text-[13px] hover:bg-muted cursor-pointer"
              >
                <span className="truncate text-foreground">{r.name}</span>
                <span
                  className={cn(
                    'shrink-0 font-semibold tabular-nums',
                    tone === 'up' ? 'text-danger' : 'text-success',
                  )}
                >
                  {tone === 'up' ? '+' : '−'}
                  {Math.abs(r.count.diff)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
