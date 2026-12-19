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
  /** `null` — asosiy rangga mos */
  hue: number | null;
}

export const BG_PRESETS: readonly BgPreset[] = [
  { id: 'auto', label: 'Mos', hue: null },
  { id: 'navy', label: "To'q ko'k", hue: 255 },
  { id: 'slate', label: 'Po‘lat', hue: 220 },
  { id: 'teal', label: 'Firuza', hue: 190 },
  { id: 'green', label: 'Yashil', hue: 150 },
  { id: 'olive', label: 'Zaytun', hue: 110 },
  { id: 'sepia', label: 'Qahva', hue: 60 },
  { id: 'wine', label: 'Bordo', hue: 10 },
  { id: 'plum', label: 'Olxo‘ri', hue: 320 },
  { id: 'purple', label: 'Binafsha', hue: 290 },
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
}

export function clampBgShade(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_BG_SHADE;
  return Math.max(BG_SHADE_MIN, Math.min(BG_SHADE_MAX, Math.round(n)));
}

/** CSS o'zgaruvchilari — `<html>` style'iga yoziladi va index.html dagi erta skript ham shuni qo'llaydi. */
export function computeAppearanceVars(input: AppearanceInput): Record<string, string> {
  const preset =
    input.accent === 'custom' ? undefined : ACCENT_PRESETS.find((p) => p.id === input.accent);
  const hue = clampHue(preset ? preset.hue : input.customHue);
  // Sariq-yashil oraliqda (70–175) yorqin rang ustida oq matn o'qilmaydi
  const yellowish = !preset && hue >= 70 && hue <= 125;
  const greenish = !preset && hue > 125 && hue < 175;
  const chroma = preset?.chroma ?? (yellowish ? 0.85 : greenish ? 0.8 : 1);
  const lightL = preset?.lightL ?? (yellowish ? 0.72 : greenish ? 0.58 : 0.55);
  const darkL = preset?.darkL ?? (yellowish ? 0.8 : greenish ? 0.72 : 0.66);
  const darkTextLight = yellowish;
  const darkTextDark = preset?.darkText ?? (yellowish || greenish || darkL >= 0.75);
  const darkText = `oklch(0.18 0.03 ${round(hue)})`;

  return {
    '--h': String(round(hue)),
    '--cs': String(chroma),
    '--nh': String(round(input.bgHue == null ? hue : clampHue(input.bgHue))),
    '--nk': String(SURFACE_NEUTRAL_CHROMA[input.surface] ?? 1),
    '--bl': String(round(clampBgShade(input.bgShade ?? 0) * BG_SHADE_STEP)),
    '--pl': String(lightL),
    '--pd': String(darkL),
    '--pfg-l': darkTextLight ? darkText : WHITE_TEXT,
    '--pfg-d': darkTextDark ? darkText : WHITE_TEXT,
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
  for (const [name, value] of Object.entries(computeAppearanceVars(input))) {
    root.style.setProperty(name, value);
  }
}

export function previewSwatch(
  input: Pick<AppearanceInput, 'accent' | 'customHue'>,
  mode: ThemeMode,
): string {
  const v = computeAppearanceVars({ ...input, surface: 'tinted' });
  const l = mode === 'dark' ? v['--pd'] : v['--pl'];
  return `oklch(${l} ${round(0.2 * Number(v['--cs']))} ${v['--h']})`;
}

/** Fon namunasi rangi (panel uchun). */
export function previewBackground(input: AppearanceInput, mode: ThemeMode): string {
  const v = computeAppearanceVars(input);
  const nk = Number(v['--nk']);
  const bl = Number(v['--bl']);
  const l = mode === 'dark' ? 0.145 + bl : 0.972 + bl;
  // Namunada tus ko'rinishi uchun to'yinganlik biroz oshiriladi
  const lc = Math.min(1, Math.max(0, l)).toFixed(3);
  return `oklch(${lc} ${(0.03 * Math.max(nk, 0.6)).toFixed(3)} ${v['--nh']})`;
}

function clampHue(h: number): number {
  if (!Number.isFinite(h)) return DEFAULT_CUSTOM_HUE;
  return ((h % 360) + 360) % 360;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
