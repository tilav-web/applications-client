import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runAnalystQuery } from '@/lib/agent/analyst-engine';
import {
  type AgentCommandResponse,
  AgentDirectQueryError,
  runDirectAgentQuery,
  syncAgentBackendSession,
} from '@/lib/agent/site-manifest';
import { agentApi } from '@/lib/api';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

vi.mock('@/lib/api', () => ({
  agentApi: {
    createToken: vi.fn(async () => ({
      agent_token: 'fresh-agent-read-token-1234567890',
      expires_in_sec: 900,
      expires_at: '2026-12-07T12:00:00.000Z',
      scope: 'agent:read' as const,
    })),
    getOverview: vi.fn(async () => ({
      topic: 'Umumiy statistika (Bugun)',
      kpis: [{ label: 'Arizalar (Bugun)', value: '14', tone: 'primary' as const }],
      summary: 'Bugun 14 ta ariza tushdi.',
      highlights: ['Qarshi shahri: 6 ta ariza'],
      links: [{ label: 'Arizalar ro‘yxati', route: '/applications' }],
      facts: { totalApplications: 14 },
    })),
    getDistrict: vi.fn(),
    getSlaRisks: vi.fn(),
    search: vi.fn(),
    getEntityByQuery: vi.fn(),
    getEntityById: vi.fn(),
    getApplication: vi.fn(),
    getCriminalCasesSummary: vi.fn(),
    getAuditSummary: vi.fn(async () => ({
      topic: 'Audit va Xavfsizlik tahlili',
      kpis: [{ label: 'Bugungi loglar', value: '19', tone: 'primary' as const }],
      summary: 'Bugun 19 ta audit hodisasi qayd etildi.',
      highlights: [],
      links: [{ label: 'Audit & Xavfsizlik sahifasi', route: '/audit' }],
      facts: { todayLogs: 19 },
    })),
  },
}));

vi.mock('@/lib/agent/site-manifest', async () => {
  const actual = await vi.importActual<typeof import('@/lib/agent/site-manifest')>(
    '@/lib/agent/site-manifest',
  );
  return {
    ...actual,
    runDirectAgentQuery: vi.fn(),
    syncAgentBackendSession: vi.fn(async () => undefined),
  };
});

function makeAnalyzeResponse(toolId: string, params: Record<string, string>): AgentCommandResponse {
  return {
    ok: true,
    domain_id: 'analyst',
    tool_id: toolId,
    action: 'analyze',
    route: null,
    query: {},
    params,
    search_text: null,
    prefill: {},
    confidence: 0.96,
    mode: 'rules',
    reply: 'Tahlil qilinmoqda...',
    candidates: [],
  };
}

describe('analyst-engine', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAgentHudStore.getState().clearEntries();
    useAgentHudStore.getState().setPanelOpen(false);
  });

  it('uses direct agent -> backend flow and renders LLM-enhanced result', async () => {
    vi.mocked(runDirectAgentQuery).mockResolvedValueOnce({
      ok: true,
      mode: 'llm',
      topic: 'Umumiy statistika (Bugun)',
      kpis: [{ label: 'Arizalar (Bugun)', value: '14', tone: 'primary' }],
      summary: 'Bugun 14 ta ariza tushdi, eng ko‘pi Qarshi shahrida.',
      highlights: ['Qarshi shahri: 6 ta ariza'],
      links: [{ label: 'Arizalar ro‘yxati', route: '/applications' }],
    });

    await runAnalystQuery(
      makeAnalyzeResponse('analytics.overview', {
        period: 'today',
        question: 'Bugun nechta ariza tushdi?',
      }),
      { port: 18490, userRole: 'BOSS', currentRoute: '/' },
    );

    const { entries, panelOpen } = useAgentHudStore.getState();
    expect(panelOpen).toBe(true);
    expect(entries).toHaveLength(1);
    expect(entries[0].mode).toBe('llm');
    expect(entries[0].kpis[0].value).toBe('14');
    expect(entries[0].summary).toContain('14 ta ariza');
    expect(agentApi.getOverview).not.toHaveBeenCalled();
  });

  it('auto-refreshes scoped agent:read token on 401 and retries direct query', async () => {
    vi.mocked(runDirectAgentQuery)
      .mockRejectedValueOnce(new AgentDirectQueryError(401, 'Token expired'))
      .mockResolvedValueOnce({
        ok: true,
        mode: 'facts',
        topic: 'Umumiy statistika (Bugun)',
        kpis: [{ label: 'Arizalar (Bugun)', value: '14', tone: 'primary' }],
        summary: 'Yangilangan token bilan olindi.',
        highlights: [],
        links: [],
      });

    await runAnalystQuery(
      makeAnalyzeResponse('analytics.overview', {
        period: 'today',
        question: 'Bugun nechta ariza?',
      }),
      { port: 18490, userRole: 'BOSS', currentRoute: '/' },
    );

    expect(agentApi.createToken).toHaveBeenCalledTimes(1);
    expect(syncAgentBackendSession).toHaveBeenCalledTimes(1);
    expect(runDirectAgentQuery).toHaveBeenCalledTimes(2);
    expect(useAgentHudStore.getState().entries[0].summary).toContain('Yangilangan token');
  });

  it('falls back cleanly to browser GET /api/agent/* when desktop agent is offline', async () => {
    vi.mocked(runDirectAgentQuery).mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await runAnalystQuery(
      makeAnalyzeResponse('analytics.overview', {
        period: 'today',
        question: 'Bugun nechta ariza?',
      }),
      { port: 18490, userRole: 'BOSS', currentRoute: '/' },
    );

    expect(agentApi.getOverview).toHaveBeenCalledWith('today');
    expect(useAgentHudStore.getState().entries[0].mode).toBe('facts');
    expect(useAgentHudStore.getState().entries[0].kpis[0].value).toBe('14');
  });

  it('strictly blocks audit.security_summary for non-SUPER_ADMIN and allows SUPER_ADMIN', async () => {
    await runAnalystQuery(
      makeAnalyzeResponse('audit.security_summary', { question: 'Audit holati qanday?' }),
      { port: 18490, userRole: 'STAFF', currentRoute: '/' },
    );
    expect(useAgentHudStore.getState().entries[0].mode).toBe('error');
    expect(useAgentHudStore.getState().entries[0].error).toContain('SUPER_ADMIN');

    vi.mocked(runDirectAgentQuery).mockRejectedValueOnce(new TypeError('Offline'));
    await runAnalystQuery(
      makeAnalyzeResponse('audit.security_summary', { question: 'Audit holati qanday?' }),
      { port: 18490, userRole: 'SUPER_ADMIN', currentRoute: '/audit' },
    );
    const latest = useAgentHudStore.getState().entries.at(-1);
    expect(latest?.mode).toBe('facts');
    expect(latest?.kpis[0].value).toBe('19');
  });

  it('tracks chronological chat entries and resets expanded state on panel close', () => {
    const hud = useAgentHudStore.getState();
    hud.setPanelOpen(true);
    hud.toggleExpanded();
    expect(useAgentHudStore.getState().expanded).toBe(true);
    hud.setPanelOpen(false);
    expect(useAgentHudStore.getState().panelOpen).toBe(false);
    expect(useAgentHudStore.getState().expanded).toBe(false);
  });
});
