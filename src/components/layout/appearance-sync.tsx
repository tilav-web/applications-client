import { useEffect } from 'react';

import {
  fromServer,
  type ServerUiPreferences,
  systemThemeApi,
  uiPreferencesApi,
} from '@/lib/api/ui-preferences';
import { type AppearanceSlice, DEFAULTS, useAppStore } from '@/store';

const SAVE_DEBOUNCE_MS = 800;

function snapshot(s: AppearanceSlice): string {
  return JSON.stringify([
    s.themePreference,
    s.accent,
    Math.round(s.customHue),
    s.surface,
    s.bgHue == null ? null : Math.round(s.bgHue),
    s.bgShade,
    s.customColor,
    s.bgColor,
  ]);
}

export function currentSlice(): AppearanceSlice {
  const s = useAppStore.getState();
  return {
    themePreference: s.themePreference,
    accent: s.accent,
    customHue: s.customHue,
    surface: s.surface,
    bgHue: s.bgHue,
    bgShade: s.bgShade,
    customColor: s.customColor,
    bgColor: s.bgColor,
  };
}

export function toServer(s: AppearanceSlice): ServerUiPreferences {
  return {
    theme_preference: s.themePreference,
    accent: s.accent,
    custom_hue: Math.round(s.customHue),
    surface: s.surface,
    bg_hue: s.bgHue == null ? null : Math.round(s.bgHue),
    bg_shade: s.bgShade,
    custom_color: s.customColor,
    bg_color: s.bgColor,
  };
}

/**
 * Ko'rinish sozlamasini hodim profili bilan sinxronlaydi (boshqa kompyuterdan kirganda ham saqlanadi).
 *  - Kirishda serverdagi sozlama qo'llanadi; serverda hali yo'q bo'lsa — tizim mavzusi
 *    (SUPER_ADMIN belgilagan), u ham bo'lmasa joriy lokal sozlama yuboriladi.
 *  - Keyingi o'zgarishlar 800 ms debounce bilan saqlanadi; sahifadan chiqishda kutilayotgani yuboriladi.
 * Tarmoq xatolari jim o'tkaziladi: lokal (brauzer) sozlama baribir ishlaydi.
 */
export function AppearanceSync() {
  useEffect(() => {
    let cancelled = false;
    let ready = false;
    let lastSynced = snapshot(currentSlice());
    const atMount = lastSynced;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: AppearanceSlice | null = null;

    const push = (slice: AppearanceSlice) => {
      const snap = snapshot(slice);
      if (snap === lastSynced) return;
      lastSynced = snap;
      uiPreferencesApi.update(toServer(slice)).catch(() => {
        // keyingi o'zgarishda qayta urinadi
        lastSynced = '';
      });
    };

    const flush = () => {
      clearTimeout(timer);
      if (pending) push(pending);
      pending = null;
    };

    const unsubscribe = useAppStore.subscribe((state, prev) => {
      if (!ready) return;
      if (
        state.themePreference === prev.themePreference &&
        state.accent === prev.accent &&
        state.customHue === prev.customHue &&
        state.surface === prev.surface &&
        state.bgHue === prev.bgHue &&
        state.bgShade === prev.bgShade &&
        state.customColor === prev.customColor &&
        state.bgColor === prev.bgColor
      ) {
        return;
      }
      pending = currentSlice();
      clearTimeout(timer);
      timer = setTimeout(flush, SAVE_DEBOUNCE_MS);
    });

    Promise.all([
      uiPreferencesApi.get(),
      // Tizim mavzusi olinmasa ham shaxsiy sozlama ishlayveradi
      systemThemeApi.get().catch((): ServerUiPreferences => ({})),
    ])
      .then(([remote, system]) => {
        if (cancelled) return;
        const store = useAppStore.getState();
        const sysPatch = fromServer(system);
        const hasSystem = Object.keys(sysPatch).length > 0;
        store.setSystemDefaults(hasSystem ? sysPatch : null);

        const patch = fromServer(remote);
        const local = currentSlice();
        if (snapshot(local) !== atMount) {
          // Hodim yuklanish paytida o'zi o'zgartirdi — lokalni saqlaymiz
          ready = true;
          lastSynced = '';
          push(local);
          return;
        }
        if (Object.keys(patch).length === 0) {
          if (hasSystem) {
            // Shaxsiy sozlama yo'q — tizim mavzusi. Profilga yozilmaydi: admin mavzuni
            // o'zgartirsa, bu hodim ham avtomatik yangisini oladi.
            store.setAppearance({ ...DEFAULTS, ...sysPatch });
            lastSynced = snapshot(currentSlice());
            ready = true;
            return;
          }
          ready = true;
          lastSynced = '';
          push(local);
          return;
        }
        store.setAppearance(patch);
        lastSynced = snapshot(currentSlice());
        ready = true;
      })
      .catch(() => {
        if (!cancelled) ready = true;
      });

    window.addEventListener('pagehide', flush);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  return null;
}
