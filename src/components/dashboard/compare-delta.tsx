import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

import { type Delta, formatPercent } from '@/lib/period-compare';
import { cn } from '@/lib/utils';

/**
 * O'zgarish belgisi. Jinoyat/ariza soni uchun o'sish — salbiy (qizil), kamayish — ijobiy (yashil).
 * `positiveIsGood` — masalan, hal qilinganlar uchun teskari rang.
 */
function deltaToneClass(delta: Delta, positiveIsGood = false): string {
  if (delta.direction === 'same') return 'text-muted-foreground';
  const good = delta.direction === 'up' ? positiveIsGood : !positiveIsGood;
  return good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400';
}

function deltaChipClass(delta: Delta, positiveIsGood = false): string {
  if (delta.direction === 'same') return 'bg-muted text-muted-foreground border-border';
  const good = delta.direction === 'up' ? positiveIsGood : !positiveIsGood;
  return good
    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30';
}

export function CompareDelta({
  delta,
  positiveIsGood = false,
  showDiff = false,
  variant = 'chip',
  className,
}: {
  delta: Delta;
  positiveIsGood?: boolean;
  showDiff?: boolean;
  variant?: 'chip' | 'text';
  className?: string;
}) {
  const Icon =
    delta.direction === 'up' ? ArrowUpRight : delta.direction === 'down' ? ArrowDownRight : Minus;
  const diffText =
    delta.diff > 0 ? `+${delta.diff}` : delta.diff < 0 ? `−${Math.abs(delta.diff)}` : '0';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 font-mono font-bold whitespace-nowrap',
        variant === 'chip'
          ? cn(
              'rounded-full border px-1.5 py-px text-[10px]',
              deltaChipClass(delta, positiveIsGood),
            )
          : deltaToneClass(delta, positiveIsGood),
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      {showDiff && <span>{diffText}</span>}
      <span>{showDiff ? `(${formatPercent(delta)})` : formatPercent(delta)}</span>
    </span>
  );
}
