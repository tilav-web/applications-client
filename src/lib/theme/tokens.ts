/**
 * CSS o'zgaruvchilarini tushunmaydigan kutubxonalar (Recharts, Yandex Maps, canvas) uchun
 * joriy mavzu tokenlari — tayyor HEX ko'rinishida.
 *
 *   const t = useThemeTokens();
 *   <Line stroke={t.chart[0]} />            // Recharts
 *   fillColor: withAlpha(t.danger, 0.27)     // Yandex Maps (#RRGGBBAA)
 *
 * DOM/SVG elementlarida esa to'g'ridan-to'g'ri `var(--success)` yoki Tailwind klassi ishlatiladi.
 */
import { useMemo } from 'react';

import { computeAppearanceVars } from '@/lib/appearance';
import { useAppStore } from '@/store';

import type { Oklch } from './color';

export interface ThemeTokens {
  mode: 'dark' | 'light';
  background: string;
  foreground: string;
  card: string;
  popover: string;
  border: string;
  muted: string;
  mutedForeground: string;
  primary: string;
  primaryForeground: string;
  success: string;
  successForeground: string;
  warning: string;
  warningForeground: string;
  danger: string;
  dangerForeground: string;
  info: string;
  infoForeground: string;
  /** Grafik seriyalari uchun 5 ta bir-biridan farqli rang */
  chart: readonly string[];
}

const OKLCH_RE = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/;

export function parseOklch(css: string | undefined): Oklch | null {
  const m = css ? OKLCH_RE.exec(css.trim()) : null;
  return m ? { l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) } : null;
}

/** OKLCH → sRGB HEX (gamutdan tashqari qiymatlar qisiladi). */
export function oklchToHex({ l, c, h }: Oklch): string {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  const toByte = (x: number) => {
    const v = Math.min(1, Math.max(0, x));
    const srgb = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(srgb * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${lin.map(toByte).join('')}`.toUpperCase();
}

/** `#RRGGBB` + shaffoflik → `#RRGGBBAA` (Yandex Maps shu formatni qabul qiladi). */
export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 7)}${a}`.toUpperCase();
}

const FALLBACK = '#808080';

/** Generator yozgan o'zgaruvchilardan tokenlar (sof funksiya — testlanadi). */
export function themeTokensFromVars(
  vars: Record<string, string>,
  mode: 'dark' | 'light',
): ThemeTokens {
  const hex = (name: string) => {
    const o = parseOklch(vars[`--${name}`]);
    return o ? oklchToHex(o) : FALLBACK;
  };
  return {
    mode,
    background: hex('background'),
    foreground: hex('foreground'),
    card: hex('card'),
    popover: hex('popover'),
    border: hex('border'),
    muted: hex('muted'),
    mutedForeground: hex('muted-foreground'),
    primary: hex('primary'),
    primaryForeground: hex('primary-foreground'),
    success: hex('success'),
    successForeground: hex('success-foreground'),
    warning: hex('warning'),
    warningForeground: hex('warning-foreground'),
    danger: hex('danger'),
    dangerForeground: hex('danger-foreground'),
    info: hex('info'),
    infoForeground: hex('info-foreground'),
    chart: [1, 2, 3, 4, 5].map((i) => hex(`chart-${i}`)),
  };
}

type StoreSnapshot = Pick<
  ReturnType<typeof useAppStore.getState>,
  'theme' | 'appearanceVars' | 'accent' | 'customHue' | 'surface'
>;

function tokensFromState(s: StoreSnapshot): ThemeTokens {
  // Rehydrate'dan oldin o'zgaruvchilar bo'sh bo'lishi mumkin — standartdan hisoblaymiz
  const vars = s.appearanceVars?.['--background']
    ? s.appearanceVars
    : computeAppearanceVars({
        accent: s.accent,
        customHue: s.customHue,
        surface: s.surface,
        mode: s.theme,
      });
  return themeTokensFromVars(vars, s.theme);
}

let cache: { vars: Record<string, string>; theme: string; tokens: ThemeTokens } | null = null;

/** Hook'siz joylar uchun (modul darajasidagi funksiyalar, Yandex Maps callback'lari). */
export function getThemeTokens(): ThemeTokens {
  const s = useAppStore.getState();
  if (cache && cache.vars === s.appearanceVars && cache.theme === s.theme) return cache.tokens;
  const tokens = tokensFromState(s);
  cache = { vars: s.appearanceVars, theme: s.theme, tokens };
  return tokens;
}

/**
 * Joriy mavzu tokenlari. Mavzu o'zgarganda yangi (barqaror) obyekt qaytadi —
 * shuning uchun `useMemo`/`useEffect` dependency'siga xavfsiz qo'yiladi.
 */
export function useThemeTokens(): ThemeTokens {
  const appearanceVars = useAppStore((s) => s.appearanceVars);
  const theme = useAppStore((s) => s.theme);
  return useMemo(() => {
    void appearanceVars;
    void theme;
    return getThemeTokens();
  }, [appearanceVars, theme]);
}
