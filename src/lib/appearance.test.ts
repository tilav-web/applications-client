import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ACCENT_PRESETS,
  applyAppearance,
  computeAppearanceVars,
  resolveThemeMode,
} from './appearance';

describe('computeAppearanceVars', () => {
  it("standart Ko'k preset avvalgi primary qiymatlarini saqlaydi", () => {
    const v = computeAppearanceVars({ accent: 'blue', customHue: 0, surface: 'tinted' });
    expect(v['--h']).toBe('262.88');
    expect(v['--pl']).toBe('0.546');
    expect(v['--pd']).toBe('0.623');
    expect(v['--nk']).toBe('1');
    expect(v['--pfg-l']).toBe('oklch(0.99 0 0)');
  });

  it("har bir preset uchun barcha o'zgaruvchilar hosil bo'ladi", () => {
    for (const p of ACCENT_PRESETS) {
      const v = computeAppearanceVars({ accent: p.id, customHue: 0, surface: 'neutral' });
      expect(Object.keys(v).sort()).toEqual(
        ['--bl', '--cs', '--h', '--nh', '--nk', '--pd', '--pfg-d', '--pfg-l', '--pl'].sort(),
      );
      expect(Number(v['--h'])).toBeCloseTo(p.hue, 1);
    }
  });

  it("sariq tusda primary ustidagi matn to'q bo'ladi (o'qilishi uchun)", () => {
    const v = computeAppearanceVars({ accent: 'custom', customHue: 95, surface: 'tinted' });
    expect(v['--pfg-l']).toContain('0.18');
    expect(v['--pfg-d']).toContain('0.18');
    expect(Number(v['--pl'])).toBeGreaterThan(0.7);
  });

  it("erkin tus 0–360 oralig'iga keltiriladi", () => {
    expect(
      computeAppearanceVars({ accent: 'custom', customHue: 400, surface: 'tinted' })['--h'],
    ).toBe('40');
    expect(
      computeAppearanceVars({ accent: 'custom', customHue: -20, surface: 'tinted' })['--h'],
    ).toBe('340');
    expect(
      computeAppearanceVars({ accent: 'custom', customHue: Number.NaN, surface: 'tinted' })['--h'],
    ).toBe('262');
  });

  it("sirt uslubi neytral to'yinganlikni boshqaradi", () => {
    const n = (surface: 'neutral' | 'tinted' | 'contrast') =>
      Number(computeAppearanceVars({ accent: 'blue', customHue: 0, surface })['--nk']);
    expect(n('neutral')).toBeLessThan(n('contrast'));
    expect(n('contrast')).toBeLessThan(n('tinted'));
  });

  it("fon tusi va yorug'ligi alohida boshqariladi", () => {
    const auto = computeAppearanceVars({ accent: 'violet', customHue: 0, surface: 'tinted' });
    expect(auto['--nh']).toBe('300');
    expect(auto['--bl']).toBe('0');
    const v = computeAppearanceVars({
      accent: 'violet',
      customHue: 0,
      surface: 'tinted',
      bgHue: 150,
      bgShade: -2,
    });
    expect(v['--h']).toBe('300');
    expect(v['--nh']).toBe('150');
    expect(v['--bl']).toBe('-0.04');
    expect(
      computeAppearanceVars({ accent: 'blue', customHue: 0, surface: 'tinted', bgShade: 99 })[
        '--bl'
      ],
    ).toBe('0.06');
  });
});

describe('resolveThemeMode', () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  it("aniq tanlovni o'zgartirmaydi", () => {
    expect(resolveThemeMode('light')).toBe('light');
    expect(resolveThemeMode('dark')).toBe('dark');
  });

  it("'system' da OS sozlamasiga qaraydi", () => {
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    expect(resolveThemeMode('system')).toBe('light');
    window.matchMedia = vi
      .fn()
      .mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    expect(resolveThemeMode('system')).toBe('dark');
  });
});

describe('applyAppearance', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.documentElement.removeAttribute('style');
  });

  it("<html> ga klass, atribut va o'zgaruvchilarni yozadi", () => {
    applyAppearance('dark', { accent: 'violet', customHue: 0, surface: 'contrast' });
    const root = document.documentElement;
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.dataset.surface).toBe('contrast');
    expect(root.style.getPropertyValue('--h')).toBe('300');

    applyAppearance('light', { accent: 'violet', customHue: 0, surface: 'tinted' });
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.dataset.surface).toBe('tinted');
  });

  it('animatsiya klassi qisqa muddatdan keyin olib tashlanadi', () => {
    vi.useFakeTimers();
    applyAppearance(
      'light',
      { accent: 'blue', customHue: 0, surface: 'tinted' },
      { animate: true },
    );
    expect(document.documentElement.classList.contains('theme-transition')).toBe(true);
    vi.advanceTimersByTime(400);
    expect(document.documentElement.classList.contains('theme-transition')).toBe(false);
    vi.useRealTimers();
  });
});
