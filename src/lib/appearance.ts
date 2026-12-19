/**
 * Tizim ko'rinishi (appearance): rejim, asosiy rang (accent) va sirt uslubi.
 *
 * Barcha ranglar `index.css` dagi CSS o'zgaruvchilaridan hisoblanadi:
 *   --h   asosiy rang tusi (hue, 0–360)
 *   --cs  asosiy rang to'yinganlik koeffitsienti (chroma scale)
 *   --nh  neytral (fon/chegara) tusi
 *   --nk  neytral to'yinganlik koeffitsienti (sirt uslubi)
 *   --bl  fon yorug'ligi siljishi (fon/karta/chegara L qiymatiga qo'shiladi)
 *   --pl / --pd        primary yorug'ligi (light / dark rejim)
 *   --pfg-l / --pfg-d  primary ustidagi matn rangi
 * Tailwind `blue|indigo|sky` palitralari ham `--h` ga bog'langan, shuning uchun
 * komponentlardagi `bg-blue-600` kabi klasslar tanlangan rangga avtomatik moslashadi.
 */

import { buildTheme } from './theme/build-theme';
import { hexToOklch, normalizeHex, type Oklch, readableOn } from './theme/color';

export { hexToOklch, normalizeHex, type Oklch };

export type ThemeMode = 'dark' | 'light';
export type ThemePreference = ThemeMode | 'system';
export type SurfaceStyle = 'neutral' | 'tinted' | 'contrast';
export type AccentId =
  'blue' | 'ocean' | 'teal' | 'emerald' | 'indigo' | 'violet' | 'fuchsia' | 'graphite' | 'custom';

export interface AccentPreset {
  id: Exclude<AccentId, 'custom'>;
  label: string;
  hue: number;
  chroma?: number;
  lightL?: number;
  darkL?: number;
  darkText?: boolean;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { id: 'blue', label: "Ko'k", hue: 262.88, lightL: 0.546, darkL: 0.623 },
  { id: 'ocean', label: 'Moviy', hue: 235, lightL: 0.56, darkL: 0.68 },
  { id: 'teal', label: 'Firuza', hue: 195, lightL: 0.55, darkL: 0.7, chroma: 0.75 },
  { id: 'emerald', label: 'Zumrad', hue: 160, lightL: 0.55, darkL: 0.7, chroma: 0.8 },
  { id: 'indigo', label: 'Indigo', hue: 277, lightL: 0.52, darkL: 0.64 },
  { id: 'violet', label: 'Binafsha', hue: 300, lightL: 0.52, darkL: 0.66 },
  { id: 'fuchsia', label: 'Fuksiya', hue: 330, lightL: 0.55, darkL: 0.68 },
  {
    id: 'graphite',
    label: 'Grafit',
    hue: 260,
    chroma: 0.12,
    lightL: 0.36,
    darkL: 0.82,
    darkText: true,
  },
] as const;

export const DEFAULT_ACCENT: AccentId = 'blue';
export const DEFAULT_CUSTOM_HUE = 262;
export const DEFAULT_SURFACE: SurfaceStyle = 'tinted';
/** `null` — fon tusi asosiy rangga ergashadi. */
export const DEFAULT_BG_HUE: number | null = null;
export const DEFAULT_BG_SHADE = 0;
export const BG_SHADE_MIN = -3;
export const BG_SHADE_MAX = 3;
const BG_SHADE_STEP = 0.02;

export interface BgPreset {
  id: string;
  label: string;
  /** `null` — asosiy rangga mos (standart) */
  hex: string | null;
}

/** Tayyor fon ranglari — har biri aniq rang, rejimdan qat'i nazar shu rang ko'rinadi. */
export const BG_PRESETS: readonly BgPreset[] = [
  { id: 'auto', label: 'Mos', hex: null },
  { id: 'black', label: 'Qora', hex: '#0B0C10' },
  { id: 'graphite', label: 'Grafit', hex: '#2B2F38' },
  { id: 'navy', label: "To'q ko'k", hex: '#0F1E3D' },
  { id: 'sea', label: 'Dengiz', hex: '#0B3442' },
  { id: 'forest', label: "O'rmon", hex: '#123524' },
  { id: 'wine', label: 'Bordo', hex: '#3D0F1E' },
  { id: 'plum', label: 'Binafsha', hex: '#2A1545' },
  { id: 'coffee', label: 'Qahva', hex: '#3A2A1C' },
  { id: 'blue', label: "Ko'k", hex: '#1D4ED8' },
  { id: 'white', label: 'Oq', hex: '#FFFFFF' },
  { id: 'cream', label: 'Krem', hex: '#F5EEDC' },
  { id: 'sky', label: 'Osmon', hex: '#DCEBFB' },
  { id: 'mint', label: 'Yalpiz', hex: '#DCF3E6' },
  { id: 'rose', label: 'Pushti', hex: '#FAE1EA' },
] as const;

const SURFACE_NEUTRAL_CHROMA: Record<SurfaceStyle, number> = {
  neutral: 0.2,
  tinted: 1,
  contrast: 0.5,
};

const WHITE_TEXT = 'oklch(0.99 0 0)';

export interface AppearanceInput {
  accent: AccentId;
  customHue: number;
  surface: SurfaceStyle;
  /** Fon tusi; `null`/yo'q — asosiy rang tusi ishlatiladi. */
  bgHue?: number | null;
  /** Fon yorug'ligi: manfiy — to'qroq, musbat — ochroq. */
  bgShade?: number;
  /** Asosiy rang uchun aniq HEX (accent === 'custom' bo'lganda ishlatiladi). */
  customColor?: string | null;
  /** Fon uchun aniq HEX — berilsa barcha sirtlar shu rangdan hisoblanadi. */
  bgColor?: string | null;
  /** Qo'llanadigan rejim; berilmasa fon rangidan, aks holda 'dark'. */
  mode?: ThemeMode;
}

/** Aniq fon rangi tanlanganda rejim shu rang yorug'ligidan kelib chiqadi (matn o'qilishi uchun). */
export function modeForBgColor(hex: string | null | undefined): ThemeMode | null {
  const h = normalizeHex(hex);
  if (!h) return null;
  // Oq matn qora matndan yaxshiroq o'qilsa — to'q rejim (WCAG yorqinligi bo'yicha)
  const bg = hexToOklch(h);
  return readableOn(bg).l > 0.5 ? 'dark' : 'light';
}

export function clampBgShade(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_BG_SHADE;
  return Math.max(BG_SHADE_MIN, Math.min(BG_SHADE_MAX, Math.round(n)));
}

interface ResolvedSeeds {
  mode: ThemeMode;
  primary: Oklch;
  background: Oklch;
  /** Tailwind blue/indigo/sky/slate palitralari uchun (index.css) */
  palette: Record<string, string>;
}

/** Hodim sozlamasidan generator urug'larini hisoblaydi. */
function resolveSeeds(input: AppearanceInput): ResolvedSeeds {
  const mode = input.mode ?? modeForBgColor(input.bgColor) ?? 'dark';
  const preset =
    input.accent === 'custom' ? undefined : ACCENT_PRESETS.find((p) => p.id === input.accent);
  let hue = clampHue(preset ? preset.hue : input.customHue);
  // Sariq-yashil oraliqda (70–175) yorqin rang ustida oq matn o'qilmaydi
  const yellowish = !preset && hue >= 70 && hue <= 125;
  const greenish = !preset && hue > 125 && hue < 175;
  let chroma = preset?.chroma ?? (yellowish ? 0.85 : greenish ? 0.8 : 1);
  let lightL = preset?.lightL ?? (yellowish ? 0.72 : greenish ? 0.58 : 0.55);
  let darkL = preset?.darkL ?? (yellowish ? 0.8 : greenish ? 0.72 : 0.66);
  let primary: Oklch = {
    l: mode === 'dark' ? darkL : lightL,
    c: (mode === 'dark' ? 0.2 : 0.23) * chroma,
    h: hue,
  };

  // Asosiy rang uchun aniq HEX — aynan shu rang
  const exact = input.accent === 'custom' ? normalizeHex(input.customColor) : null;
  if (exact) {
    const o = hexToOklch(exact);
    if (o.c >= 0.01) hue = o.h;
    primary = { ...o, h: hue };
    chroma = o.c / 0.23;
    lightL = o.l;
    darkL = o.l;
  }

  const nk = SURFACE_NEUTRAL_CHROMA[input.surface] ?? 1;
  const bgExact = normalizeHex(input.bgColor);
  let background: Oklch;
  if (bgExact) {
    background = hexToOklch(bgExact);
  } else {
    const shade = clampBgShade(input.bgShade ?? 0) * BG_SHADE_STEP;
    const contrast = input.surface === 'contrast';
    const baseL = mode === 'dark' ? (contrast ? 0.09 : 0.145) : contrast ? 1 : 0.972;
    background = {
      l: Math.min(1, Math.max(0, baseL + shade)),
      c: mode === 'dark' ? 0.014 * nk : contrast ? 0 : 0.008 * nk,
      h: input.bgHue == null ? hue : clampHue(input.bgHue),
    };
  }

  // Primary ustidagi matn (eski palitra o'zgaruvchilari; generator o'zi ham kafolatlaydi)
  const darkText = `oklch(0.18 0.03 ${round(hue)})`;
  const darkTextLight = exact ? lightL > 0.7 : yellowish;
  const darkTextDark = exact
    ? darkL > 0.7
    : (preset?.darkText ?? (yellowish || greenish || darkL >= 0.75));

  return {
    mode,
    primary,
    background,
    palette: {
      '--h': String(round(hue)),
      '--cs': String(round(chroma)),
      '--nh': String(round(background.h)),
      '--nk': String(nk),
      '--pl': String(round3(lightL)),
      '--pd': String(round3(darkL)),
      '--pfg-l': darkTextLight ? darkText : WHITE_TEXT,
      '--pfg-d': darkTextDark ? darkText : WHITE_TEXT,
    },
  };
}

/**
 * CSS o'zgaruvchilari — `<html>` style'iga yoziladi va index.html dagi erta skript ham shuni qo'llaydi.
 * Barcha sirt/matn/holat tokenlari yagona generator (`lib/theme/build-theme.ts`) dan olinadi.
 */
export function computeAppearanceVars(input: AppearanceInput): Record<string, string> {
  const seeds = resolveSeeds(input);
  return {
    ...seeds.palette,
    ...buildTheme({
      mode: seeds.mode,
      surface: input.surface,
      background: seeds.background,
      primary: seeds.primary,
    }),
  };
}

export function resolveThemeMode(pref: ThemePreference): ThemeMode {
  if (pref !== 'system') return pref;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

let transitionTimer: ReturnType<typeof setTimeout> | undefined;

/** `<html>` ga rejim klassi, sirt atributi va rang o'zgaruvchilarini qo'llaydi. */
export function applyAppearance(
  mode: ThemeMode,
  input: AppearanceInput,
  options: { animate?: boolean } = {},
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (options.animate) {
    // Faqat almashtirish paytida qisqa silliq o'tish (doimiy transition sahifalarni sekinlashtiradi)
    root.classList.add('theme-transition');
    clearTimeout(transitionTimer);
    transitionTimer = setTimeout(() => root.classList.remove('theme-transition'), 320);
  }

  root.classList.toggle('dark', mode === 'dark');
  root.style.colorScheme = mode;
  root.dataset.surface = input.surface;
  const vars = computeAppearanceVars({ ...input, mode });
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }
}

export function previewSwatch(
  input: Pick<AppearanceInput, 'accent' | 'customHue' | 'customColor'>,
  mode: ThemeMode,
): string {
  const exact = input.accent === 'custom' ? normalizeHex(input.customColor) : null;
  if (exact) return exact;
  return computeAppearanceVars({ ...input, surface: 'tinted', mode })['--primary'];
}

/** Fon namunasi rangi (panel uchun). */
export function previewBackground(input: AppearanceInput, mode: ThemeMode): string {
  const exact = normalizeHex(input.bgColor);
  if (exact) return exact;
  return computeAppearanceVars({ ...input, mode })['--background'];
}

function clampHue(h: number): number {
  if (!Number.isFinite(h)) return DEFAULT_CUSTOM_HUE;
  return ((h % 360) + 360) % 360;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
