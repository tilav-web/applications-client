import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useExtensionsStore } from '@/store';

import { ensureAgentAutoAuth, resetAgentAutoAuthState } from './auto-auth';
import * as siteManifest from './site-manifest';

vi.mock('@/lib/api', () => ({
  agentApi: {
    createToken: vi.fn(),
  },
}));

import { agentApi } from '@/lib/api';

describe('ensureAgentAutoAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAgentAutoAuthState();
    useExtensionsStore.getState().setExtensionSecret('local_voice_bridge', 'auth_token', '');
  });

  it('bootstraps a RAM-only web_token and deduplicates concurrent requests', async () => {
    vi.mocked(agentApi.createToken).mockResolvedValue({
      agent_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MSJ9.valid_jwt_token_123456',
      expires_in_sec: 900,
      expires_at: new Date(Date.now() + 900_000).toISOString(),
      scope: 'agent:read',
    });

    const bootstrapSpy = vi.spyOn(siteManifest, 'bootstrapAgentWebSession').mockResolvedValue({
      ok: true,
      web_token: 'web_token_abc123',
      expires_in_sec: 900,
      session_active: true,
    });

    const [t1, t2] = await Promise.all([
      ensureAgentAutoAuth(18490, { userId: 'user-1', userRole: 'SUPER_ADMIN', isRoot: true }),
      ensureAgentAutoAuth(18490, { userId: 'user-1', userRole: 'SUPER_ADMIN', isRoot: true }),
    ]);

    expect(t1).toBe('web_token_abc123');
    expect(t2).toBe('web_token_abc123');
    expect(agentApi.createToken).toHaveBeenCalledTimes(1);
    expect(bootstrapSpy).toHaveBeenCalledTimes(1);
    expect(useExtensionsStore.getState().entries.local_voice_bridge?.localSecrets.auth_token).toBe(
      'web_token_abc123',
    );

    // Subsequent non-forced call for the same user reuses cached RAM token without network hit
    const t3 = await ensureAgentAutoAuth(18490, {
      userId: 'user-1',
      userRole: 'SUPER_ADMIN',
      isRoot: true,
    });
    expect(t3).toBe('web_token_abc123');
    expect(bootstrapSpy).toHaveBeenCalledTimes(1);
  });

  it('re-bootstraps and rotates token immediately when employee userId changes', async () => {
    vi.mocked(agentApi.createToken).mockResolvedValue({
      agent_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MiJ9.valid_jwt_token_654321',
      expires_in_sec: 900,
      expires_at: new Date(Date.now() + 900_000).toISOString(),
      scope: 'agent:read',
    });

    const bootstrapSpy = vi
      .spyOn(siteManifest, 'bootstrapAgentWebSession')
      .mockResolvedValueOnce({
        ok: true,
        web_token: 'web_token_user_a',
        expires_in_sec: 900,
        session_active: true,
      })
      .mockResolvedValueOnce({
        ok: true,
        web_token: 'web_token_user_b',
        expires_in_sec: 900,
        session_active: true,
      });

    const tokenA = await ensureAgentAutoAuth(18490, { userId: 'user-a', userRole: 'USER' });
    const tokenB = await ensureAgentAutoAuth(18490, { userId: 'user-b', userRole: 'ADMIN' });

    expect(tokenA).toBe('web_token_user_a');
    expect(tokenB).toBe('web_token_user_b');
    expect(bootstrapSpy).toHaveBeenCalledTimes(2);
    expect(useExtensionsStore.getState().entries.local_voice_bridge?.localSecrets.auth_token).toBe(
      'web_token_user_b',
    );
  });

  it('falls back to syncAgentBackendSession on HTTP 404 when manual token exists', async () => {
    useExtensionsStore
      .getState()
      .setExtensionSecret('local_voice_bridge', 'auth_token', 'manual-legacy-token');

    vi.mocked(agentApi.createToken).mockResolvedValue({
      agent_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1MyJ9.valid_jwt_token_legacy',
      expires_in_sec: 900,
      expires_at: new Date(Date.now() + 900_000).toISOString(),
      scope: 'agent:read',
    });

    vi.spyOn(siteManifest, 'bootstrapAgentWebSession').mockRejectedValue(
      new siteManifest.AgentWebSessionError(404, 'Not Found'),
    );
    const syncSpy = vi.spyOn(siteManifest, 'syncAgentBackendSession').mockResolvedValue();

    const resolved = await ensureAgentAutoAuth(18490, { userId: 'user-3', userRole: 'USER' });
    expect(resolved).toBe('manual-legacy-token');
    expect(syncSpy).toHaveBeenCalledTimes(1);
  });
});
