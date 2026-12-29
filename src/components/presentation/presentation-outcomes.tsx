import { memo } from 'react';

import { fmtInt } from '@/components/comparison/comparison-utils';

import type { OutcomeGroup, SceneTone } from './presentation-scenes';
import { STAGE } from './presentation-stage';

const TONE_COLOR: Record<SceneTone, string> = {
  good: STAGE.good,
  bad: STAGE.bad,
  same: STAGE.accentSoft,
};

/** Jinoyat ishlari statusi: soni va ulushi, ostida qanday tergov natijasi bilan */
export const PresentationOutcomes = memo(function PresentationOutcomes({
  groups,
}: {
  groups: readonly OutcomeGroup[];
}) {
  if (groups.length === 0) return null;
  return (
    <ul
      className="mt-[1.6vh] min-h-0 max-w-[820px] space-y-[1vh] overflow-y-auto overscroll-contain pr-3 [scrollbar-color:rgba(255,255,255,0.28)_transparent] [scrollbar-width:thin]"
      data-testid="presentation-outcomes"
    >
      {groups.map((g) => (
        <li
          key={g.label}
          className="rounded-xl border border-white/[0.14] px-[1vw] py-[0.9vh]"
          style={{ background: `${STAGE.bg}eb` }}
        >
          <div className="flex items-baseline gap-[0.8vw]">
            <h2 className="min-w-0 flex-1 text-[clamp(15px,min(1.45vw,2.7vh),27px)] font-semibold leading-tight">
              {g.label}
            </h2>
            <b className="text-[clamp(20px,min(1.9vw,3.4vh),36px)] font-bold leading-none tabular-nums">
              {fmtInt(g.count)}
            </b>
            <span className="w-[3.2em] text-right text-[clamp(13px,min(1.2vw,2.2vh),22px)] font-semibold tabular-nums text-white/70">
              {g.count > 0 && g.share === 0 ? '<1' : g.share}%
            </span>
          </div>
          <span className="mt-[0.6vh] block h-1.5 overflow-hidden rounded-full bg-white/10">
            <span
              className="block h-full rounded-full"
              style={{ width: `${Math.max(1, g.share)}%`, background: TONE_COLOR[g.tone] }}
            />
          </span>
          {g.results.length > 0 && (
            <ul className="mt-[0.7vh] space-y-[0.3vh]">
              {g.results.map((r) => (
                <li
                  key={`${r.article}|${r.label}`}
                  className="flex items-baseline gap-[0.8vw] text-[clamp(12px,min(1vw,1.8vh),19px)] leading-snug"
                >
                  <span className="min-w-0 flex-1 text-white/90">
                    {r.label}
                    {r.article && (
                      <span className="ml-2 text-[0.85em] text-white/60">{r.article}</span>
                    )}
                  </span>
                  <b className="font-bold tabular-nums">{fmtInt(r.count)}</b>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
});
