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
/** Shundan uzun ro'yxat bitta ustunda o'qib bo'lmaydigan darajada maydalashadi */
const ONE_COLUMN_EM = 48;

/** Natijasi umuman kiritilmagan status bitta qatorda ko'rsatiladi */
const detailRows = (g: OutcomeGroup) =>
  g.results.length === 1 && g.results[0].isEmpty ? [] : g.results;

/** Blokning taxminiy balandligi, `em` da: pastdagi o'lchamlar bilan birga o'zgartiriladi */
const heightEm = (g: OutcomeGroup) => {
  const rows = detailRows(g).length;
  return 4.2 + (rows > 0 ? 0.4 + rows * 1.4 : 0);
};

/**
 * Jinoyat ishlari statusi: soni va ulushi, ostida qanday tergov natijasi bilan.
 * Taqdimotda hech kim aylantirmaydi: shrift statuslar soniga qarab kichrayadi va hammasi sig'adi.
 */
export const PresentationOutcomes = memo(function PresentationOutcomes({
  groups,
}: {
  groups: readonly OutcomeGroup[];
}) {
  if (groups.length === 0) return null;
  const total = groups.reduce((sum, g) => sum + heightEm(g), 0);
  const twoColumns = total > ONE_COLUMN_EM;
  // Ikki ustun teng bo'linmaydi va tor ustunda matn ikki qatorga tushadi: zaxira bilan
  const em = twoColumns ? total * 0.75 : total;
  return (
    <ul
      className={`mt-[1.6vh] min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] ${
        twoColumns ? 'columns-2 gap-[0.6em]' : 'max-w-[820px]'
      }`}
      style={{ fontSize: `max(10px, min(1vw, 19px, ${(LIST_VH / em).toFixed(3)}vh))` }}
      data-testid="presentation-outcomes"
    >
      {groups.map((g) => {
        const rows = detailRows(g);
        return (
          <li
            key={g.label}
            className="mb-[0.55em] break-inside-avoid rounded-[0.7em] border border-white/[0.14] px-[1em] py-[0.5em] last:mb-0"
            style={{ background: `${STAGE.bg}eb` }}
          >
            <div className="flex items-baseline gap-[0.8em]">
              <h2 className="min-w-0 flex-1 truncate text-[1.4em] font-semibold leading-tight">
                {g.label}
                {rows.length === 0 && g.results.length > 0 && (
                  <span className="ml-[0.6em] text-[0.68em] font-normal text-white/70">
                    {g.results[0].label}
                  </span>
                )}
              </h2>
              <b className="text-[1.85em] font-bold leading-none tabular-nums">{fmtInt(g.count)}</b>
              <span className="w-[2.8em] text-right text-[1.2em] font-semibold tabular-nums text-white/70">
                {g.count > 0 && g.share === 0 ? '<1' : g.share}%
              </span>
            </div>
            <span className="mt-[0.35em] block h-[0.3em] overflow-hidden rounded-full bg-white/10">
              <span
                className="block h-full rounded-full"
                style={{ width: `${Math.max(1, g.share)}%`, background: TONE_COLOR[g.tone] }}
              />
            </span>
            {rows.length > 0 && (
              <ul className="mt-[0.4em]">
                {rows.map((r) => (
                  <li
                    key={`${r.article}|${r.label}`}
                    className="flex items-baseline gap-[0.8em] leading-[1.4]"
                  >
                    <span className="min-w-0 flex-1 text-white/90">
                      {r.label}
                      {r.article && (
                        <span className="ml-[0.5em] text-[0.85em] text-white/60">{r.article}</span>
                      )}
                    </span>
                    <b className="font-bold tabular-nums">{fmtInt(r.count)}</b>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
});
