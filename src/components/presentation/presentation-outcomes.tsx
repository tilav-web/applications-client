import { memo } from 'react';

import { fmtInt } from '@/components/comparison/comparison-utils';

import type { OutcomeGroup, SceneTone } from './presentation-scenes';
import { STAGE } from './presentation-stage';

const TONE_COLOR: Record<SceneTone, string> = {
  good: STAGE.good,
  bad: STAGE.bad,
  same: STAGE.accentSoft,
};

/** Ro'yxatga ajratilgan balandlik (sarlavha, izoh va pastki panel ayirilgan) */
const LIST_VH = 57;
/** Yarim enli kartochkada bir qatorga sig'adigan belgilar (zaxira bilan) */
const HALF_CARD_CHARS = 40;

/** Kartochkaning taxminiy balandligi, `em` da: pastdagi o'lchamlar bilan birga o'zgartiriladi */
const heightEm = (g: OutcomeGroup, wide: boolean) => {
  const lines = g.results.reduce((sum, r) => {
    const fits = wide || r.label.length + (r.article?.length ?? 0) * 0.85 <= HALF_CARD_CHARS;
    return sum + (fits ? 1 : Math.ceil(r.label.length / HALF_CARD_CHARS) + (r.article ? 1 : 0));
  }, 0);
  return 5.1 + (lines > 0 ? 0.5 + lines * 1.35 : 0);
};

/**
 * Jinoyat ishlari statusi: soni va ulushi, ostida qanday tergov natijasi bilan.
 * Ikki ustunli kartochkalar; soni toq bo'lsa eng katta status butun enni egallaydi.
 * Taqdimotda hech kim aylantirmaydi: shrift statuslar soniga qarab kichrayadi va hammasi sig'adi.
 */
export const PresentationOutcomes = memo(function PresentationOutcomes({
  groups,
}: {
  groups: readonly OutcomeGroup[];
}) {
  if (groups.length === 0) return null;
  const wideFirst = groups.length % 2 === 1;
  let em = wideFirst ? heightEm(groups[0], true) : 0;
  for (let i = wideFirst ? 1 : 0; i < groups.length; i += 2) {
    em += Math.max(heightEm(groups[i], false), heightEm(groups[i + 1], false));
  }
  return (
    <ul
      className="mt-[1.6vh] grid min-h-0 grid-cols-2 gap-[0.7em] overflow-y-auto overscroll-contain [scrollbar-width:thin]"
      style={{ fontSize: `max(10px, min(0.95vw, 22px, ${(LIST_VH / em).toFixed(3)}vh))` }}
      data-testid="presentation-outcomes"
    >
      {groups.map((g, i) => (
        <li
          key={g.label}
          className={`min-w-0 rounded-[0.9em] border border-white/[0.14] px-[1em] py-[0.75em] ${
            wideFirst && i === 0 ? 'col-span-2' : ''
          }`}
          style={{ background: `${STAGE.bg}eb` }}
        >
          <div className="flex items-baseline gap-[0.5em]">
            <h2 className="min-w-0 flex-1 text-[1.3em] font-semibold leading-tight">{g.label}</h2>
            <b className="text-[2em] font-bold leading-none tabular-nums">{fmtInt(g.count)}</b>
            <span className="min-w-[2.4em] text-right text-[1.05em] font-semibold tabular-nums text-white/70">
              {g.count > 0 && g.share === 0 ? '<1' : g.share}%
            </span>
          </div>
          <span className="mt-[0.45em] block h-[0.35em] overflow-hidden rounded-full bg-white/10">
            <span
              className="block h-full rounded-full"
              style={{ width: `${Math.max(1, g.share)}%`, background: TONE_COLOR[g.tone] }}
            />
          </span>
          {g.results.length > 0 && (
            <ul className="mt-[0.5em]">
              {g.results.map((r) => (
                <li
                  key={`${r.article}|${r.label}`}
                  className="flex items-baseline gap-[0.6em] leading-[1.35]"
                >
                  <span
                    className={`min-w-0 flex-1 ${r.isEmpty ? 'text-white/70' : 'text-white/90'}`}
                  >
                    {r.label}{' '}
                    {r.article && (
                      <span className="inline-block text-[0.85em] text-white/60">{r.article}</span>
                    )}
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
  );
});
