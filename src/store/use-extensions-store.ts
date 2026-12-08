import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { MyExtensionItem } from '@/lib/api/extensions';

export type VoiceBridgeLang = 'uz-Latn' | 'uz-Latin-Russian' | 'uz-Cyrl' | 'ru' | 'en';

export const DEFAULT_VOICE_BRIDGE_PORT = 18490;

export interface ExtensionRuntimeEntry {
  enabled: boolean;
  config: Record<string, unknown>;
  localSecrets: Record<string, string>;
}

export const EMPTY_EXTENSION_ENTRY: ExtensionRuntimeEntry = {
  enabled: false,
  config: {},
  localSecrets: {},
};

interface ExtensionsState {
  entries: Record<string, ExtensionRuntimeEntry>;
  secretsByCode: Record<string, Record<string, string>>;
  syncFromServer: (items: MyExtensionItem[]) => void;
  setExtensionEnabled: (code: string, enabled: boolean) => void;
  setExtensionConfig: (code: string, patch: Record<string, unknown>) => void;
  setExtensionSecret: (code: string, key: string, value: string) => void;
  clearSecrets: () => void;
}

export const useExtensionsStore = create<ExtensionsState>()(
  persist(
    (set) => ({
      entries: {},
      secretsByCode: {},

      syncFromServer: (items) =>
        set((state) => {
          const nextEntries: Record<string, ExtensionRuntimeEntry> = {};
          const nextSecrets: Record<string, Record<string, string>> = {
            ...(state.secretsByCode ?? {}),
          };
          for (const [code, entry] of Object.entries(state.entries)) {
            if (entry.localSecrets && Object.keys(entry.localSecrets).length > 0) {
              nextSecrets[code] = { ...(nextSecrets[code] ?? {}), ...entry.localSecrets };
            }
          }
          for (const item of items) {
            const prevSecrets =
              state.entries[item.code]?.localSecrets ?? nextSecrets[item.code] ?? {};
            nextEntries[item.code] = {
              enabled: item.is_enabled,
              config: item.effective_config ?? {},
              localSecrets: prevSecrets,
            };
          }
          return { entries: nextEntries, secretsByCode: nextSecrets };
        }),

      setExtensionEnabled: (code, enabled) =>
        set((state) => {
          const prev = state.entries[code] ?? EMPTY_EXTENSION_ENTRY;
          return {
            entries: {
              ...state.entries,
              [code]: {
                ...prev,
                enabled,
              },
            },
          };
        }),

      setExtensionConfig: (code, patch) =>
        set((state) => {
          const prev = state.entries[code] ?? EMPTY_EXTENSION_ENTRY;
          return {
            entries: {
              ...state.entries,
              [code]: {
                ...prev,
                config: {
                  ...prev.config,
                  ...patch,
                },
              },
            },
          };
        }),

      setExtensionSecret: (code, key, value) =>
        set((state) => {
          const prev = state.entries[code] ?? EMPTY_EXTENSION_ENTRY;
          const nextLocalSecrets = {
            ...(state.secretsByCode?.[code] ?? {}),
            ...prev.localSecrets,
            [key]: value.trim(),
          };
          return {
            entries: {
              ...state.entries,
              [code]: {
                ...prev,
                localSecrets: nextLocalSecrets,
              },
            },
            secretsByCode: {
              ...(state.secretsByCode ?? {}),
              [code]: nextLocalSecrets,
            },
          };
        }),

      clearSecrets: () =>
        set((state) => {
          const sanitizedEntries: Record<string, ExtensionRuntimeEntry> = {};
          for (const [code, entry] of Object.entries(state.entries)) {
            sanitizedEntries[code] = {
              enabled: entry.enabled,
              config: entry.config,
              localSecrets: {},
            };
          }
          return {
            entries: sanitizedEntries,
            secretsByCode: {},
          };
        }),
    }),
    {
      name: 'extensions-storage-v2',
      // Xavfsizlik: agent auth_token va boshqa localSecrets hech qachon localStorage ga yozilmaydi
      partialize: (state) => {
        const safeEntries: Record<string, ExtensionRuntimeEntry> = {};
        for (const [code, entry] of Object.entries(state.entries)) {
          safeEntries[code] = {
            enabled: entry.enabled,
            config: entry.config,
            localSecrets: {},
          };
        }
        return { entries: safeEntries };
      },
    },
  ),
);
