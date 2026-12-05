import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { MyExtensionItem } from '@/lib/api/extensions';

export type VoiceBridgeLang = 'uz-Latn' | 'uz-Latin-Russian' | 'uz-Cyrl' | 'en';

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
  syncFromServer: (items: MyExtensionItem[]) => void;
  setExtensionEnabled: (code: string, enabled: boolean) => void;
  setExtensionConfig: (code: string, patch: Record<string, unknown>) => void;
  setExtensionSecret: (code: string, key: string, value: string) => void;
}

export const useExtensionsStore = create<ExtensionsState>()(
  persist(
    (set) => ({
      entries: {},

      syncFromServer: (items) =>
        set((state) => {
          const nextEntries: Record<string, ExtensionRuntimeEntry> = {};
          for (const item of items) {
            const prev = state.entries[item.code];
            nextEntries[item.code] = {
              enabled: item.is_enabled,
              config: item.effective_config ?? {},
              localSecrets: prev?.localSecrets ?? {},
            };
          }
          return { entries: nextEntries };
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
          return {
            entries: {
              ...state.entries,
              [code]: {
                ...prev,
                localSecrets: {
                  ...prev.localSecrets,
                  [key]: value.trim(),
                },
              },
            },
          };
        }),
    }),
    {
      name: 'extensions-storage-v2',
    },
  ),
);
