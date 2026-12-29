import { memo } from 'react';

import { fmtInt } from '@/components/comparison/comparison-utils';
import { cn } from '@/lib/utils';

import type { OutcomeGroup } from './presentation-scenes';
import { STAGE } from './presentation-stage';

/** "1-band" qator oxirida "1-" va "band" ga bo'linib ketmasin */
const keepHyphens = (text: string) => text.replace(/-/g, '\u2011');

/** 4 tagacha bitta qatorda, keyin ikki (juda ko'p bo'lsa uch) qatorda */
function columnsFor(n: number): number {
  if (n <= 4) return n;
  return Math.ceil(n / (n <= 10 ? 2 : 3));
}

/**
 * Xarita ostidagi status kartochkalari: soni, ulushi va ichidagi tergov natijalari.
 * Oxirgi qatorda bo'sh joy qolmasligi uchun eng katta status kengroq chiqadi.
 */
export const PresentationOutcomes = memo(function PresentationOutcomes({
  groups,
}: {
  groups: readonly OutcomeGroup[];
}) {
  const cols = columnsFor(groups.length);
  const spare = cols * Math.ceil(groups.length / cols) - groups.length;
  // Ustun ko'paysa kartochka torayadi: yozuv ham shunga qarab kichrayadi
  const fit = Math.min(1, 4 / cols);
  return (
    <div className="pointer-events-none shrink-0">
      <h2
        className="mb-[1vh] w-fit rounded-full px-4 py-1 text-[clamp(13px,min(1.1vw,2vh),20px)] font-semibold text-white/90"
        style={{ background: `${STAGE.bg}eb` }}
      >
        Status bo‘yicha
      </h2>
      <ul
        className="grid grid-cols-2 gap-[0.7em] lg:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]"
        style={{
          ['--cols' as string]: cols,
          fontSize: `max(10px, min(${(0.74 * fit).toFixed(3)}vw, ${(1.55 * fit).toFixed(3)}vh, 17px))`,
        }}
        data-testid="presentation-outcomes"
      >
        {groups.map((g, i) => (
          <li
            key={g.label}
            className={cn(
              'min-w-0 rounded-2xl px-[1em] py-[0.75em] ring-1 ring-white/[0.14] animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500',
              i === 0 && 'lg:[grid-column:span_var(--span)]',
            )}
            style={{
              animationDelay: `${i * 70}ms`,
              background: `${STAGE.bg}eb`,
              ['--span' as string]: 1 + spare,
            }}
          >
            <h3 className="truncate text-[1.15em] font-medium leading-tight text-white/90">
              {g.label}
            </h3>
            <div className="mt-[0.2em] flex items-baseline gap-[0.5em] tabular-nums">
              <b className="text-[2.2em] font-bold leading-none">{fmtInt(g.count)}</b>
              <span className="text-[1.1em] text-white/65">
                {g.count > 0 && g.share === 0 ? '<1' : g.share}%
              </span>
            </div>
            {g.results.length > 0 && (
              <ul className="mt-[0.4em]">
                {g.results.map((r) => (
                  <li
                    key={`${r.article}|${r.label}`}
                    className="flex items-baseline gap-[0.5em] leading-[1.35]"
                  >
                    <span
                      className={cn(
                        'min-w-0 flex-1',
                        r.isEmpty ? 'text-white/65' : 'text-[0.88em] text-white/90',
                      )}
                    >
                      {/* Moddasi ajratilmagan natija o'z matni bilan qoladi */}
                      {r.isEmpty ? r.label : `— ${keepHyphens(r.article ?? r.label)}`}
                    </span>
                    {/* Yagona natijaning soni status soni bilan bir xil: takrorlanmaydi */}
                    {g.results.length > 1 && (
                      <b className="font-bold tabular-nums">{fmtInt(r.count)}</b>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
});
