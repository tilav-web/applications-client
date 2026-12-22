import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  Maximize,
  Minimize,
  Pause,
  Play,
  Satellite,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { PresentationMap, type StageMapType } from '@/components/presentation/presentation-map';
import {
  buildScenes,
  formatValue,
  type PeriodPreset,
  type Scene,
  SCENE_KEYS,
  type SceneTone,
} from '@/components/presentation/presentation-scenes';
import { STAGE } from '@/components/presentation/presentation-stage';
import { usePeriodStats } from '@/hooks/use-period-stats';
import {
  createDefaultWeekSelection,
  formatLocalDateISO,
  resolveCalendarPeriodParams,
} from '@/lib/date';
import { resolveComparison } from '@/lib/period-compare';
import { cn } from '@/lib/utils';

/**
 * Taqdimot (rahbar rejimi) — tadbir, majlis va devordagi monitor uchun to'liq ekranli sahifa.
 * Sahnalar o'zi aylanadi; ma'lumot har daqiqada yangilanadi.
 * Boshqaruv: ← → (sahna), Bo'sh joy (to'xtatish), F (to'liq ekran), Esc (chiqish).
 */

const PRESETS: ReadonlyArray<{ key: PeriodPreset; label: string }> = [
  { key: 'day', label: 'Kun' },
  { key: 'week', label: 'Hafta' },
  { key: 'month', label: 'Oy' },
  { key: 'year', label: 'Yil' },
];
const DURATIONS = [5, 10, 15, 30] as const;
const MONTHS_GEN = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];
const STORE_KEY = 'uvd_presentation_prefs';
const IDLE_MS = 3000;

interface Prefs {
  preset: PeriodPreset;
  dur: number;
  mapType: StageMapType;
}
const DEFAULT_PREFS: Prefs = { preset: 'day', dur: 10, mapType: 'yandex#satellite' };

function readPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      preset: PRESETS.some((x) => x.key === p.preset) ? (p.preset as PeriodPreset) : 'day',
      dur: DURATIONS.includes(p.dur as (typeof DURATIONS)[number]) ? (p.dur as number) : 10,
      mapType: p.mapType === 'yandex#map' ? 'yandex#map' : 'yandex#satellite',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** Tanlangan davr (bugungacha) va undan oldingi teng davr */
function useStageRange(preset: PeriodPreset, today: string) {
  return useMemo(() => {
    const now = new Date(`${today}T12:00:00`);
    const kind = preset === 'day' ? 'today' : preset;
    const primary =
      preset === 'day'
        ? { startDate: today, endDate: today }
        : resolveCalendarPeriodParams({
            period: preset,
            selectedYear: now.getFullYear(),
            selectedMonth: now.getMonth(),
            week: createDefaultWeekSelection(now),
          });
    return resolveComparison({ primary, kind, mode: 'previous', today });
  }, [preset, today]);
}

const TONE_COLOR: Record<SceneTone, string> = {
  bad: STAGE.bad,
  good: STAGE.good,
  same: 'rgba(255,255,255,0.7)',
};

const p2 = (n: number) => String(n).padStart(2, '0');

export function PresentationPage() {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement>(null);
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  // ?scene=loss — kerakli sahnadan ochish
  const [idx, setIdx] = useState(() =>
    Math.max(
      0,
      SCENE_KEYS.indexOf(
        new URLSearchParams(window.location.search).get('scene') as (typeof SCENE_KEYS)[number],
      ),
    ),
  );
  const [playing, setPlaying] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const updatePrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...patch };
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const today = formatLocalDateISO(now);
  const cmp = useStageRange(prefs.preset, today);
  const A = usePeriodStats(cmp?.primary ?? null, { refetchInterval: 60_000 });
  const B = usePeriodStats(cmp?.compare ?? null, { refetchInterval: 5 * 60_000 });

  const scenes: Scene[] = useMemo(
    () =>
      cmp
        ? buildScenes({
            preset: prefs.preset,
            primary: cmp.primary,
            compare: cmp.compare,
            a: A.set,
            b: B.set,
            reportA: A.report,
            reportB: B.report,
          })
        : [],
    [cmp, prefs.preset, A.set, B.set, A.report, B.report],
  );
  const count = scenes.length;
  const current = count ? idx % count : 0;
  const scene = scenes[current];

  const next = useCallback(() => setIdx((i) => (count ? (i + 1) % count : 0)), [count]);
  const prev = useCallback(() => setIdx((i) => (count ? (i - 1 + count) % count : 0)), [count]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void stageRef.current?.requestFullscreen().catch(() => undefined);
  }, []);

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    navigate('/');
  }, [navigate]);

  // Soat
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(t);
  }, []);

  // To'liq ekran holati
  useEffect(() => {
    const on = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  // Ekran o'chib qolmasin (devordagi monitor)
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null;
      } catch {
        /* brauzer ruxsat bermasa — muhim emas */
      }
    };
    void request();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, []);

  // Sichqoncha tinch tursa — boshqaruv va kursor yashirinadi
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), IDLE_MS);
    };
    wake();
    window.addEventListener('mousemove', wake);
    window.addEventListener('keydown', wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  // Klaviatura
  const keysRef = useRef({ next, prev, toggleFullscreen, exit });
  useEffect(() => {
    keysRef.current = { next, prev, toggleFullscreen, exit };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input,select,textarea')) return;
      const k = keysRef.current;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') k.next();
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') k.prev();
      else if (e.key === ' ') setPlaying((p) => !p);
      else if (e.key === 'f' || e.key === 'F') k.toggleFullscreen();
      else if (e.key === 'Escape' && !document.fullscreenElement) k.exit();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const scopeName =
    A.scoped?.length === 1
      ? A.scoped[0]
      : A.scoped?.length
        ? 'Biriktirilgan hududlar'
        : 'Qashqadaryo viloyati';
  const dateLine = `${now.getDate()}-${MONTHS_GEN[now.getMonth()]}, ${scopeName}`;
  const hideChrome = idle && playing;
  const loading = A.isLoading && !scene;

  return (
    <div
      ref={stageRef}
      className={cn(
        'fixed inset-0 z-[60] flex flex-col overflow-hidden text-white select-none',
        hideChrome && 'cursor-none',
      )}
      style={{
        background: `radial-gradient(1200px 760px at 72% 48%, #0f2a55 0%, ${STAGE.bg} 62%)`,
      }}
      data-testid="presentation-stage"
    >
      {/* Yuqori qator */}
      <header className="flex shrink-0 items-center gap-4 px-[4vw] pt-[3.2vh]">
        <img
          src="/photo_2026-11-30_09-54-11.jpg"
          alt="E-cyber logotipi"
          className="h-14 w-14 rounded-full object-cover ring-1 ring-white/20"
        />
        <div className="min-w-0">
          <div className="text-[26px] font-bold leading-tight tracking-tight">E-cyber</div>
          <div className="truncate text-[17px] text-white/70">{dateLine}</div>
        </div>
        <div
          className={cn(
            'ml-auto flex items-center gap-1 rounded-full bg-white/[0.07] p-1 ring-1 ring-white/10 transition-opacity duration-500',
            hideChrome && 'opacity-0',
          )}
          role="group"
          aria-label="Davr"
        >
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={prefs.preset === p.key}
              onClick={() => {
                updatePrefs({ preset: p.key });
                setIdx(0);
              }}
              className={cn(
                'h-9 rounded-full px-4 text-[15px] font-semibold transition-colors cursor-pointer',
                prefs.preset === p.key ? 'bg-white text-black' : 'text-white/70 hover:text-white',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="ml-6 text-[64px] font-bold leading-none tabular-nums tracking-tight">
          {p2(now.getHours())}:{p2(now.getMinutes())}
        </div>
      </header>

      {/* Sahna */}
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-[2vw] px-[4vw]">
        <section className="flex min-w-0 flex-col justify-center py-[3vh]" aria-live="polite">
          {loading || !scene ? (
            <div className="flex items-center gap-3 text-xl text-white/60">
              <Loader2 className="h-6 w-6 animate-spin" />
              Ma’lumot yuklanmoqda…
            </div>
          ) : (
            <div
              key={`${scene.key}-${prefs.preset}`}
              className="animate-in fade-in slide-in-from-bottom-3 duration-500"
            >
              <h1 className="text-[clamp(28px,2.6vw,46px)] font-semibold leading-tight tracking-tight">
                {scene.title}
              </h1>
              {scene.value ? (
                <div
                  className="mt-[1.5vh] font-bold leading-[0.9] tracking-[-0.04em] tabular-nums"
                  style={{
                    fontSize:
                      scene.value.format === 'money'
                        ? 'clamp(72px, 8.5vw, 168px)'
                        : 'clamp(96px, 12vw, 230px)',
                  }}
                  data-testid="presentation-value"
                >
                  {formatValue(scene.value.n, scene.value.format)}
                </div>
              ) : (
                <div
                  className="mt-[2vh] font-bold leading-[1.02] tracking-[-0.03em]"
                  style={{ fontSize: 'clamp(48px, 5.2vw, 100px)' }}
                >
                  {scene.big}
                </div>
              )}
              <p
                className="mt-[2.5vh] max-w-[40ch] text-[clamp(20px,1.75vw,32px)] font-semibold leading-snug"
                style={{ color: TONE_COLOR[scene.tone] }}
              >
                {scene.note}
              </p>

              {scene.list.length > 0 && (
                <div className="mt-[4vh] max-w-[760px]">
                  <h2 className="mb-3 text-[clamp(17px,1.25vw,22px)] font-semibold text-white/80">
                    {scene.listTitle}
                  </h2>
                  <ul className="space-y-[1.3vh]">
                    {scene.list.map((item) => (
                      <li
                        key={item.label}
                        className="grid grid-cols-[auto_minmax(0,1fr)_minmax(80px,32%)_auto] items-center gap-4 text-[clamp(17px,1.4vw,26px)]"
                      >
                        <span
                          className={cn(
                            'flex h-8 w-8 items-center justify-center rounded-full text-[15px] font-bold tabular-nums',
                            item.rank
                              ? item.hot
                                ? 'bg-white text-black'
                                : 'bg-white/10'
                              : 'hidden',
                          )}
                        >
                          {item.rank}
                        </span>
                        <span className={cn('truncate', !item.rank && 'col-span-2')}>
                          {item.label}
                        </span>
                        <span className="h-2 overflow-hidden rounded-full bg-white/10">
                          {item.bar !== null && (
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${Math.max(3, item.bar)}%`,
                                background: item.hot ? STAGE.bad : STAGE.accent,
                              }}
                            />
                          )}
                        </span>
                        <b className="min-w-[3ch] text-right font-bold tabular-nums">
                          {item.value}
                        </b>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="relative my-[2vh] min-h-0 overflow-hidden rounded-[28px] ring-1 ring-white/10">
          {scene && (
            <PresentationMap
              values={scene.map}
              highlight={scene.highlight}
              allowedDistrictNames={A.scoped}
              mapType={prefs.mapType}
              sceneKey={`${scene.key}-${current}`}
            />
          )}
        </section>
      </main>

      {/* Pastki boshqaruv */}
      <footer
        className={cn(
          'flex shrink-0 items-end gap-6 px-[4vw] pb-[3.5vh] pt-[2vh] transition-opacity duration-500',
          hideChrome && 'opacity-30',
        )}
      >
        <nav className="flex min-w-0 flex-1 gap-[1.2vw]" aria-label="Sahnalar">
          {scenes.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setIdx(i)}
              aria-current={i === current ? 'step' : undefined}
              className="group min-w-0 flex-1 text-left cursor-pointer"
            >
              <span className="relative block h-[3px] overflow-hidden rounded-full bg-white/15">
                {i < current && <span className="absolute inset-0 bg-white/70" />}
                {i === current && (
                  <span
                    key={`${current}-${prefs.dur}-${prefs.preset}`}
                    className="absolute inset-0 origin-left bg-white"
                    style={{
                      animation: `pres-progress ${prefs.dur}s linear forwards`,
                      animationPlayState: playing ? 'running' : 'paused',
                    }}
                    onAnimationEnd={next}
                  />
                )}
              </span>
              <span
                className={cn(
                  'mt-3 block truncate text-[clamp(15px,1.15vw,20px)] font-semibold transition-colors',
                  i === current ? 'text-white' : 'text-white/55 group-hover:text-white/85',
                )}
              >
                {s.tab}
              </span>
            </button>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <StageButton label="Oldingi sahna (←)" onClick={prev}>
            <ChevronLeft className="h-5 w-5" />
          </StageButton>
          <StageButton
            label={playing ? 'To‘xtatish (Bo‘sh joy)' : 'Davom ettirish (Bo‘sh joy)'}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </StageButton>
          <StageButton label="Keyingi sahna (→)" onClick={next}>
            <ChevronRight className="h-5 w-5" />
          </StageButton>
          <button
            type="button"
            title="Har sahna davomiyligi"
            onClick={() => {
              const i = DURATIONS.indexOf(prefs.dur as (typeof DURATIONS)[number]);
              updatePrefs({ dur: DURATIONS[(i + 1) % DURATIONS.length] });
            }}
            className="h-11 rounded-full bg-white/[0.08] px-4 text-[15px] font-semibold ring-1 ring-white/10 hover:bg-white/15 cursor-pointer"
          >
            {prefs.dur} soniya
          </button>
          <StageButton
            label={prefs.mapType === 'yandex#satellite' ? 'Sxema xarita' : 'Sputnik xarita'}
            onClick={() =>
              updatePrefs({
                mapType: prefs.mapType === 'yandex#satellite' ? 'yandex#map' : 'yandex#satellite',
              })
            }
          >
            {prefs.mapType === 'yandex#satellite' ? (
              <MapIcon className="h-5 w-5" />
            ) : (
              <Satellite className="h-5 w-5" />
            )}
          </StageButton>
          {scene && (
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement)
                  void document.exitFullscreen().catch(() => undefined);
                navigate(scene.link);
              }}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-white/[0.08] px-4 text-[15px] font-semibold ring-1 ring-white/10 hover:bg-white/15 cursor-pointer"
            >
              Batafsil
              <ExternalLink className="h-4 w-4 text-white/60" />
            </button>
          )}
          <StageButton
            label={fullscreen ? 'To‘liq ekrandan chiqish (F)' : 'To‘liq ekran (F)'}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </StageButton>
          <StageButton label="Taqdimotdan chiqish (Esc)" onClick={exit}>
            <X className="h-5 w-5" />
          </StageButton>
        </div>
      </footer>
    </div>
  );
}

function StageButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.08] ring-1 ring-white/10 transition-colors hover:bg-white/15 cursor-pointer"
    >
      {children}
    </button>
  );
}

export default PresentationPage;
