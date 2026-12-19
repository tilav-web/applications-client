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
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

export function normalizeHex(v: unknown): string | null {
  return typeof v === 'string' && HEX_RE.test(v.trim()) ? v.trim().toUpperCase() : null;
}

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

/** sRGB HEX → OKLCH */
export function hexToOklch(hex: string): Oklch {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  const r = lin((n >> 16) & 255);
  const g = lin((n >> 8) & 255);
  const b = lin(n & 255);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  const c = Math.sqrt(A * A + B * B);
  const h = c < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
}

/** Aniq fon rangi tanlanganda rejim shu rang yorug'ligidan kelib chiqadi (matn o'qilishi uchun). */
export function modeForBgColor(hex: string | null | undefined): ThemeMode | null {
  const h = normalizeHex(hex);
  if (!h) return null;
  return hexToOklch(h).l < 0.6 ? 'dark' : 'light';
}

/** Aniq fon rangi bilan bekor qilinadigan tokenlar (tozalanganda `<html>` style'idan olib tashlanadi). */
export const BG_OVERRIDE_KEYS = [
  '--background',
  '--foreground',
  '--card',
  '--popover',
  '--secondary',
  '--secondary-foreground',
  '--muted',
  '--muted-foreground',
  '--border',
  '--input',
  '--sidebar',
  '--sidebar-border',
] as const;

function ok(l: number, c: number, h: number): string {
  const L = Math.min(1, Math.max(0, l));
  return `oklch(${L.toFixed(3)} ${Math.max(0, c).toFixed(3)} ${round(h)})`;
}

function bgColorVars(hex: string): Record<string, string> {
  const { l, c, h } = hexToOklch(hex);
  const tc = Math.min(c, 0.03);
  if (l < 0.6) {
    // To'q fon: ustki qatlamlar biroz ochroq, matn oq
    const dc = c * 0.9;
    return {
      '--background': ok(l, c, h),
      '--sidebar': ok(l + 0.02, dc, h),
      '--card': ok(l + 0.035, dc, h),
      '--popover': ok(l + 0.055, dc, h),
      '--muted': ok(l + 0.07, dc, h),
      '--secondary': ok(l + 0.09, dc, h),
      '--sidebar-border': ok(l + 0.1, dc, h),
      '--border': ok(l + 0.14, dc, h),
      '--input': ok(l + 0.155, dc, h),
      '--foreground': ok(0.97, Math.min(c, 0.015), h),
      '--secondary-foreground': ok(0.93, tc, h),
      '--muted-foreground': ok(l < 0.35 ? 0.72 : 0.82, tc, h),
    };
  }
  // Och fon: kartalar ochroq (oqqa yaqin), chegaralar to'qroq, matn qora
  const cardL = l >= 0.96 ? l : Math.min(1, l + 0.035);
  return {
    '--background': ok(l, c, h),
    '--sidebar': ok(Math.min(1, l + 0.015), c, h),
    '--card': ok(cardL, c * 0.7, h),
    '--popover': ok(cardL, c * 0.7, h),
    '--muted': ok(l - 0.025, c, h),
    '--secondary': ok(l - 0.035, c, h),
    '--sidebar-border': ok(l - 0.08, c, h),
    '--border': ok(l - 0.1, c, h),
    '--input': ok(l - 0.12, c, h),
    '--foreground': ok(0.17, Math.min(c, 0.025), h),
    '--secondary-foreground': ok(0.25, tc, h),
    '--muted-foreground': ok(l > 0.8 ? 0.45 : 0.32, tc, h),
  };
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

  // Asosiy rang uchun aniq HEX tanlangan bo'lsa — aynan shu rang ishlatiladi
  const exact = input.accent === 'custom' ? normalizeHex(input.customColor) : null;
  const exactVars: Record<string, string> = {};
  let accentHue = hue;
  if (exact) {
    const o = hexToOklch(exact);
    accentHue = o.c < 0.01 ? hue : o.h;
    const fg = o.l > 0.7 ? `oklch(0.18 0.03 ${round(accentHue)})` : WHITE_TEXT;
    Object.assign(exactVars, {
      '--h': String(round(accentHue)),
      '--cs': String(round(o.c / 0.23)),
      '--pl': String(round(o.l)),
      '--pd': String(round(o.l)),
      '--pfg-l': fg,
      '--pfg-d': fg,
    });
  }
  const bgExact = normalizeHex(input.bgColor);

  return {
    ...baseVars(),
    ...exactVars,
    ...(bgExact ? bgColorVars(bgExact) : {}),
    ...(bgExact ? { '--nh': String(round(hexToOklch(bgExact).h)) } : {}),
  };

  function baseVars(): Record<string, string> {
    return {
      '--h': String(round(hue)),
      '--cs': String(chroma),
      '--nh': String(round(input.bgHue == null ? accentHue : clampHue(input.bgHue))),
      '--nk': String(SURFACE_NEUTRAL_CHROMA[input.surface] ?? 1),
      '--bl': String(round(clampBgShade(input.bgShade ?? 0) * BG_SHADE_STEP)),
      '--pl': String(lightL),
      '--pd': String(darkL),
      '--pfg-l': darkTextLight ? darkText : WHITE_TEXT,
      '--pfg-d': darkTextDark ? darkText : WHITE_TEXT,
    };
  }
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
  const vars = computeAppearanceVars(input);
  // Aniq fon rangi olib tashlanganda eski inline qiymatlar qolib ketmasin
  for (const key of BG_OVERRIDE_KEYS) {
    if (!(key in vars)) root.style.removeProperty(key);
  }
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
  const v = computeAppearanceVars({ ...input, surface: 'tinted' });
  const l = mode === 'dark' ? v['--pd'] : v['--pl'];
  return `oklch(${l} ${round(0.2 * Number(v['--cs']))} ${v['--h']})`;
}

/** Fon namunasi rangi (panel uchun). */
export function previewBackground(input: AppearanceInput, mode: ThemeMode): string {
  const exact = normalizeHex(input.bgColor);
  if (exact) return exact;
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
