import { ChevronDown, CircleSlash } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';

import { Input } from '@/components/ui/input';
import { OccupationIcon } from '@/components/ui/occupation-icon';
import { getOccupationIcon, OCCUPATION_ICON_GROUPS } from '@/lib/occupation-icons';
import { cn } from '@/lib/utils';

interface OccupationIconPickerProps {
  value: string | null | undefined;
  onChange: (name: string | null) => void;
  /** Tanlanmagan bo'lsa ko'rinadigan ikonka (masalan, toifa ikonkasi) */
  fallback?: string | null;
}

/** Kasb / toifa uchun ikonka tanlash: qidiruv + guruhlangan to'r (bazaga nomi saqlanadi) */
export const OccupationIconPicker = memo(function OccupationIconPicker({
  value,
  onChange,
  fallback,
}: OccupationIconPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const hasIcon = Boolean(getOccupationIcon(value) ?? getOccupationIcon(fallback));

  const groups = useMemo(
    () =>
      OCCUPATION_ICON_GROUPS.map((g) => ({
        ...g,
        names: q ? g.names.filter((n) => n.toLowerCase().includes(q)) : g.names,
      })).filter((g) => g.names.length),
    [q],
  );

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-foreground">Ikonka</label>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-full items-center gap-2 rounded-lg border border-input bg-background px-3 text-xs sm:text-sm shadow-xs cursor-pointer hover:bg-muted"
        aria-expanded={open}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
          {hasIcon ? (
            <OccupationIcon icon={value} fallback={fallback} className="h-4 w-4" />
          ) : (
            <CircleSlash className="h-4 w-4" />
          )}
        </span>
        <span className="font-medium text-foreground">
          {value ?? (fallback ? `Toifa ikonkasi (${fallback})` : 'Tanlanmagan')}
        </span>
        <ChevronDown
          className={cn('ml-auto h-4 w-4 text-muted-foreground transition', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="rounded-lg border border-border bg-card p-2 space-y-2">
          <div className="flex gap-2">
            <Input
              autoFocus
              placeholder="Qidirish (inglizcha: bank, school, car…)"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="shrink-0 rounded-md border border-border px-2 text-[11px] text-muted-foreground cursor-pointer hover:bg-muted"
            >
              Ikonkasiz
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
            {groups.map((g) => (
              <div key={g.title}>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {g.title} · {g.names.length}
                </div>
                <div className="grid grid-cols-8 sm:grid-cols-10 gap-1">
                  {g.names.map((n) => {
                    return (
                      <button
                        key={n}
                        type="button"
                        title={n}
                        aria-label={n}
                        onClick={() => {
                          onChange(n);
                          setOpen(false);
                        }}
                        className={cn(
                          'flex h-8 items-center justify-center rounded-md border cursor-pointer transition-colors',
                          value === n
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-transparent text-foreground hover:border-border hover:bg-muted',
                        )}
                      >
                        <OccupationIcon icon={n} className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {!groups.length && (
              <div className="py-4 text-center text-xs text-muted-foreground">
                Bunday ikonka topilmadi
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
