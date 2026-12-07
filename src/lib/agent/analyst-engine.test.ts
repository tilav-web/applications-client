import { beforeEach, describe, expect, it, vi } from 'vitest';

import { runAnalystQuery } from '@/lib/agent/analyst-engine';
import type { AgentCommandResponse } from '@/lib/agent/site-manifest';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

vi.mock('@/lib/api', () => ({
  applicationsApi: {
    getStatistics: vi.fn(async () => ({
      period: 'today',
      startDate: '2026-12-07',
      endDate: '2026-12-07',
      summary: {
        totalApplications: 14,
        newApplications: 6,
        inProgressApplications: 5,
        resolvedApplications: 3,
        rejectedApplications: 0,
        totalLoss: 85_000_000,
        resolvedLoss: 12_000_000,
        avgLoss: 6_071_428,
        maxLoss: 25_000_000,
        resolutionRate: 21.4,
        comparison: { totalPercentChange: 12.5, lossPercentChange: 8.1 },
      },
      timeline: [],
      byStatus: [],
      byDistrict: [
        { id: 'd1', name: 'Qarshi shahri', count: 6, percent: 42.8, totalLoss: 40_000_000 },
      ],
      byCrime: [
        {
          id: 'c1',
          article: '168-modda',
          title: 'Firibgarlik',
          gravity: null,
          count: 11,
          percent: 78.5,
        },
      ],
    })),
    getSlaOverview: vi.fn(async () => ({
      totalActive: 12,
      overdueCount: 3,
      due24hCount: 2,
      due72hCount: 4,
      extendedCount: 1,
      onTrackCount: 3,
      urgentItems: [
        {
          id: 'app-9',
          application_number: '124/2026',
          citizen_name: 'Karimov A.',
          district_name: 'Qarshi',
        },
      ],
    })),
    getOne: vi.fn(),
    getRelations: vi.fn(),
  },
  reportsApi: {
    getOperationalMatrix: vi.fn(),
  },
  intelligenceApi: {
    globalSearch: vi.fn(),
    getCardDossier: vi.fn(),
    getCitizenDossier: vi.fn(),
    getPhoneDossier: vi.fn(),
    getIdentifierDossier: vi.fn(),
  },
  auditApi: {
    getStats: vi.fn(async () => ({
      total_logs: 420,
      today_count: 19,
      failed_auth_24h: 2,
      exports_24h: 4,
      deletes_24h: 1,
      critical_24h: 0,
    })),
    getTraffic: vi.fn(async () => ({
      timeline: [],
      status_breakdown: {
        total: 100,
        '2xx': 95,
        '3xx': 0,
        '4xx': 5,
        '401': 2,
        '403': 0,
        '429': 0,
        '5xx': 0,
      },
      top_ips: [],
      top_endpoints: [],
      blocked_ips: [],
      crowdsec: { connected: true, decisions: [] },
    })),
  },
}));

vi.mock('@/lib/agent/site-manifest', async () => {
  const actual = await vi.importActual<typeof import('@/lib/agent/site-manifest')>(
    '@/lib/agent/site-manifest',
  );
  return {
    ...actual,
    analyzeFactsWithAgent: vi.fn(async () => ({
      ok: true,
      summary: 'Bugun 14 ta ariza tushdi, eng ko‘pi Qarshi shahrida.',
      highlights: ['Qarshi shahri: 6 ta ariza'],
      mode: 'llm',
    })),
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
    useAgentHudStore.getState().clearEntries();
    useAgentHudStore.getState().setPanelOpen(false);
  });

  it('produces verified KPIs + local AI summary for BOSS on analytics.overview', async () => {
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
  });

  it('strictly blocks audit.security_summary for non-SUPER_ADMIN and allows SUPER_ADMIN', async () => {
    await runAnalystQuery(
      makeAnalyzeResponse('audit.security_summary', { question: 'Audit holati qanday?' }),
      { port: 18490, userRole: 'STAFF', currentRoute: '/' },
    );
    expect(useAgentHudStore.getState().entries[0].mode).toBe('error');
    expect(useAgentHudStore.getState().entries[0].error).toContain('SUPER_ADMIN');

    await runAnalystQuery(
      makeAnalyzeResponse('audit.security_summary', { question: 'Audit holati qanday?' }),
      { port: 18490, userRole: 'SUPER_ADMIN', currentRoute: '/audit' },
    );
    expect(useAgentHudStore.getState().entries[0].mode).toBe('llm');
    expect(useAgentHudStore.getState().entries[0].kpis[0].value).toBe('19');
  });
});
