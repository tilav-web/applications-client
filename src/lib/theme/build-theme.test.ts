import { describe, expect, it } from 'vitest';

import { ACCENT_PRESETS, BG_PRESETS, computeAppearanceVars } from '../appearance';
import { THEME_TOKEN_KEYS } from './build-theme';
import { contrastRatio, hexToOklch, type Oklch } from './color';

/** `oklch(L C H)` → Oklch */
function parse(css: string): Oklch {
  const m = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(css);
  if (!m) throw new Error(`oklch emas: ${css}`);
  return { l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) };
}

function themeFor(bgColor: string | null, mode?: 'dark' | 'light', accent = 'blue') {
  return computeAppearanceVars({
    accent: accent as never,
    customHue: 0,
    surface: 'tinted',
    bgColor,
    mode,
  });
}

/** Tasodifiy, lekin takrorlanadigan HEX ranglar */
function seededHexes(n: number): string[] {
  let x = 123456789;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) % 2 ** 31;
    out.push(`#${(x & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`);
  }
  return out;
}

const BACKGROUNDS: (string | null)[] = [
  ...BG_PRESETS.map((p) => p.hex),
  '#FF0000',
  '#FFFF00',
  '#00FF00',
  '#808080',
  '#7F7F00',
  ...seededHexes(40),
];

/**
 * `strict` — standart fonlar: matn ≥ 7:1, qolgan matnlar ≥ 4.5:1.
 * Istalgan fon: o'rta yorqinlikdagi ranglarda (#808080, #FF0000) oq ham, qora ham matn
 * ~5:1 dan oshmaydi — shuning uchun mumkin bo'lgan eng yaxshisi tekshiriladi.
 */
function check(v: Record<string, string>, strict = true) {
  const minFg = strict ? 6.9 : 4;
  const minText = strict ? 4.4 : 3;
  const bg = parse(v['--background']);
  const card = parse(v['--card']);
  const fg = parse(v['--foreground']);
  const muted = parse(v['--muted-foreground']);
  for (const surface of [bg, card]) {
    expect(contrastRatio(fg, surface)).toBeGreaterThanOrEqual(minFg);
    expect(contrastRatio(muted, surface)).toBeGreaterThanOrEqual(minText);
    for (const s of ['success', 'warning', 'danger', 'info']) {
      expect(contrastRatio(parse(v[`--${s}`]), surface)).toBeGreaterThanOrEqual(minText);
    }
  }
  for (const s of ['primary', 'success', 'warning', 'danger', 'info']) {
    expect(contrastRatio(parse(v[`--${s}-foreground`]), parse(v[`--${s}`]))).toBeGreaterThanOrEqual(
      4.4,
    );
  }
}

describe('buildTheme — kontrast kafolati', () => {
  it('barcha tokenlar hosil bo‘ladi', () => {
    const v = themeFor(null, 'dark');
    for (const key of THEME_TOKEN_KEYS) expect(v[key]).toMatch(/^oklch\(/);
  });

  it.each(['dark', 'light'] as const)('standart fon (%s) va barcha asosiy ranglar', (mode) => {
    for (const p of ACCENT_PRESETS) check(themeFor(null, mode, p.id));
  });

  it.each(BACKGROUNDS.filter(Boolean) as string[])('istalgan fon rangi: %s', (hex) => {
    check(themeFor(hex), false);
  });

  it('standart to‘q fon avvalgi qiymatlarga yaqin qoladi', () => {
    const v = themeFor(null, 'dark');
    expect(parse(v['--background']).l).toBeCloseTo(0.145, 2);
    expect(parse(v['--card']).l).toBeCloseTo(0.18, 2);
    expect(parse(v['--border']).l).toBeCloseTo(0.285, 2);
    const l = themeFor(null, 'light');
    expect(parse(l['--background']).l).toBeCloseTo(0.972, 2);
    expect(parse(l['--card']).l).toBeCloseTo(1, 2);
  });

  it('aniq fon rangi aynan fon bo‘ladi', () => {
    const v = themeFor('#3D0F1E');
    const want = hexToOklch('#3D0F1E');
    expect(parse(v['--background']).l).toBeCloseTo(want.l, 2);
  });
});
