import type { AnalystActionLink, AnalystKpiItem } from '@/store/use-agent-hud-store';

import { apiClient } from '../axios';

export interface AgentTokenResponse {
  agent_token: string;
  expires_in_sec: number;
  expires_at: string;
  scope: 'agent:read';
}

export interface AgentFactsApiResponse {
  topic: string;
  kpis: AnalystKpiItem[];
  summary: string;
  highlights: string[];
  links: AnalystActionLink[];
  facts: Record<string, unknown>;
}

export interface AgentSearchApiResponse {
  query: string;
  totalCount: number;
  items: Array<{
    id: string;
    category: string;
    title: string;
    subtitle: string | null;
    targetRoute: string | null;
  }>;
}

export const agentApi = {
  createToken: async (): Promise<AgentTokenResponse> => {
    const res = await apiClient.post<AgentTokenResponse>('/auth/agent-token');
    return res.data;
  },

  getOverview: async (period = 'month'): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/overview', {
      params: { period },
    });
    return res.data;
  },

  getDailyBrief: async (): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/daily-brief');
    return res.data;
  },

  getTopicBrief: async (topic: string, period = 'all'): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/topic-brief', {
      params: { topic, period },
    });
    return res.data;
  },

  getDistrict: async (params: {
    district_id?: string;
    name?: string;
  }): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/district', { params });
    return res.data;
  },

  getSlaRisks: async (): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/sla-risks');
    return res.data;
  },

  search: async (q: string, limit = 8): Promise<AgentSearchApiResponse> => {
    const res = await apiClient.get<AgentSearchApiResponse>('/agent/search', {
      params: { q, limit },
    });
    return res.data;
  },

  getEntityByQuery: async (q: string): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/entity', { params: { q } });
    return res.data;
  },

  getEntityById: async (type: string, id: string): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>(
      `/agent/entity/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
    );
    return res.data;
  },

  getApplication: async (id: string): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>(
      `/agent/application/${encodeURIComponent(id)}`,
    );
    return res.data;
  },

  getCriminalCasesSummary: async (period = 'month'): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/criminal-cases/summary', {
      params: { period },
    });
    return res.data;
  },

  getAuditSummary: async (): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/audit-summary');
    return res.data;
  },
};
