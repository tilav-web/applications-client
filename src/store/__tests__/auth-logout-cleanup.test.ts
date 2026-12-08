import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type ApplicationCreateDraft,
  loadApplicationDraft,
  saveApplicationDraft,
} from '@/components/applications/application-draft.storage';
import * as siteManifest from '@/lib/agent/site-manifest';
import { apiClient } from '@/lib/axios';
import { useAgentHudStore } from '@/store/use-agent-hud-store';
import { useAuthStore } from '@/store/use-auth-store';
import { useExtensionsStore } from '@/store/use-extensions-store';
import { useImportJobsStore } from '@/store/use-import-jobs-store';

describe('Bo‘lim 4 — Logout session cleanup, agent:read revocation & PII storage isolation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('stores application PII drafts only in sessionStorage (never localStorage) and never persists localSecrets in localStorage', () => {
    const sampleDraft = {
      v: 1,
      savedAt: '2026-12-08T00:00:00Z',
      applicationNumber: 'AR-77',
      citizenForm: { passport: 'AB1234567', pinfl: '12345678901234', phone_number: '998901112233' },
    } as unknown as ApplicationCreateDraft;

    saveApplicationDraft('user-42', sampleDraft);
    expect(window.localStorage.getItem('uvd_application_create_draft_v1_user-42')).toBeNull();
    expect(window.sessionStorage.getItem('uvd_application_create_draft_v1_user-42')).not.toBeNull();
    expect(loadApplicationDraft('user-42')?.applicationNumber).toBe('AR-77');

    useExtensionsStore.getState().setExtensionEnabled('local_voice_bridge', true);
    useExtensionsStore
      .getState()
      .setExtensionSecret('local_voice_bridge', 'auth_token', 'super-secret-agent-token');

    const persistedRaw = window.localStorage.getItem('extensions-storage-v2') || '';
    expect(persistedRaw).not.toContain('super-secret-agent-token');
  });

  it('revokes desktop agent session and wipes drafts, HUD entries, import jobs & local secrets on logout', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ data: { success: true } });
    const clearAgentSpy = vi
      .spyOn(siteManifest, 'clearAgentBackendSession')
      .mockResolvedValue(undefined);

    useExtensionsStore.getState().setExtensionEnabled('local_voice_bridge', true);
    useExtensionsStore.getState().setExtensionConfig('local_voice_bridge', { port: 18495 });
    useExtensionsStore
      .getState()
      .setExtensionSecret('local_voice_bridge', 'auth_token', 'agent-secret-xyz');

    saveApplicationDraft('user-42', { v: 1, applicationNumber: 'AR-99' } as ApplicationCreateDraft);
    window.localStorage.setItem('uvd_application_create_draft_v1_legacy', '{"v":1}');

    useAgentHudStore.getState().addEntry({
      id: 'e1',
      question: 'Bugungi holat',
      topic: 'Tahlil',
      createdAt: Date.now(),
      loading: false,
      mode: 'facts',
      kpis: [],
      summary: 'Secret KPI',
      highlights: [],
      links: [],
    });

    useImportJobsStore.getState().setJobs([
      {
        jobId: 'job-1',
        entityType: 'APPLICATIONS',
        fileName: 'secret.xlsx',
      } as never,
    ]);

    await useAuthStore.getState().logout();

    expect(clearAgentSpy).toHaveBeenCalledWith(18495, 'agent-secret-xyz');
    expect(window.sessionStorage.getItem('uvd_application_create_draft_v1_user-42')).toBeNull();
    expect(window.localStorage.getItem('uvd_application_create_draft_v1_legacy')).toBeNull();
    expect(useAgentHudStore.getState().entries).toEqual([]);
    expect(useImportJobsStore.getState().jobs).toEqual([]);
    expect(useExtensionsStore.getState().secretsByCode).toEqual({});
  });
});
