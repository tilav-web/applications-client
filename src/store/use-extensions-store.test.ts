import { beforeEach, describe, expect, it } from 'vitest';

import type { MyExtensionItem } from '@/lib/api/extensions';

import { useExtensionsStore } from './use-extensions-store';

function makeItem(overrides: Partial<MyExtensionItem> = {}): MyExtensionItem {
  return {
    id: 'ext-1',
    code: 'local_voice_bridge',
    name: 'Ovozli yozish',
    description: null,
    kind: 'local_bridge',
    version: '0.1.0',
    download_url: '/downloads/local-voice-bridge.exe',
    allowed_roles: ['STAFF'],
    default_config: { port: 18490, lang: 'uz-Latn' },
    config_schema: [],
    sort_order: 10,
    is_enabled: true,
    user_config: {},
    effective_config: { port: 18490, lang: 'uz-Latn' },
    ...overrides,
  };
}

describe('useExtensionsStore', () => {
  beforeEach(() => {
    useExtensionsStore.setState({ entries: {} });
  });

  it('syncs server extensions dynamically and preserves localSecrets', () => {
    const store = useExtensionsStore.getState();
    store.setExtensionSecret('local_voice_bridge', 'auth_token', 'my-local-secret');
    store.setExtensionEnabled('removed_ext', true);

    store.syncFromServer([
      makeItem({ code: 'local_voice_bridge', is_enabled: true }),
      makeItem({
        id: 'ext-2',
        code: 'pdf_transfer_parser',
        name: 'PDF Analizator',
        kind: 'server_tool',
        is_enabled: false,
        effective_config: { max_pages: 50 },
      }),
    ]);

    const entries = useExtensionsStore.getState().entries;
    expect(Object.keys(entries)).toEqual(['local_voice_bridge', 'pdf_transfer_parser']);
    expect(entries.local_voice_bridge.localSecrets.auth_token).toBe('my-local-secret');
    expect(entries.pdf_transfer_parser.config).toEqual({ max_pages: 50 });
    expect(entries.removed_ext).toBeUndefined();

    // Temporarily disabling an extension globally must not erase its localSecrets when restored
    store.syncFromServer([]);
    expect(useExtensionsStore.getState().entries.local_voice_bridge).toBeUndefined();

    store.syncFromServer([makeItem({ code: 'local_voice_bridge', is_enabled: true })]);
    expect(useExtensionsStore.getState().entries.local_voice_bridge.localSecrets.auth_token).toBe(
      'my-local-secret',
    );
  });
});
