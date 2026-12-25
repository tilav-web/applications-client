import { ShieldCheck, ShieldX } from 'lucide-react';
import { memo } from 'react';

import { fmtInt } from '@/components/comparison/comparison-utils';

import type {
  AwarenessSummary,
  SceneTone,
  VictimGender,
  VictimSummary,
} from './presentation-scenes';
import { STAGE } from './presentation-stage';

const GENDER_COLOR: Record<VictimGender, string> = { male: STAGE.male, female: STAGE.female };
const TONE_COLOR: Record<SceneTone, string> = {
  good: STAGE.good,
  bad: STAGE.bad,
  same: 'rgba(255,255,255,0.55)',
};

/** Uzoqdan ham farqlanadigan erkak / ayol belgisi */
function GenderIcon({ gender, className }: { gender: VictimGender; className?: string }) {
  return (
    <svg viewBox="0 0 24 48" fill="currentColor" aria-hidden className={className}>
      <circle cx="12" cy="5" r="4.5" />
      {gender === 'male' ? (
        <path d="M7 11h10a4 4 0 0 1 4 4v13a1.75 1.75 0 0 1-3.5 0V17h-1v28a2 2 0 0 1-4 0V30h-1v15a2 2 0 0 1-4 0V17h-1v11a1.75 1.75 0 0 1-3.5 0V15a4 4 0 0 1 4-4Z" />
      ) : (
        <path d="M8.5 11h7a3.6 3.6 0 0 1 3.4 2.5l3.7 12.2a1.7 1.7 0 0 1-3.2 1L16.5 17H16l4.6 17h-4.1v11a1.9 1.9 0 0 1-3.8 0V34h-1.4v11a1.9 1.9 0 0 1-3.8 0V34H3.4L8 17h-.5l-2.9 9.7a1.7 1.7 0 0 1-3.2-1l3.7-12.2A3.6 3.6 0 0 1 8.5 11Z" />
      )}
    </svg>
  );
}

function BlockTitle({ children, unknown }: { children: string; unknown: number }) {
  return (
    <h2 className="flex items-baseline gap-3 text-[clamp(14px,min(1.25vw,2.3vh),22px)] font-semibold text-white/80">
      {children}
      {unknown > 0 && (
        <span className="text-[0.8em] font-medium text-white/55">
          ko‘rsatilmagan: {fmtInt(unknown)} ta
        </span>
      )}
    </h2>
  );
}

/** Targ'ibot qilingan / qilinmagan: ikki tomonlama yozuv va bitta bo'lingan chiziq */
function AwarenessBlock({ data }: { data: AwarenessSummary }) {
  const sides = [
    {
      key: 'informed',
      label: 'Qilingan',
      Icon: ShieldCheck,
      count: data.informed,
      share: data.informedShare,
      color: STAGE.good,
    },
    {
      key: 'not-informed',
      label: 'Qilinmagan',
      Icon: ShieldX,
      count: data.notInformed,
      share: data.notInformedShare,
      color: STAGE.bad,
    },
  ];
  return (
    <section data-testid="victims-awareness">
      <BlockTitle unknown={data.unknown}>Targ‘ibot</BlockTitle>
      <div className="mt-[1vh] flex items-baseline justify-between gap-4">
        {sides.map(({ key, label, Icon, count, share, color }) => (
          <span
            key={key}
            className="flex min-w-0 items-baseline gap-2 whitespace-nowrap text-[clamp(13px,min(1.2vw,2.2vh),22px)]"
            data-testid={`victims-awareness-${key}`}
          >
            <Icon
              className="h-[1.15em] w-[1.15em] shrink-0 self-center"
              style={{ color }}
              aria-hidden
            />
            {label}
            <b className="text-[1.35em] font-bold leading-none tabular-nums">{fmtInt(count)}</b>
            <span className="font-semibold tabular-nums" style={{ color }}>
              {share}%
            </span>
            {/* Targ'ibot qilinganlar qaysi kanal orqali */}
            {key === 'informed' && data.channels.length > 0 && (
              <span className="ml-1 truncate text-[0.82em] text-white/65">
                {data.channels.map((c) => `${c.label} ${fmtInt(c.count)}`).join(' · ')}
              </span>
            )}
          </span>
        ))}
      </div>
      <div className="mt-[0.9vh] flex h-[clamp(10px,1.9vh,20px)] gap-[2px] overflow-hidden rounded-md bg-white/10">
        {sides.map(
          ({ key, count, color }) =>
            count > 0 && <span key={key} style={{ flex: `${count} 0 0`, background: color }} />,
        )}
      </div>
    </section>
  );
}

/** "Jabrlanuvchilar" sahnasi: jins kartochkalari, yosh guruhlari (jins bo'yicha bo'lingan chiziqlar) va targ'ibot */
export const PresentationVictims = memo(function PresentationVictims({
  data,
}: {
  data: VictimSummary;
}) {
  const maxAge = Math.max(1, ...data.ages.map((a) => a.count));
  return (
    <div className="mt-[2vh] flex max-w-[760px] flex-col gap-[2.1vh]">
      <section>
        <BlockTitle unknown={data.genderUnknown}>Jinsi</BlockTitle>
        <ul className="mt-[1vh] grid grid-cols-2 gap-[0.9vw]">
          {data.genders.map((g) => (
            <li
              key={g.key}
              className="flex min-w-0 items-center gap-[1vw] rounded-2xl px-[1.1vw] py-[1vh] ring-1"
              style={{
                background: `${GENDER_COLOR[g.key]}1f`,
                ['--tw-ring-color' as string]: `${GENDER_COLOR[g.key]}59`,
              }}
              data-testid={`victims-${g.key}`}
            >
              <span className="shrink-0" style={{ color: GENDER_COLOR[g.key] }}>
                <GenderIcon gender={g.key} className="h-[clamp(38px,7vh,80px)] w-auto" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[clamp(13px,min(1.15vw,2.1vh),21px)] font-medium text-white/85">
                  {g.label}
                </span>
                <span className="mt-[0.5vh] flex flex-wrap items-baseline gap-x-[0.7vw] text-[clamp(13px,min(1.1vw,2vh),20px)] font-semibold tabular-nums text-white/80">
                  <b className="text-[clamp(26px,min(2.8vw,4.8vh),54px)] font-bold leading-none tracking-tight text-white">
                    {fmtInt(g.count)}
                  </b>
                  <span>{g.share}%</span>
                  {g.delta.text !== '0' && (
                    <span style={{ color: TONE_COLOR[g.delta.tone] }}>{g.delta.text}</span>
                  )}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <BlockTitle unknown={data.ageUnknown}>Yoshi</BlockTitle>
        <ul className="mt-[1vh] space-y-[0.7vh]">
          {data.ages.map((a) => (
            <li
              key={a.key}
              className="grid grid-cols-[9.5em_minmax(0,1fr)_3.2em_3em] items-center gap-3 text-[clamp(13px,min(1.2vw,2.2vh),22px)]"
              data-testid={`victims-age-${a.key}`}
            >
              <span className="truncate">{a.label}</span>
              <span
                className="h-[clamp(10px,1.9vh,20px)] overflow-hidden rounded-md bg-white/10"
                title={`Erkaklar: ${fmtInt(a.male)}, ayollar: ${fmtInt(a.female)}`}
              >
                <span
                  className="flex h-full gap-[2px] overflow-hidden rounded-md"
                  style={{ width: `${(a.count / maxAge) * 100}%` }}
                >
                  {a.male > 0 && <span style={{ flexGrow: a.male, background: STAGE.male }} />}
                  {a.female > 0 && (
                    <span style={{ flexGrow: a.female, background: STAGE.female }} />
                  )}
                  {a.count > a.male + a.female && (
                    <span
                      className="bg-white/40"
                      style={{ flexGrow: a.count - a.male - a.female }}
                    />
                  )}
                </span>
              </span>
              <b className="text-right font-bold tabular-nums">{fmtInt(a.count)}</b>
              <span className="text-right text-[0.9em] tabular-nums text-white/65">{a.share}%</span>
            </li>
          ))}
        </ul>
      </section>

      {data.awareness && <AwarenessBlock data={data.awareness} />}
    </div>
  );
});
