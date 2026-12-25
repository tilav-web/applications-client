import { formatMinutes, NO_DATA } from '@/lib/staff-activity';
import { cn } from '@/lib/utils';

/** Son yoki "ma'lumot yo'q"; 0 xiraroq — qatorda ish bor joyi ko'rinsin */
export function MetricValue({ value, minutes }: { value: number | null; minutes?: boolean }) {
  if (value === null) return <span className="text-[11px] text-muted-foreground">{NO_DATA}</span>;
  const text = minutes ? formatMinutes(value) : value.toLocaleString('ru-RU');
  return value === 0 ? <span className="text-muted-foreground">{text}</span> : <>{text}</>;
}

export function StatTile({
  label,
  value,
  hint,
  minutes,
}: {
  label: string;
  value: number | null;
  hint?: string;
  minutes?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border/80 bg-card/60 px-3.5 py-3" title={hint}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'mt-0.5 font-bold tabular-nums whitespace-nowrap text-foreground',
          minutes ? 'text-base leading-7' : 'text-lg',
        )}
      >
        <MetricValue value={value} minutes={minutes} />
      </dd>
    </div>
  );
}
