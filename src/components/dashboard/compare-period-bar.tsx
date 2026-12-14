import { ArrowLeftRight, CalendarDays, GitCompareArrows, Info, X } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { PeriodFilterControl } from '@/components/ui/period-filter-control';
import { type CompareMode, describeRange, type ResolvedComparison } from '@/lib/period-compare';
import { cn } from '@/lib/utils';

export type ComparePresetKey = 'day' | 'week' | 'month' | 'year';

const PRESETS: Array<{ key: ComparePresetKey; a: string; b: string }> = [
  { key: 'day', a: 'Bugun', b: 'Kecha' },
  { key: 'week', a: 'Shu hafta', b: 'O‘tgan hafta' },
  { key: 'month', a: 'Shu oy', b: 'O‘tgan oy' },
  { key: 'year', a: 'Shu yil', b: 'O‘tgan yil' },
];

const B_MODES: Array<{ key: CompareMode; label: string }> = [
  { key: 'previous', label: 'Oldingi davr' },
  { key: 'last_year', label: 'O‘tgan yil shu kunlar' },
  { key: 'custom', label: 'O‘zim tanlayman' },
];

interface Props {
  /** 1-davr tanlagichi (sahifaning asosiy davr filtri bilan bir xil holat) */
  primaryControl: ReactNode;
  compareControlProps: ComponentProps<typeof PeriodFilterControl>;
  mode: CompareMode;
  onModeChange: (mode: CompareMode) => void;
  activePreset: ComparePresetKey | null;
  onPreset: (preset: ComparePresetKey) => void;
  comparison: ResolvedComparison | null;
  primaryIsAll: boolean;
  onClose: () => void;
}

export function ComparePeriodBar({
  primaryControl,
  compareControlProps,
  mode,
  onModeChange,
  activePreset,
  onPreset,
  comparison,
  primaryIsAll,
  onClose,
}: Props) {
  return (
    <section
      className="rounded-2xl border border-primary/30 bg-card/80 shadow-sm overflow-hidden"
      data-testid="compare-bar"
    >
      {/* Sarlavha + tez tanlash */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/50 bg-primary/[0.05] px-4 py-2.5">
        <span className="flex items-center gap-2 text-sm font-bold text-foreground">
          <GitCompareArrows className="h-4 w-4 text-primary" />
          Davrlarni solishtirish
        </span>
        <span className="text-xs text-muted-foreground">Tez tanlash:</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => onPreset(p.key)}
              aria-pressed={activePreset === p.key}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer',
                activePreset === p.key
                  ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                  : 'border-border bg-background/70 text-foreground hover:border-primary/50 hover:bg-primary/10',
              )}
            >
              {p.a}
              <ArrowLeftRight className="h-3 w-3 opacity-70" />
              {p.b}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
          Yopish
        </button>
      </div>

      {/* 1-davr ⇄ 2-davr */}
      <div className="grid grid-cols-1 min-[1680px]:grid-cols-[1fr_auto_1fr] items-stretch gap-3 p-3">
        <PeriodCard
          index={1}
          title="1-davr"
          subtitle="asosiy davr"
          tone="primary"
          label={
            comparison ? describeRange(comparison.primary) : primaryIsAll ? 'Barcha davr' : '—'
          }
        >
          {primaryControl}
        </PeriodCard>

        <div className="hidden min-[1680px]:flex items-center justify-center">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background text-[11px] font-bold text-muted-foreground shadow-sm">
            vs
          </span>
        </div>

        <PeriodCard
          index={2}
          title="2-davr"
          subtitle="u bilan solishtiriladi"
          tone="muted"
          label={comparison ? describeRange(comparison.compare) : '—'}
        >
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-background/60 p-0.5">
            {B_MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => onModeChange(m.key)}
                aria-pressed={mode === m.key}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  mode === m.key
                    ? 'bg-foreground text-background shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          {mode === 'custom' && (
            <div className="mt-2">
              <PeriodFilterControl {...compareControlProps} dateBadgePosition="below" />
            </div>
          )}
        </PeriodCard>
      </div>

      {(primaryIsAll || comparison?.clippedToToday) && (
        <div
          className={cn(
            'flex items-start gap-2 border-t border-border/50 px-4 py-2 text-[11px]',
            primaryIsAll
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'text-muted-foreground',
          )}
        >
          <Info className="h-3.5 w-3.5 mt-px shrink-0" />
          {primaryIsAll
            ? '1-davr “Barchasi” bo‘lsa solishtirib bo‘lmaydi. Yuqoridagi tez tanlash tugmalaridan birini bosing yoki 1-davr uchun kun, hafta, oy yoki yil tanlang.'
            : 'Joriy davr hali tugamagan, shuning uchun adolatli bo‘lishi uchun ikkala davrdan ham bir xil kunlar soni olindi.'}
        </div>
      )}
    </section>
  );
}

function PeriodCard({
  index,
  title,
  subtitle,
  tone,
  label,
  children,
}: {
  index: number;
  title: string;
  subtitle: string;
  tone: 'primary' | 'muted';
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border p-3 min-w-0',
        tone === 'primary' ? 'border-primary/40 bg-primary/[0.04]' : 'border-border bg-muted/20',
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        <span
          className={cn(
            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold',
            tone === 'primary'
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted-foreground/60 text-background',
          )}
        >
          {index}
        </span>
        <div className="min-w-0">
          <div className="text-xs font-bold leading-tight">
            {title} <span className="font-normal text-muted-foreground">— {subtitle}</span>
          </div>
          <div className="flex items-center gap-1 text-sm font-extrabold text-foreground truncate">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            {label}
          </div>
        </div>
      </div>
      <div className="max-w-full overflow-x-auto">{children}</div>
    </div>
  );
}
