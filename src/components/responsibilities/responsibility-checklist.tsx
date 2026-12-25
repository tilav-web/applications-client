import { Lock, Search } from 'lucide-react';
import { memo, useMemo, useState } from 'react';

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface ChecklistOption {
  id: string;
  label: string;
  group: string;
}

interface Props {
  title: string;
  options: readonly ChecklistOption[];
  selected: ReadonlySet<string>;
  /** Admin belgilagan — qulf belgisi bilan ko'rinadi */
  locked: ReadonlySet<string>;
  loading?: boolean;
  onChange: (ids: string[], checked: boolean) => void;
}

/** Qidiruvli, guruh bo'yicha birdan belgilanadigan ro'yxat (usullar va moddalar) */
export const ResponsibilityChecklist = memo(function ResponsibilityChecklist({
  title,
  options,
  selected,
  locked,
  loading,
  onChange,
}: Props) {
  const [search, setSearch] = useState('');
  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, ChecklistOption[]>();
    for (const o of options) {
      if (q && !`${o.label} ${o.group}`.toLowerCase().includes(q)) continue;
      const list = map.get(o.group);
      if (list) list.push(o);
      else map.set(o.group, [o]);
    }
    return [...map];
  }, [options, search]);

  return (
    <fieldset className="min-w-0 rounded-lg border border-border/70 bg-background/60">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-center gap-2 border-b border-border/60 px-2.5 py-1.5">
        <span className="shrink-0 text-xs font-semibold text-foreground">{title}</span>
        <span
          className={cn(
            'shrink-0 rounded-full px-1.5 text-[10.5px] font-semibold tabular-nums',
            selected.size ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
          )}
        >
          {selected.size}
        </span>
        <div className="relative ml-auto w-full max-w-44">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label={`${title}: qidirish`}
            placeholder="Qidirish…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-7 pl-7 text-xs"
          />
        </div>
      </div>
      <div className="max-h-60 space-y-2 overflow-y-auto p-2">
        {groups.map(([group, items]) => {
          const ids = items.map((o) => o.id);
          const all = ids.every((id) => selected.has(id));
          return (
            <div
              key={group}
              className="[content-visibility:auto] [contain-intrinsic-size:auto_120px]"
            >
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="truncate text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {group}
                </span>
                {ids.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onChange(ids, !all)}
                    className="shrink-0 cursor-pointer text-[11px] font-medium text-primary hover:underline"
                  >
                    {all ? 'Belgini olib tashlash' : 'Hammasini belgilash'}
                  </button>
                )}
              </div>
              {items.map((o) => (
                <label
                  key={o.id}
                  title={o.label}
                  className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs text-foreground hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(o.id)}
                    onChange={(e) => onChange([o.id], e.target.checked)}
                    className="h-3.5 w-3.5 shrink-0 accent-primary"
                  />
                  <span className="truncate">{o.label}</span>
                  {locked.has(o.id) && <AdminMark />}
                </label>
              ))}
            </div>
          );
        })}
        {!groups.length && (
          <p className="py-4 text-center text-xs text-muted-foreground">
            {loading ? 'Yuklanmoqda…' : 'Topilmadi'}
          </p>
        )}
      </div>
    </fieldset>
  );
});

export function AdminMark() {
  return (
    <span
      title="Admin belgilagan"
      className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded bg-warning/10 px-1 text-[10px] font-medium text-warning"
    >
      <Lock className="h-2.5 w-2.5" aria-hidden />
      Admin
      <span className="sr-only"> belgilagan</span>
    </span>
  );
}
