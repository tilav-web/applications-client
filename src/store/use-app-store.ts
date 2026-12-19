import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import {
  type AccentId,
  applyAppearance,
  computeAppearanceVars,
  DEFAULT_ACCENT,
  DEFAULT_BG_HUE,
  DEFAULT_BG_SHADE,
  DEFAULT_CUSTOM_HUE,
  DEFAULT_SURFACE,
  resolveThemeMode,
  type SurfaceStyle,
  type ThemeMode,
  type ThemePreference,
} from '@/lib/appearance';

export type { AccentId, SurfaceStyle, ThemeMode, ThemePreference };

interface AppState {
  /** Hozir ekranda qo'llangan rejim ('system' tanlanganda OS dan hisoblangan). */
  theme: ThemeMode;
  /** Hodim tanlovi: yorug' / tungi / tizim bo'yicha. */
  themePreference: ThemePreference;
  accent: AccentId;
  customHue: number;
  surface: SurfaceStyle;
  /** Fon tusi (`null` — asosiy rangga mos). */
  bgHue: number | null;
  /** Fon yorug'ligi (-3 … +3). */
  bgShade: number;
  /** index.html dagi erta skript uchun (sahifa yuklanishida rang "miltillamasligi"). */
  appearanceVars: Record<string, string>;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setThemePreference: (pref: ThemePreference) => void;
  setAccent: (accent: AccentId) => void;
  setCustomHue: (hue: number) => void;
  setSurface: (surface: SurfaceStyle) => void;
  setBgHue: (hue: number | null) => void;
  setBgShade: (shade: number) => void;
  /** OS rejimi o'zgarganda ('system' tanlangan bo'lsa) chaqiriladi. */
  syncSystemTheme: () => void;
  resetAppearance: () => void;
  /** Serverdan kelgan sozlamani qo'llash (bir nechta maydon birdan). */
  setAppearance: (patch: Partial<AppearanceSlice>) => void;
}

export type AppearanceSlice = Pick<
  AppState,
  'themePreference' | 'accent' | 'customHue' | 'surface' | 'bgHue' | 'bgShade'
>;

const DEFAULTS: AppearanceSlice = {
  themePreference: 'dark',
  accent: DEFAULT_ACCENT,
  customHue: DEFAULT_CUSTOM_HUE,
  surface: DEFAULT_SURFACE,
  bgHue: DEFAULT_BG_HUE,
  bgShade: DEFAULT_BG_SHADE,
};

export function appearanceInput(slice: AppearanceSlice) {
  return {
    accent: slice.accent,
    customHue: slice.customHue,
    surface: slice.surface,
    bgHue: slice.bgHue ?? null,
    bgShade: slice.bgShade ?? 0,
  };
}

function derive(slice: AppearanceSlice, animate: boolean) {
  const theme = resolveThemeMode(slice.themePreference);
  const input = appearanceInput(slice);
  applyAppearance(theme, input, { animate });
  return { theme, appearanceVars: computeAppearanceVars(input) };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => {
      const update = (patch: Partial<AppearanceSlice>, animate = true) => {
        const s = get();
        const next: AppearanceSlice = {
          themePreference: patch.themePreference ?? s.themePreference,
          accent: patch.accent ?? s.accent,
          customHue: patch.customHue ?? s.customHue,
          surface: patch.surface ?? s.surface,
          bgHue: patch.bgHue !== undefined ? patch.bgHue : s.bgHue,
          bgShade: patch.bgShade ?? s.bgShade,
        };
        set({ ...next, ...derive(next, animate) });
      };

      return {
        ...DEFAULTS,
        theme: 'dark',
        appearanceVars: {},
        toggleTheme: () => update({ themePreference: get().theme === 'dark' ? 'light' : 'dark' }),
        setTheme: (theme) => update({ themePreference: theme }),
        setThemePreference: (themePreference) => update({ themePreference }),
        setAccent: (accent) => update({ accent }),
        // Slayder sudralganda har kadrda animatsiya kerak emas
        setCustomHue: (customHue) => update({ accent: 'custom', customHue }, false),
        setSurface: (surface) => update({ surface }),
        setBgHue: (bgHue) => update({ bgHue }, bgHue === null),
        setBgShade: (bgShade) => update({ bgShade }, false),
        syncSystemTheme: () => {
          if (get().themePreference === 'system') update({}, true);
        },
        resetAppearance: () => update(DEFAULTS),
        setAppearance: (patch) => update(patch),
      };
    },
    {
      name: 'app-storage',
      version: 2,
      partialize: (s) => ({
        themePreference: s.themePreference,
        accent: s.accent,
        customHue: s.customHue,
        surface: s.surface,
        bgHue: s.bgHue,
        bgShade: s.bgShade,
        theme: s.theme,
        appearanceVars: s.appearanceVars,
      }),
      migrate: (persisted, version) => {
        const old = (persisted ?? {}) as Partial<AppState>;
        if (version < 2) {
          // v1 faqat { theme } saqlagan
          return { ...DEFAULTS, themePreference: old.theme === 'light' ? 'light' : 'dark' };
        }
        return old;
      },
      onRehydrateStorage: () => (state) => {
        const slice: AppearanceSlice = state
          ? {
              themePreference: state.themePreference,
              accent: state.accent,
              customHue: state.customHue,
              surface: state.surface,
              bgHue: state.bgHue ?? DEFAULT_BG_HUE,
              bgShade: state.bgShade ?? DEFAULT_BG_SHADE,
            }
          : DEFAULTS;
        const derived = derive(slice, false);
        // localStorage sinxron: bu callback `create()` tugamasdan chaqiriladi
        if (state) queueMicrotask(() => useAppStore.setState(derived));
      },
    },
  ),
);

/** Joriy holatni `<html>` ga qayta qo'llaydi (rejim klassi + rang o'zgaruvchilari). */
export function syncThemeClass(_theme?: ThemeMode) {
  const s = useAppStore.getState();
  applyAppearance(s.theme, appearanceInput(s));
}
