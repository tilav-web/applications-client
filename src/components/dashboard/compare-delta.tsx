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
  return good ? 'text-success' : 'text-danger';
}

function deltaChipClass(delta: Delta, positiveIsGood = false): string {
  if (delta.direction === 'same') return 'bg-muted text-muted-foreground border-border';
  const good = delta.direction === 'up' ? positiveIsGood : !positiveIsGood;
  return good
    ? 'bg-success/12 text-success border-success/30'
    : 'bg-danger/12 text-danger border-danger/30';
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
