import { describe, expect, it } from 'vitest';

import { computeAppearanceVars } from '../appearance';
import { hexToOklch } from './color';
import { oklchToHex, parseOklch, themeTokensFromVars, withAlpha } from './tokens';

describe('theme tokens', () => {
  it('OKLCH ↔ HEX aylanma konvertatsiyasi aniq', () => {
    for (const hex of ['#FFFFFF', '#000000', '#1D4ED8', '#F5EEDC', '#3D0F1E', '#10B981']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });

  it('oklch() matnini o‘qiydi', () => {
    expect(parseOklch('oklch(0.5 0.1 200)')).toEqual({ l: 0.5, c: 0.1, h: 200 });
    expect(parseOklch('var(--x)')).toBeNull();
  });

  it('withAlpha #RRGGBBAA qaytaradi', () => {
    expect(withAlpha('#2563EB', 0.24)).toBe('#2563EB3D');
    expect(withAlpha('#2563eb', 1)).toBe('#2563EBFF');
  });

  it('generator o‘zgaruvchilaridan barcha HEX tokenlar hosil bo‘ladi', () => {
    const vars = computeAppearanceVars({
      accent: 'blue',
      customHue: 0,
      surface: 'tinted',
      mode: 'dark',
    });
    const t = themeTokensFromVars(vars, 'dark');
    for (const v of [t.background, t.foreground, t.primary, t.success, t.danger, ...t.chart]) {
      expect(v).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(new Set(t.chart).size).toBe(5);
  });
});
