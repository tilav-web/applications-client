import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Map as MapIcon,
  MapPin,
  Maximize,
  Minimize,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Satellite,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { normName } from '@/components/comparison/comparison-utils';
import { listColumns } from '@/components/presentation/list-columns';
import { PresentationBackdropPicker } from '@/components/presentation/presentation-backdrop-picker';
import {
  type BackdropKey,
  DEFAULT_BACKDROP,
  nextBackdrop,
  parseBackdrop,
} from '@/components/presentation/presentation-backdrops';
import { PresentationMap, type StageMapType } from '@/components/presentation/presentation-map';
import {
  PresentationMap3D,
  type PresentationMap3DHandle,
} from '@/components/presentation/presentation-map-3d';
import { PresentationOutcomes } from '@/components/presentation/presentation-outcomes';
import {
  buildScenes,
  formatValue,
  type MapValue,
  type PeriodPreset,
  type Scene,
  SCENE_KEYS,
  type SceneTone,
} from '@/components/presentation/presentation-scenes';
import { STAGE } from '@/components/presentation/presentation-stage';
import { PresentationTiles } from '@/components/presentation/presentation-tiles';
import { PresentationVictims } from '@/components/presentation/presentation-victims';
import { OccupationIcon } from '@/components/ui/occupation-icon';
import { usePeriodStats } from '@/hooks/use-period-stats';
import { useUrlParam } from '@/hooks/use-url-param';
import {
  createDefaultWeekSelection,
  formatLocalDateISO,
  resolveCalendarPeriodParams,
} from '@/lib/date';
import { resolveComparison } from '@/lib/period-compare';
import { oneOf } from '@/lib/url-parsers';
import { cn } from '@/lib/utils';

/**
 * Taqdimot (rahbar rejimi) — tadbir, majlis va devordagi monitor uchun to'liq ekranli sahifa.
 * Sahnalar o'zi aylanadi; ma'lumot har daqiqada yangilanadi.
 * Boshqaruv: ← → (sahna), Bo'sh joy (to'xtatish), F (to'liq ekran), B (keyingi fon), Esc (chiqish).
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

// Davr saqlanmaydi: taqdimot har doim "Bugun" dan boshlanadi
interface Prefs {
  dur: number;
  mapType: StageMapType;
  scenery: BackdropKey;
}
const DEFAULT_PREFS: Prefs = {
  dur: 10,
  mapType: 'yandex#satellite',
  scenery: DEFAULT_BACKDROP,
};

function readPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      dur: DURATIONS.includes(p.dur as (typeof DURATIONS)[number]) ? (p.dur as number) : 10,
      mapType: p.mapType === 'yandex#map' ? 'yandex#map' : 'yandex#satellite',
      scenery: parseBackdrop(p.scenery),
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

const EMPTY_MAP: ReadonlyMap<string, MapValue> = new Map();

export function PresentationPage() {
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement>(null);
  const mapSlotRef = useRef<HTMLDivElement>(null);
  const map3dRef = useRef<PresentationMap3DHandle>(null);
  // 3D xarita (namunadagi kabi); WebGL yoki modul bo'lmasa Yandex xaritasiga qaytiladi
  const [map3dFailed, setMap3dFailed] = useState(false);
  const use3d = !map3dFailed;
  const onMap3dUnavailable = useCallback(() => setMap3dFailed(true), []);
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  // Davr, tuman va sahna URL'da: "Ortga" oldingisiga qaytaradi
  const [preset, setPreset] = useUrlParam<PeriodPreset>('period', 'day', {
    parse: oneOf<PeriodPreset>('day', 'week', 'month', 'year'),
  });
  // Xaritadan tanlangan tuman — barcha sahnalar shu tuman bo'yicha hisoblanadi
  const [districtParam, setDistrictParam] = useUrlParam('district', '');
  const district = districtParam || null;
  const setDistrict = useCallback(
    (name: string | null) => setDistrictParam(name ?? ''),
    [setDistrictParam],
  );
  // ?scene=loss — kerakli sahnadan ochish
  const [sceneKey, setSceneKey] = useUrlParam<Scene['key']>('scene', SCENE_KEYS[0], {
    parse: oneOf<Scene['key']>(...SCENE_KEYS),
  });
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [idle, setIdle] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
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
  // "Oy" va "Yil" o'rniga aniq oy nomi va yil: Kun · Hafta · Dekabr · 2026
  const presets = useMemo(() => {
    const month = MONTHS_GEN[now.getMonth()];
    const labels: Record<PeriodPreset, string> = {
      day: 'Kun',
      week: 'Hafta',
      month: month.charAt(0).toUpperCase() + month.slice(1),
      year: String(now.getFullYear()),
    };
    return PRESETS.map((p) => ({ ...p, label: labels[p.key] }));
  }, [now]);
  const cmp = useStageRange(preset, today);
  const A = usePeriodStats(cmp?.primary ?? null, { refetchInterval: 60_000 });
  const B = usePeriodStats(cmp?.compare ?? null, { refetchInterval: 5 * 60_000 });

  // Hodimga biriktirilgan hududdan tashqaridagi tuman tanlanmaydi
  const selected = useMemo(() => {
    if (!district) return null;
    if (!A.scoped?.length) return district;
    const key = normName(district);
    return A.scoped.some((n) => normName(n) === key) ? district : null;
  }, [district, A.scoped]);

  const scenes: Scene[] = useMemo(
    () =>
      cmp
        ? buildScenes({
            preset: preset,
            primary: cmp.primary,
            compare: cmp.compare,
            a: A.set,
            b: B.set,
            reportA: A.report,
            reportB: B.report,
            district: selected,
            mahallasA: A.neighborhoods,
            mahallasB: B.neighborhoods,
            occupationsA: A.occupations,
            occupationsB: B.occupations,
            victimsA: A.victims,
            victimsB: B.victims,
            awarenessA: A.awareness,
            articlesA: A.articles,
            articlesB: B.articles,
            outcomesA: A.outcomes,
          })
        : [],
    [
      cmp,
      preset,
      A.set,
      B.set,
      A.report,
      B.report,
      selected,
      A.neighborhoods,
      B.neighborhoods,
      A.occupations,
      B.occupations,
      A.victims,
      B.victims,
      A.awareness,
      A.articles,
      B.articles,
      A.outcomes,
    ],
  );
  const count = scenes.length;
  // Oxirgi sahna so'ralgan, lekin sahnalar kamroq bo'lsa — mavjudining oxirgisi
  const sceneIndex = scenes.findIndex((s) => s.key === sceneKey);
  const current =
    sceneIndex >= 0 ? sceneIndex : sceneKey === SCENE_KEYS.at(-1) && count ? count - 1 : 0;
  const scene = scenes[current];

  // Davr sahnalari tugasa — keyingi davrga (Bugun → Hafta → Oy → Yil → Bugun)
  const shiftPreset = useCallback(
    (step: 1 | -1, replace: boolean) => {
      setPreset(
        (p) => {
          const i = PRESETS.findIndex((x) => x.key === p);
          return PRESETS[(i + step + PRESETS.length) % PRESETS.length].key;
        },
        { replace },
      );
    },
    [setPreset],
  );
  // `auto` — sahna o'zi almashdi: tarixga yozuv qo'shilmaydi
  const next = useCallback(
    (auto = false) => {
      if (!count) return;
      if (current + 1 < count) setSceneKey(scenes[current + 1].key, { replace: auto });
      else {
        shiftPreset(1, auto);
        setSceneKey(SCENE_KEYS[0], { replace: auto });
      }
    },
    [count, current, scenes, shiftPreset, setSceneKey],
  );
  const prev = useCallback(() => {
    if (!count) return;
    if (current > 0) setSceneKey(scenes[current - 1].key);
    else {
      shiftPreset(-1, false);
      setSceneKey(SCENE_KEYS[SCENE_KEYS.length - 1]);
    }
  }, [count, current, scenes, shiftPreset, setSceneKey]);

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
  const cycleScenery = useCallback(
    () => updatePrefs({ scenery: nextBackdrop(prefs.scenery) }),
    [prefs.scenery, updatePrefs],
  );
  const keysRef = useRef({
    next,
    prev,
    toggleFullscreen,
    exit,
    selected,
    pickerOpen,
    cycleScenery,
  });
  useEffect(() => {
    keysRef.current = {
      next,
      prev,
      toggleFullscreen,
      exit,
      selected,
      pickerOpen,
      cycleScenery,
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input,select,textarea')) return;
      const k = keysRef.current;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') k.next();
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') k.prev();
      else if (e.key === ' ') setPlaying((p) => !p);
      else if (e.key === 'f' || e.key === 'F') k.toggleFullscreen();
      else if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey) k.cycleScenery();
      // Esc: avval fon oynasi yopiladi, so'ng tuman tanlovi bekor qilinadi, keyin taqdimotdan chiqiladi
      else if (e.key === 'Escape' && k.pickerOpen) setPickerOpen(false);
      else if (e.key === 'Escape' && k.selected) setDistrict(null);
      else if (e.key === 'Escape' && !document.fullscreenElement) k.exit();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setDistrict]);

  const scopeName = selected
    ? selected
    : A.scoped?.length === 1
      ? A.scoped[0]
      : A.scoped?.length
        ? 'Biriktirilgan hududlar'
        : 'Qashqadaryo viloyati';
  const dateLine = `${now.getDate()}-${MONTHS_GEN[now.getMonth()]}, ${scopeName}`;
  const hideChrome = idle && playing && !pickerOpen;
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
      {use3d && (
        <PresentationMap3D
          values={scene?.map ?? EMPTY_MAP}
          scale={scene?.scale}
          highlight={scene?.highlight}
          allowedDistrictNames={A.scoped}
          night={prefs.mapType === 'yandex#map'}
          scenery={prefs.scenery}
          anchorRef={mapSlotRef}
          backdrop={STAGE.bg}
          onUnavailable={onMap3dUnavailable}
          selected={selected}
          onSelect={setDistrict}
          handleRef={map3dRef}
        />
      )}

      {/* Yuqori qator */}
      <header className="relative z-10 flex shrink-0 items-center gap-4 px-[4vw] pt-[3.2vh]">
        <img
          src="/photo_2026-11-30_09-54-11.jpg"
          alt="E-cyber logotipi"
          className="h-14 w-14 rounded-full object-cover ring-1 ring-white/20"
        />
        <div className="min-w-0">
          <div className="text-[26px] font-bold leading-tight tracking-tight">E-cyber</div>
          <div className="truncate text-[17px] text-white/70">{dateLine}</div>
        </div>
        {selected && (
          <button
            type="button"
            onClick={() => setDistrict(null)}
            title="Butun hududga qaytish (Esc)"
            className="ml-2 inline-flex h-10 max-w-[40vw] items-center gap-2 rounded-full bg-white px-4 text-[15px] font-semibold text-black shadow-lg transition-colors hover:bg-white/85 cursor-pointer"
            data-testid="presentation-district-chip"
          >
            <MapPin className="h-4 w-4 shrink-0" />
            <span className="truncate">{selected}</span>
            <X className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
            <span className="sr-only">— tanlovni bekor qilish</span>
          </button>
        )}
        <div
          className={cn(
            'ml-auto flex items-center gap-1 rounded-full bg-white/[0.07] p-1 ring-1 ring-white/10 transition-opacity duration-500',
            hideChrome && 'opacity-0',
          )}
          role="group"
          aria-label="Davr"
        >
          {presets.map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={preset === p.key}
              // Davr almashganda joriy sahnada qolinadi (masalan, Usullar → Usullar)
              onClick={() => setPreset(p.key)}
              className={cn(
                'h-9 rounded-full px-4 text-[15px] font-semibold transition-colors cursor-pointer',
                preset === p.key ? 'bg-white text-black' : 'text-white/70 hover:text-white',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="ml-[1.5vw] text-[clamp(32px,min(3.4vw,7vh),64px)] font-bold leading-none tabular-nums tracking-tight">
          {p2(now.getHours())}:{p2(now.getMinutes())}
        </div>
        <div className={cn('ml-[1vw] transition-opacity duration-500', hideChrome && 'opacity-0')}>
          <StageButton label="Taqdimotdan chiqish (Esc)" onClick={exit}>
            <X className="h-5 w-5" />
          </StageButton>
        </div>
      </header>

      {/* Sahna */}
      <main className="relative z-10 grid min-h-0 flex-1 grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] grid-rows-[minmax(0,1fr)] gap-[2vw] px-[4vw] max-md:grid-cols-1 max-md:grid-rows-[auto_minmax(0,1fr)]">
        <section
          className={cn(
            'flex min-h-0 min-w-0 flex-col justify-center overflow-hidden',
            scene?.victims ? 'py-[1vh]' : 'py-[3vh]',
          )}
          aria-live="polite"
        >
          {loading || !scene ? (
            <div className="flex items-center gap-3 text-xl text-white/60">
              <Loader2 className="h-6 w-6 animate-spin" />
              Ma’lumot yuklanmoqda…
            </div>
          ) : (
            <div
              key={`${scene.key}-${preset}-${selected ?? ''}`}
              className="flex max-h-full min-h-0 flex-col animate-in fade-in slide-in-from-bottom-3 duration-500"
            >
              <h1 className="shrink-0 text-[clamp(22px,min(2.6vw,4.6vh),46px)] font-semibold leading-tight tracking-tight">
                {scene.title}
              </h1>
              {scene.value ? (
                <div
                  className="mt-[1.5vh] shrink-0 font-bold leading-[0.9] tracking-[-0.04em] tabular-nums"
                  style={{
                    fontSize:
                      scene.value.format === 'money'
                        ? 'clamp(44px, min(8.5vw, 15vh), 168px)'
                        : 'clamp(56px, min(12vw, 21vh), 230px)',
                  }}
                  data-testid="presentation-value"
                >
                  {formatValue(scene.value.n, scene.value.format)}
                </div>
              ) : scene.big ? (
                <div
                  className="mt-[2vh] line-clamp-4 shrink-0 font-bold leading-[1.02] tracking-[-0.03em] [overflow-wrap:anywhere]"
                  style={{ fontSize: bigTextSize(scene.big, scene.scroll) }}
                >
                  {scene.big}
                </div>
              ) : null}
              <p
                className={cn(
                  'max-w-[40ch] shrink-0 font-semibold leading-snug',
                  scene.scroll || scene.victims
                    ? 'mt-[1.8vh] text-[clamp(14px,min(1.45vw,2.6vh),26px)]'
                    : 'mt-[2.5vh] text-[clamp(16px,min(1.75vw,3.2vh),32px)]',
                )}
                style={{ color: TONE_COLOR[scene.tone] }}
              >
                {scene.note}
              </p>

              {scene.victims && <PresentationVictims data={scene.victims} />}

              {scene.list.length > 0 && (
                <div
                  className={cn(
                    'flex min-h-0 flex-col',
                    !scene.twoColumns && 'max-w-[760px]',
                    scene.scroll ? 'mt-[3vh]' : 'mt-[4vh]',
                  )}
                >
                  <h2 className="mb-3 flex shrink-0 items-baseline gap-3 text-[clamp(14px,min(1.25vw,2.3vh),22px)] font-semibold text-white/80">
                    <span className="truncate">{scene.listTitle}</span>
                    {scene.scroll && (
                      <span className="shrink-0 text-[0.8em] font-medium text-white/50">
                        {scene.list.length} ta
                      </span>
                    )}
                  </h2>
                  <ul
                    className={cn(
                      scene.scroll
                        ? 'min-h-0 overflow-y-auto overscroll-contain pr-3 [scrollbar-color:rgba(255,255,255,0.28)_transparent] [scrollbar-width:thin]'
                        : 'space-y-[1.3vh]',
                      scene.scroll &&
                        (scene.twoColumns
                          ? 'grid grid-flow-col grid-cols-2 gap-x-[2.2vw] gap-y-[1vh]'
                          : 'space-y-[0.9vh]'),
                      // 16 tagacha (tumanlar) ikki ustunda to'liq sig'adi — pastki xiralik kerak emas
                      scene.scroll &&
                        !(scene.twoColumns && scene.list.length <= 16) &&
                        'pb-[2vh] [mask-image:linear-gradient(to_bottom,black_calc(100%-3vh),transparent)]',
                    )}
                    style={
                      scene.twoColumns
                        ? {
                            gridTemplateRows: `repeat(${Math.ceil(scene.list.length / 2)}, auto)`,
                          }
                        : undefined
                    }
                    data-testid="presentation-list"
                  >
                    {scene.list.map((item) => (
                      <li
                        key={item.label}
                        className={cn(
                          'grid items-center',
                          scene.twoColumns ? 'gap-2.5' : 'gap-4',
                          scene.scroll
                            ? 'text-[clamp(13px,min(1.2vw,2.2vh),22px)]'
                            : 'text-[clamp(14px,min(1.4vw,2.6vh),26px)]',
                        )}
                        style={{ gridTemplateColumns: listColumns(scene.list, !!scene.twoColumns) }}
                      >
                        <span
                          className={cn(
                            'flex items-center justify-center rounded-full font-bold tabular-nums',
                            scene.twoColumns
                              ? 'h-[1.6em] w-[1.6em] text-[0.8em]'
                              : 'h-8 w-8 text-[15px]',
                            item.rank
                              ? item.hot
                                ? 'bg-white text-black'
                                : 'bg-white/10'
                              : 'hidden',
                          )}
                        >
                          {item.rank}
                        </span>
                        <span
                          className={cn(
                            'flex min-w-0 items-center gap-2',
                            !item.rank && 'col-span-2',
                          )}
                        >
                          {item.icon && (
                            <OccupationIcon
                              icon={item.icon}
                              className="h-[1.1em] w-[1.1em] shrink-0 text-white/70"
                            />
                          )}
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="h-2 overflow-hidden rounded-full bg-white/10">
                          {item.bar !== null && (
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${Math.max(3, item.bar)}%`,
                                background: item.color ?? (item.hot ? STAGE.bad : STAGE.accent),
                              }}
                            />
                          )}
                        </span>
                        <b className="whitespace-nowrap text-right font-bold tabular-nums">
                          {item.value}
                        </b>
                        {item.delta && (
                          <span
                            className="whitespace-nowrap text-right text-[0.85em] font-semibold tabular-nums"
                            style={{ color: TONE_COLOR[item.delta.tone] }}
                          >
                            {item.delta.text}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="my-[2vh] flex min-h-0 flex-col gap-[1.6vh] max-md:min-h-[240px]">
          <div
            ref={mapSlotRef}
            className={cn(
              'relative min-h-0 flex-1',
              use3d
                ? 'cursor-grab active:cursor-grabbing'
                : 'overflow-hidden rounded-[28px] ring-1 ring-white/10',
            )}
            title={
              use3d
                ? 'Tumanni tanlash uchun bosing. Ushlab aylantiring, g‘ildirak bilan yaqinlashtiring, ikki marta bosing — asl holat'
                : 'Tumanni tanlash uchun bosing'
            }
          >
            {!use3d && scene && (
              <PresentationMap
                values={scene.map}
                highlight={scene.highlight}
                allowedDistrictNames={A.scoped}
                mapType={prefs.mapType}
                sceneKey={`${scene.key}-${current}-${selected ?? ''}`}
                onSelect={setDistrict}
              />
            )}
          </div>
          {scene?.outcomes && scene.outcomes.length > 0 && (
            <PresentationOutcomes
              key={`${scene.key}-${preset}-${selected ?? ''}`}
              groups={scene.outcomes}
            />
          )}
          {scene?.tiles && scene.tiles.length > 0 && (
            <PresentationTiles
              key={`${scene.key}-${preset}-${selected ?? ''}`}
              title="Kasb toifasi"
              unknown={scene.victims?.occupationUnknown ?? 0}
              tiles={scene.tiles}
            />
          )}
        </section>
      </main>

      {/* Pastki boshqaruv */}
      <footer
        className={cn(
          'relative z-10 flex shrink-0 flex-wrap items-end gap-x-[1.5vw] gap-y-3 px-[4vw] pb-[3.5vh] pt-[2vh] transition-opacity duration-500',
          hideChrome && 'opacity-30',
        )}
      >
        <nav className="flex min-w-[min(100%,560px)] flex-1 gap-[0.6vw]" aria-label="Sahnalar">
          {scenes.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setSceneKey(s.key)}
              aria-current={i === current ? 'step' : undefined}
              className={cn(
                'group min-w-0 flex-auto rounded-xl px-2 pb-2 pt-2.5 2xl:px-3 text-left transition-colors cursor-pointer',
                i === current ? 'bg-white/[0.12] ring-1 ring-white/25' : 'hover:bg-white/[0.05]',
              )}
            >
              <span
                className={cn(
                  'relative block overflow-hidden rounded-full',
                  i === current ? 'h-[5px] bg-white/30' : 'h-[3px] bg-white/15',
                )}
              >
                {i < current && <span className="absolute inset-0 bg-white/35" />}
                {i === current && (
                  <span
                    key={`${current}-${prefs.dur}-${preset}`}
                    className="absolute inset-0 origin-left bg-white"
                    style={{
                      animation: `pres-progress ${prefs.dur}s linear forwards`,
                      animationPlayState: playing ? 'running' : 'paused',
                    }}
                    onAnimationEnd={() => next(true)}
                  />
                )}
              </span>
              <span
                className={cn(
                  'mt-2 block truncate text-[clamp(12px,min(1.05vw,2.2vh),20px)] transition-colors',
                  i === current
                    ? 'font-bold text-white'
                    : i < current
                      ? 'font-semibold text-white/45 group-hover:text-white/85'
                      : 'font-semibold text-white/60 group-hover:text-white/85',
                )}
              >
                {s.tab}
              </span>
            </button>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 2xl:gap-2">
          <StageButton label="Oldingi sahna (←)" onClick={prev}>
            <ChevronLeft className="h-5 w-5" />
          </StageButton>
          <StageButton
            label={playing ? 'To‘xtatish (Bo‘sh joy)' : 'Davom ettirish (Bo‘sh joy)'}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </StageButton>
          <StageButton label="Keyingi sahna (→)" onClick={() => next()}>
            <ChevronRight className="h-5 w-5" />
          </StageButton>
          <button
            type="button"
            title="Har sahna davomiyligi"
            onClick={() => {
              const i = DURATIONS.indexOf(prefs.dur as (typeof DURATIONS)[number]);
              updatePrefs({ dur: DURATIONS[(i + 1) % DURATIONS.length] });
            }}
            className="h-10 rounded-full bg-white/[0.08] px-3 text-[14px] 2xl:h-11 2xl:px-4 2xl:text-[15px] font-semibold ring-1 ring-white/10 hover:bg-white/15 cursor-pointer"
          >
            {prefs.dur} soniya
          </button>
          <StageButton
            label={
              use3d
                ? prefs.mapType === 'yandex#map'
                  ? 'Kunduzgi xarita'
                  : 'Tungi xarita'
                : prefs.mapType === 'yandex#satellite'
                  ? 'Sxema xarita'
                  : 'Sputnik xarita'
            }
            onClick={() =>
              updatePrefs({
                mapType: prefs.mapType === 'yandex#satellite' ? 'yandex#map' : 'yandex#satellite',
              })
            }
          >
            {use3d ? (
              prefs.mapType === 'yandex#map' ? (
                <Sun className="h-5 w-5" />
              ) : (
                <Moon className="h-5 w-5" />
              )
            ) : prefs.mapType === 'yandex#satellite' ? (
              <MapIcon className="h-5 w-5" />
            ) : (
              <Satellite className="h-5 w-5" />
            )}
          </StageButton>
          {use3d && (
            <>
              <PresentationBackdropPicker
                value={prefs.scenery}
                onChange={(scenery) => updatePrefs({ scenery })}
                open={pickerOpen}
                onOpenChange={setPickerOpen}
              />
              <StageButton label="Uzoqlashtirish" onClick={() => map3dRef.current?.zoom(1 / 1.3)}>
                <ZoomOut className="h-5 w-5" />
              </StageButton>
              <StageButton label="Yaqinlashtirish" onClick={() => map3dRef.current?.zoom(1.3)}>
                <ZoomIn className="h-5 w-5" />
              </StageButton>
            </>
          )}
          <StageButton
            label={fullscreen ? 'To‘liq ekrandan chiqish (F)' : 'To‘liq ekran (F)'}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </StageButton>
          {use3d && (
            <StageButton
              label="Xaritani asl holatga qaytarish"
              onClick={() => map3dRef.current?.reset()}
            >
              <RotateCcw className="h-5 w-5" />
            </StageButton>
          )}
        </div>
      </footer>
    </div>
  );
}

/** Uzun matnli sahna (masalan, usul nomi) — uzunligiga qarab shrift kichrayadi, balandlikka ham sig'adi */
function bigTextSize(text: string | undefined, compact = false): string {
  const len = text?.length ?? 0;
  // Uzun ro'yxatli sahna — katta yozuv kichikroq, ro'yxatga joy qolsin
  if (compact)
    return len <= 18 ? 'clamp(30px, min(4.2vw, 8vh), 80px)' : 'clamp(24px, min(3vw, 5.4vh), 60px)';
  if (len <= 18) return 'clamp(36px, min(5.2vw, 10vh), 100px)';
  if (len <= 40) return 'clamp(30px, min(4.2vw, 7.5vh), 84px)';
  return 'clamp(26px, min(3.3vw, 5.6vh), 68px)';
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
      className="flex h-10 w-10 shrink-0 items-center 2xl:h-11 2xl:w-11 justify-center rounded-full bg-white/[0.08] ring-1 ring-white/10 transition-colors hover:bg-white/15 cursor-pointer"
    >
      {children}
    </button>
  );
}

export default PresentationPage;
