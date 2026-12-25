import { memo } from 'react';

import { fmtInt } from '@/components/comparison/comparison-utils';
import { OccupationIcon } from '@/components/ui/occupation-icon';

import type { SceneTile, SceneTone } from './presentation-scenes';
import { STAGE } from './presentation-stage';

const TONE_COLOR: Record<SceneTone, string> = {
  good: STAGE.good,
  bad: STAGE.bad,
  same: 'rgba(255,255,255,0.55)',
};

/** Xarita ostidagi kartochkalar: ikonka, nom, soni, ulushi va o'zgarishi */
export const PresentationTiles = memo(function PresentationTiles({
  title,
  unknown,
  tiles,
}: {
  title: string;
  /** Ma'lumoti kiritilmaganlar soni */
  unknown: number;
  tiles: readonly SceneTile[];
}) {
  return (
    <div className="pointer-events-none shrink-0">
      <h2
        className="mb-[1vh] flex w-fit items-baseline gap-3 rounded-full px-4 py-1 text-[clamp(13px,min(1.1vw,2vh),20px)] font-semibold text-white/90"
        style={{ background: `${STAGE.bg}eb` }}
      >
        {title}
        {unknown > 0 && (
          <span className="text-[0.8em] font-medium text-white/65">
            ko‘rsatilmagan: {fmtInt(unknown)} ta
          </span>
        )}
      </h2>
      <ul
        className="grid shrink-0 grid-cols-4 gap-[0.8vw] max-lg:grid-cols-2"
        data-testid="presentation-tiles"
      >
        {tiles.map((t, i) => (
          <li
            key={t.label}
            className="flex min-w-0 items-center gap-[0.8vw] rounded-2xl px-[0.9vw] py-[1.1vh] ring-1 animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500"
            style={{
              animationDelay: `${i * 70}ms`,
              // To'q, deyarli shaffof bo'lmagan fon: ostidagi xaritaning oq (bulut) qismi
              // yozuvni o'qib bo'lmaydigan qilmasin
              background: t.hot
                ? `linear-gradient(${STAGE.bad}38, ${STAGE.bad}38), ${STAGE.bg}f2`
                : `${STAGE.bg}eb`,
              boxShadow: `0 10px 30px -12px ${STAGE.bg}`,
              ['--tw-ring-color' as string]: t.hot ? `${STAGE.bad}80` : 'rgba(255,255,255,0.14)',
            }}
          >
            <span
              className="flex aspect-square h-[clamp(34px,5.2vh,58px)] shrink-0 items-center justify-center rounded-xl"
              style={{
                background: t.hot ? STAGE.bad : `${STAGE.accent}33`,
                color: t.hot ? STAGE.bg : STAGE.accentSoft,
              }}
            >
              <OccupationIcon
                icon={t.icon}
                fallback="Briefcase"
                className="h-[55%] w-[55%]"
                strokeWidth={2.2}
              />
            </span>
            <span className="min-w-0 flex-1">
              <span
                className="line-clamp-2 text-[clamp(11px,min(0.85vw,1.6vh),16px)] font-medium leading-tight text-white/90"
                title={t.label}
              >
                {t.label}
              </span>
              <span className="mt-[0.4vh] flex items-baseline gap-[0.5vw] tabular-nums">
                <b className="text-[clamp(18px,min(1.7vw,3.2vh),34px)] font-bold leading-none">
                  {t.value}
                </b>
                <span className="text-[clamp(11px,min(0.8vw,1.5vh),15px)] text-white/65">
                  {t.share}%
                </span>
                {t.delta && t.delta.text !== '0' && (
                  <span
                    className="ml-auto text-[clamp(11px,min(0.8vw,1.5vh),15px)] font-semibold"
                    style={{ color: TONE_COLOR[t.delta.tone] }}
                  >
                    {t.delta.text}
                  </span>
                )}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
});
