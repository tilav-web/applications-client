/**
 * Yagona mavzu generatori: bir nechta "urug'" rangdan barcha semantik tokenlarni hisoblaydi.
 *
 *   buildTheme({ mode, surface, background, primary }) → { '--background': …, '--success': …, … }
 *
 * Kafolatlar (WCAG):
 *  - asosiy matn fon/kartada ≥ 7:1, ikkinchi darajali matn ≥ 4.5:1;
 *  - holat ranglari (success/warning/danger/info) matn sifatida fon/kartada ≥ 4.5:1;
 *  - asosiy rang fonda ≥ 3:1 (tugma/belgi), ustidagi matn ≥ 4.5:1.
 * Komponentlar faqat token nomlarini ishlatadi (`text-success`, `bg-danger/10` …) —
 * xom palitra (`text-emerald-600`) emas.
 */
import { contrastRatio, ensureContrast, type Oklch, readableOn, toCss } from './color';

export type ThemeSurface = 'neutral' | 'tinted' | 'contrast';

export interface ThemeSeeds {
  /** Fon to'q bo'lsa 'dark' (fon rangidan aniqlanadi). */
  mode: 'dark' | 'light';
  surface: ThemeSurface;
  /** Sahifa foni */
  background: Oklch;
  /** Asosiy (brend) rang — tugmalar, havolalar, faol holatlar */
  primary: Oklch;
}

/** Holat ranglari: tus va to'yinganlik (yorug'lik fonga qarab tanlanadi). */
export const STATUS_HUES = {
  success: { h: 152, c: 0.16 },
  warning: { h: 70, c: 0.16 },
  danger: { h: 25, c: 0.2 },
  info: { h: 235, c: 0.14 },
} as const;

export type StatusName = keyof typeof STATUS_HUES;

/** Generator yozadigan barcha tokenlar (tozalash/tekshiruv uchun). */
export const THEME_TOKEN_KEYS = [
  '--background',
  '--foreground',
  '--card',
  '--popover',
  '--secondary',
  '--secondary-foreground',
  '--muted',
  '--muted-foreground',
  '--accent',
  '--border',
  '--input',
  '--sidebar',
  '--sidebar-border',
  '--sidebar-accent',
  '--primary',
  '--primary-foreground',
  '--destructive',
  '--destructive-foreground',
  '--chart-1',
  '--chart-2',
  '--chart-3',
  '--chart-4',
  '--chart-5',
  ...(['success', 'warning', 'danger', 'info'] as const).flatMap((s) => [
    `--${s}`,
    `--${s}-foreground`,
  ]),
] as const;

const at = (base: Oklch, dl: number, c: number): Oklch => ({
  l: Math.min(1, Math.max(0, base.l + dl)),
  c,
  h: base.h,
});

export function buildTheme(seeds: ThemeSeeds): Record<string, string> {
  const bg = seeds.background;
  const dark = seeds.mode === 'dark';
  const contrast = seeds.surface === 'contrast';
  // Sirt tokenlari to'yinganligi: fon to'yinganligiga mutanosib, lekin yorqin fonda haddan oshmaydi
  const k = (ratio: number) => Math.min(bg.c * ratio, bg.c + 0.012);

  const surfaces: Record<string, Oklch> = dark
    ? {
        background: bg,
        sidebar: at(bg, 0.02, k(1.15)),
        card: at(bg, contrast ? 0.04 : 0.035, k(1.15)),
        popover: at(bg, contrast ? 0.065 : 0.055, k(1.3)),
        muted: at(bg, 0.07, k(1)),
        secondary: at(bg, 0.09, k(1.8)),
        accent: at(bg, 0.11, 0),
        'sidebar-accent': at(bg, 0.105, 0),
        'sidebar-border': at(bg, contrast ? 0.23 : 0.105, k(1.15)),
        border: at(bg, contrast ? 0.29 : 0.14, k(1.3)),
        input: at(bg, contrast ? 0.33 : 0.155, k(1.45)),
      }
    : {
        background: bg,
        sidebar: at(bg, contrast ? -0.025 : 0.018, k(0.6)),
        card: { ...bg, l: Math.max(bg.l, Math.min(1, bg.l + 0.028)), c: k(0.3) },
        popover: { ...bg, l: Math.max(bg.l, Math.min(1, bg.l + 0.028)), c: k(0.3) },
        muted: at(bg, -0.017, k(1.25)),
        secondary: at(bg, -0.027, k(2.5)),
        accent: at(bg, -0.032, 0),
        'sidebar-accent': at(bg, -0.032, 0),
        'sidebar-border': at(bg, contrast ? -0.2 : -0.072, k(1.9)),
        border: at(bg, contrast ? -0.24 : -0.087, k(2.25)),
        input: at(bg, contrast ? -0.3 : -0.112, k(2.5)),
      };

  // Asosiy rang hover foni (accent) — primary tusida, fon yorug'ligiga yaqin
  const p = seeds.primary;
  surfaces.accent = { ...surfaces.accent, c: dark ? 0.05 : 0.04, h: p.h };
  surfaces['sidebar-accent'] = { ...surfaces['sidebar-accent'], c: dark ? 0.06 : 0.045, h: p.h };

  const textBgs = [bg, surfaces.card, surfaces.popover];
  const tc = Math.min(bg.c, 0.03);

  const foreground = ensureContrast(
    {
      l: dark ? (contrast ? 0.99 : 0.965) : contrast ? 0.1 : 0.17,
      c: Math.min(tc, 0.025),
      h: bg.h,
    },
    textBgs,
    7,
  );
  const secondaryFg = ensureContrast(
    { l: dark ? 0.93 : 0.25, c: tc, h: bg.h },
    [surfaces.secondary],
    7,
  );
  const mutedFg = ensureContrast(
    { l: dark ? (contrast ? 0.8 : 0.7) : contrast ? 0.36 : 0.47, c: tc, h: bg.h },
    [...textBgs, surfaces.muted],
    4.5,
  );

  // Asosiy rang fonda ko'rinishi uchun ≥ 3:1
  const primary = ensureContrast(p, [bg, surfaces.card], 3);
  const primaryFg = ensureContrast(readableOn(primary, primary.h), [primary], 4.5);

  const out: Record<string, string> = {};
  for (const [name, color] of Object.entries(surfaces)) out[`--${name}`] = toCss(color);
  out['--foreground'] = toCss(foreground);
  out['--secondary-foreground'] = toCss(secondaryFg);
  out['--muted-foreground'] = toCss(mutedFg);
  out['--primary'] = toCss(primary);
  out['--primary-foreground'] = toCss(primaryFg);

  for (const [name, { h, c }] of Object.entries(STATUS_HUES)) {
    const base: Oklch = { l: dark ? 0.72 : 0.52, c, h };
    const color = ensureContrast(base, textBgs, 4.5);
    const fg = ensureContrast(readableOn(color, h), [color], 4.5);
    out[`--${name}`] = toCss(color);
    out[`--${name}-foreground`] = toCss(fg);
  }
  // Grafik seriyalari: asosiy rang atrofida farqli tuslar, fonda ≥ 3:1
  const chartSeeds: [number, number, number][] = dark
    ? [
        [primary.l, 0, 1],
        [0.72, -35, 0.15],
        [0.78, 45, 0.13],
        [0.68, 90, 0.17],
        [0.6, -12, 0.2],
      ]
    : [
        [primary.l, 0, 1],
        [0.62, -35, 0.16],
        [0.66, 45, 0.14],
        [0.56, 90, 0.18],
        [0.46, -12, 0.2],
      ];
  chartSeeds.forEach(([l, dh, c], i) => {
    const seed: Oklch =
      i === 0
        ? primary
        : { l, c: c * Math.max(0.4, Math.min(1.2, p.c / 0.2)), h: (p.h + dh + 360) % 360 };
    out[`--chart-${i + 1}`] = toCss(ensureContrast(seed, [bg, surfaces.card], 3));
  });
  out['--destructive'] = out['--danger'];
  out['--destructive-foreground'] = out['--danger-foreground'];
  return out;
}

/** Tekshiruv uchun: ikki token orasidagi kontrast (testlarda ishlatiladi). */
export function tokenContrast(a: Oklch, b: Oklch): number {
  return contrastRatio(a, b);
}
