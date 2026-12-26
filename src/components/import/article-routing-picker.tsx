import { cn } from '@/lib/utils';
import type { CriminalCaseImportPreviewResult } from '@/types/models';

interface Props {
  preview: CriminalCaseImportPreviewResult;
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
}

/** Hisobotdagi moddalar: belgilanganlari «Aniqlangan jinoyatlar»ga ham ulanadi */
export function ArticleRoutingPicker({ preview, selected, onChange }: Props) {
  const { articles, totalRows } = preview;
  const chosen = articles.filter((a) => selected.has(a.key));
  const chosenRows = chosen.reduce((sum, a) => sum + a.count, 0);
  const allChosen = articles.length > 0 && chosen.length === articles.length;

  const toggle = (key: string) => {
    const next = new Set(selected);
    if (!next.delete(key)) next.add(key);
    onChange(next);
  };

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-foreground">
            Aniqlanganlarga ham ulanadigan moddalar
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Hamma qator qo‘zg‘atilgan jinoyatlarga yoziladi. Belgilangan moddalar qo‘shimcha
            ravishda aniqlanganlarga ham ulanadi.
          </p>
        </div>
        {articles.length > 1 && (
          <button
            type="button"
            onClick={() => onChange(new Set(allChosen ? [] : articles.map((a) => a.key)))}
            className="cursor-pointer text-xs font-semibold text-primary hover:underline"
          >
            {allChosen ? 'Barchasini tozalash' : 'Barchasini belgilash'}
          </button>
        )}
      </div>

      <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {articles.map((a) => (
          <label
            key={a.key}
            className={cn(
              'flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs text-foreground transition-colors',
              selected.has(a.key)
                ? 'border-primary/50 bg-primary/10'
                : 'border-border bg-muted/20 hover:bg-muted/40',
            )}
          >
            <input
              type="checkbox"
              checked={selected.has(a.key)}
              onChange={() => toggle(a.key)}
              className="h-4 w-4 shrink-0 cursor-pointer accent-primary"
            />
            <span className="min-w-0 flex-1 truncate font-medium" title={a.label}>
              {a.label}
            </span>
            <span className="shrink-0 font-mono text-muted-foreground">{a.count} ta</span>
          </label>
        ))}
      </div>

      <p className="flex flex-wrap justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
        <span>
          Qo‘zg‘atilgan jinoyatlarga:{' '}
          <strong className="font-mono text-foreground">{totalRows} ta</strong>
        </span>
        <span>
          Shundan aniqlanganlarga ham:{' '}
          <strong className="font-mono text-foreground">{chosenRows} ta</strong>
        </span>
      </p>
    </section>
  );
}
