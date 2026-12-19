import type { AccentId, SurfaceStyle, ThemePreference } from '@/lib/appearance';
import { ACCENT_PRESETS, clampBgShade, normalizeHex } from '@/lib/appearance';
import type { AppearanceSlice } from '@/store/use-app-store';

import { apiClient } from '../axios';

/** Server formati (`users.ui_prefs`) — snake_case. */
export interface ServerUiPreferences {
  theme_preference?: ThemePreference;
  accent?: AccentId;
  custom_hue?: number;
  surface?: SurfaceStyle;
  /** `null` — asosiy rangga mos */
  bg_hue?: number | null;
  bg_shade?: number;
  /** HEX (#RRGGBB) yoki `null` */
  custom_color?: string | null;
  bg_color?: string | null;
}

export const uiPreferencesApi = {
  async get(): Promise<ServerUiPreferences> {
    const { data } = await apiClient.get<ServerUiPreferences>('/auth/me/ui-preferences');
    return data ?? {};
  },
  async update(prefs: ServerUiPreferences): Promise<ServerUiPreferences> {
    const { data } = await apiClient.put<ServerUiPreferences>('/auth/me/ui-preferences', prefs);
    return data;
  },
};

/** Tizim bo'yicha standart ko'rinish (o'qish — hamma, o'zgartirish — SUPER_ADMIN). */
export const systemThemeApi = {
  async get(): Promise<ServerUiPreferences> {
    const { data } = await apiClient.get<ServerUiPreferences>('/auth/ui-theme/system');
    return data ?? {};
  },
  async set(
    prefs: ServerUiPreferences,
    applyToAll: boolean,
  ): Promise<{ theme: ServerUiPreferences; reset_users: number }> {
    const { data } = await apiClient.put<{ theme: ServerUiPreferences; reset_users: number }>(
      '/auth/ui-theme/system',
      prefs,
      { params: applyToAll ? { apply_to_all: 'true' } : undefined },
    );
    return data;
  },
  async clear(): Promise<void> {
    await apiClient.delete('/auth/ui-theme/system');
  },
};

const MODES: readonly ThemePreference[] = ['light', 'dark', 'system'];
const SURFACES: readonly SurfaceStyle[] = ['tinted', 'neutral', 'contrast'];
const ACCENTS: readonly AccentId[] = [...ACCENT_PRESETS.map((p) => p.id), 'custom'];

/** Server javobidan faqat to'g'ri qiymatlarni oladi (eski/buzilgan yozuvlarga chidamli). */
export function fromServer(p: ServerUiPreferences): Partial<AppearanceSlice> {
  const out: Partial<AppearanceSlice> = {};
  if (p.theme_preference && MODES.includes(p.theme_preference)) {
    out.themePreference = p.theme_preference;
  }
  if (p.accent && ACCENTS.includes(p.accent)) out.accent = p.accent;
  if (typeof p.custom_hue === 'number' && Number.isFinite(p.custom_hue)) {
    out.customHue = p.custom_hue;
  }
  if (p.surface && SURFACES.includes(p.surface)) out.surface = p.surface;
  if (p.bg_hue === null) out.bgHue = null;
  else if (typeof p.bg_hue === 'number' && Number.isFinite(p.bg_hue)) out.bgHue = p.bg_hue;
  if (typeof p.bg_shade === 'number' && Number.isFinite(p.bg_shade)) {
    out.bgShade = clampBgShade(p.bg_shade);
  }
  if (p.custom_color !== undefined) out.customColor = normalizeHex(p.custom_color);
  if (p.bg_color !== undefined) out.bgColor = normalizeHex(p.bg_color);
  return out;
}
