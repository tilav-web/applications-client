import { beforeEach, describe, expect, it } from 'vitest';

import { useAppStore } from '../use-app-store';

describe("useAppStore — ko'rinish", () => {
  beforeEach(() => {
    useAppStore.getState().resetAppearance();
  });

  it("standart: tungi rejim, Ko'k rang, rangli sirt", () => {
    const s = useAppStore.getState();
    expect(s.theme).toBe('dark');
    expect(s.themePreference).toBe('dark');
    expect(s.accent).toBe('blue');
    expect(s.surface).toBe('tinted');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('toggleTheme rejimni almashtiradi va aniq tanlov sifatida saqlaydi', () => {
    useAppStore.getState().toggleTheme();
    expect(useAppStore.getState().theme).toBe('light');
    expect(useAppStore.getState().themePreference).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it("rang tanlanganda erta skript uchun o'zgaruvchilar saqlanadi", () => {
    useAppStore.getState().setAccent('teal');
    const s = useAppStore.getState();
    expect(s.appearanceVars['--h']).toBe('195');
    expect(document.documentElement.style.getPropertyValue('--h')).toBe('195');
  });

  it("slayder accent ni custom ga o'tkazadi", () => {
    useAppStore.getState().setCustomHue(42);
    const s = useAppStore.getState();
    expect(s.accent).toBe('custom');
    expect(s.customHue).toBe(42);
    expect(s.appearanceVars['--h']).toBe('42');
  });

  it('sirt uslubi <html data-surface> ga yoziladi', () => {
    useAppStore.getState().setSurface('contrast');
    expect(document.documentElement.dataset.surface).toBe('contrast');
  });

  it("saqlangan holatga faqat ko'rinish maydonlari kiradi", () => {
    useAppStore.getState().setAccent('violet');
    const raw = JSON.parse(window.localStorage.getItem('app-storage') ?? '{}');
    expect(raw.version).toBe(2);
    expect(raw.state.accent).toBe('violet');
    expect(raw.state.appearanceVars['--h']).toBe('300');
    expect(raw.state.toggleTheme).toBeUndefined();
  });
});
