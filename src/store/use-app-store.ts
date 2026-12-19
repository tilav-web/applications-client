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
  modeForBgColor,
  normalizeHex,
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
  /** Asosiy rang uchun aniq HEX (accent === 'custom'). */
  customColor: string | null;
  /** Fon uchun aniq HEX; `null` — tus/yorug'lik bo'yicha. */
  bgColor: string | null;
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
  setCustomColor: (hex: string) => void;
  setBgColor: (hex: string | null) => void;
  /** OS rejimi o'zgarganda ('system' tanlangan bo'lsa) chaqiriladi. */
  syncSystemTheme: () => void;
  /** "Standart" — tizim mavzusiga (SUPER_ADMIN belgilagan), u bo'lmasa zavod standartiga qaytaradi. */
  resetAppearance: () => void;
  /** Tizim bo'yicha standart ko'rinish (serverdan). */
  systemDefaults: Partial<AppearanceSlice> | null;
  setSystemDefaults: (defaults: Partial<AppearanceSlice> | null) => void;
  /** Serverdan kelgan sozlamani qo'llash (bir nechta maydon birdan). */
  setAppearance: (patch: Partial<AppearanceSlice>) => void;
}

export type AppearanceSlice = Pick<
  AppState,
  | 'themePreference'
  | 'accent'
  | 'customHue'
  | 'surface'
  | 'bgHue'
  | 'bgShade'
  | 'customColor'
  | 'bgColor'
>;

export const DEFAULTS: AppearanceSlice = {
  themePreference: 'dark',
  accent: DEFAULT_ACCENT,
  customHue: DEFAULT_CUSTOM_HUE,
  surface: DEFAULT_SURFACE,
  bgHue: DEFAULT_BG_HUE,
  bgShade: DEFAULT_BG_SHADE,
  customColor: null,
  bgColor: null,
};

export function appearanceInput(slice: AppearanceSlice) {
  return {
    accent: slice.accent,
    customHue: slice.customHue,
    surface: slice.surface,
    bgHue: slice.bgHue ?? null,
    bgShade: slice.bgShade ?? 0,
    customColor: normalizeHex(slice.customColor),
    bgColor: normalizeHex(slice.bgColor),
  };
}

function derive(slice: AppearanceSlice, animate: boolean) {
  // Aniq fon rangi tanlansa rejim shu rang yorug'ligidan kelib chiqadi (matn o'qilishi uchun)
  const theme = modeForBgColor(slice.bgColor) ?? resolveThemeMode(slice.themePreference);
  const input = appearanceInput(slice);
  applyAppearance(theme, input, { animate });
  return { theme, appearanceVars: computeAppearanceVars({ ...input, mode: theme }) };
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
          customColor: patch.customColor !== undefined ? patch.customColor : s.customColor,
          bgColor: patch.bgColor !== undefined ? patch.bgColor : s.bgColor,
        };
        set({ ...next, ...derive(next, animate) });
      };

      return {
        ...DEFAULTS,
        theme: 'dark',
        appearanceVars: {},
        // Rejim aniq tanlanganda aniq fon rangi bekor qilinadi (aks holda rejim fon rangiga bog'liq)
        toggleTheme: () =>
          update({ themePreference: get().theme === 'dark' ? 'light' : 'dark', bgColor: null }),
        setTheme: (theme) => update({ themePreference: theme, bgColor: null }),
        setThemePreference: (themePreference) => update({ themePreference, bgColor: null }),
        setAccent: (accent) => update({ accent, customColor: null }),
        // Slayder sudralganda har kadrda animatsiya kerak emas
        setCustomHue: (customHue) =>
          update({ accent: 'custom', customHue, customColor: null }, false),
        setCustomColor: (hex) => {
          const customColor = normalizeHex(hex);
          if (customColor) update({ accent: 'custom', customColor }, false);
        },
        setBgColor: (hex) => {
          const bgColor = normalizeHex(hex);
          // "Mos" — fon to'liq standartga qaytadi
          if (!bgColor) update({ bgColor: null, bgHue: null, bgShade: 0 });
          else update({ bgColor }, false);
        },
        setSurface: (surface) => update({ surface }),
        setBgHue: (bgHue) => update({ bgHue }, bgHue === null),
        setBgShade: (bgShade) => update({ bgShade }, false),
        syncSystemTheme: () => {
          if (get().themePreference === 'system') update({}, true);
        },
        systemDefaults: null,
        setSystemDefaults: (systemDefaults) => set({ systemDefaults }),
        resetAppearance: () => update({ ...DEFAULTS, ...(get().systemDefaults ?? {}) }),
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
        customColor: s.customColor,
        bgColor: s.bgColor,
        systemDefaults: s.systemDefaults,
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
              customColor: state.customColor ?? null,
              bgColor: state.bgColor ?? null,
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
