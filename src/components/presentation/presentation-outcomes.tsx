import { memo } from 'react';

import { fmtInt } from '@/components/comparison/comparison-utils';
import { cn } from '@/lib/utils';

import type { OutcomeGroup } from './presentation-scenes';
import { STAGE } from './presentation-stage';

/** "1-band" qator oxirida "1-" va "band" ga bo'linib ketmasin */
const keepHyphens = (text: string) => text.replace(/-/g, '\u2011');

const shareText = (g: OutcomeGroup) => (g.count > 0 && g.share === 0 ? '<1%' : `${g.share}%`);

/** Moddasi bor yoki ulushi sezilarli status — katta kartochka, qolgani pastda bitta ixcham qatorda */
const MAIN_SHARE = 5;
const isMain = (g: OutcomeGroup) => g.share >= MAIN_SHARE || g.results.some((r) => !r.isEmpty);

const CARD =
  'min-w-0 ring-1 ring-white/[0.14] animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500';
const CARD_BG = `${STAGE.bg}eb`;

/** Sahna pastida butun kenglikdagi statuslar: soni, ulushi va ichidagi tergov natijalari. */
export const PresentationOutcomes = memo(function PresentationOutcomes({
  groups,
}: {
  groups: readonly OutcomeGroup[];
}) {
  const main = groups.filter(isMain);
  const minor = groups.filter((g) => !isMain(g));
  const twoRows = main.length > 5;
  const cols = twoRows ? Math.ceil(main.length / 2) : main.length;
  return (
    <div
      className="pointer-events-none relative z-10 flex shrink-0 flex-col gap-[0.7em] px-[4vw]"
      style={{
        fontSize: twoRows
          ? 'clamp(10px, min(0.8vw, 1.5vh), 19px)'
          : 'clamp(11px, min(0.95vw, 1.95vh), 24px)',
      }}
      data-testid="presentation-outcomes"
    >
      {main.length > 0 && (
        <ul
          className="grid grid-cols-2 gap-[0.7em] md:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]"
          style={{ ['--cols' as string]: cols }}
        >
          {main.map((g, i) => (
            <li
              key={g.label}
              className={cn(CARD, 'rounded-2xl px-[1.1em] py-[0.8em]')}
              style={{ animationDelay: `${i * 70}ms`, background: CARD_BG }}
            >
              <h3 className="truncate text-[1.1em] font-medium leading-tight text-white/90">
                {g.label}
              </h3>
              <div className="mt-[0.15em] flex items-baseline justify-between gap-[0.5em] tabular-nums">
                <b className="text-[2.5em] font-bold leading-none tracking-tight">
                  {fmtInt(g.count)}
                </b>
                <span className="text-[1.25em] font-semibold text-white/65">{shareText(g)}</span>
              </div>
              <div className="mt-[0.5em] h-[0.25em] overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(1, g.share)}%`, background: STAGE.accent }}
                />
              </div>
              {g.results.length > 0 && (
                <ul className="mt-[0.5em]">
                  {g.results.map((r) => (
                    <li
                      key={`${r.article}|${r.label}`}
                      className="flex items-baseline gap-[0.6em] leading-[1.45]"
                    >
                      <span
                        className={cn(
                          'min-w-0 flex-1',
                          r.isEmpty ? 'text-white/65' : 'text-white/90',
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
      )}
      {minor.length > 0 && (
        <ul className="flex flex-wrap gap-[0.7em]">
          {minor.map((g, i) => (
            <li
              key={g.label}
              className={cn(
                CARD,
                'flex flex-1 items-baseline justify-between gap-[0.8em] whitespace-nowrap rounded-xl px-[1.1em] py-[0.45em]',
              )}
              style={{ animationDelay: `${(main.length + i) * 70}ms`, background: CARD_BG }}
            >
              <h3 className="font-medium text-white/80">{g.label}</h3>
              <b className="text-[1.25em] font-bold leading-tight tabular-nums">
                {fmtInt(g.count)}
              </b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});
