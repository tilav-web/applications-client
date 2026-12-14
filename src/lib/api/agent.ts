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

export interface AgentFeedbackPayload {
  query: string;
  routed_tool_id: string;
  routing_mode?: string;
  confidence?: number;
  latency_ms?: number;
  rating: 'up' | 'down';
  corrected_tool_id?: string;
  user_note?: string;
  current_route?: string;
  candidate_tool_ids?: string[];
  lang?: string;
  prompt_version?: string;
  routed_params?: Record<string, unknown>;
}

export interface AgentFeedbackQueueItem {
  id: string;
  masked_query: string;
  routed_tool_id: string;
  routing_mode: string;
  latency_ms: number | null;
  rating: 'up' | 'down';
  corrected_tool_id: string | null;
  masked_user_note: string | null;
  review_status: 'auto_gold' | 'pending' | 'approved' | 'rejected';
  user_role: string;
  created_at: string;
  reviewed_at: string | null;
}

export interface AgentFeedbackStatsResponse {
  total: number;
  up_count: number;
  down_count: number;
  positive_rate_pct: number;
  pending_review_count: number;
  approved_prototypes_count: number;
  fast_path_rate_pct: number;
  avg_latency_ms: number;
  top_misfired_tools: Array<{ tool_id: string; count: number }>;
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

  getBreakdown: async (kind: string, period = 'all'): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/analytics/breakdowns', {
      params: { kind, period },
    });
    return res.data;
  },

  getSystemHealth: async (): Promise<AgentFactsApiResponse> => {
    const res = await apiClient.get<AgentFactsApiResponse>('/agent/system-health');
    return res.data;
  },

  submitFeedback: async (
    payload: AgentFeedbackPayload,
  ): Promise<{ id: string; review_status: string; masked_query: string }> => {
    const res = await apiClient.post<{ id: string; review_status: string; masked_query: string }>(
      '/agent/feedback',
      payload,
    );
    return res.data;
  },

  getFeedbackQueue: async (
    status: 'pending' | 'approved' | 'rejected' | 'auto_gold' | 'all' = 'pending',
    limit = 30,
  ): Promise<{ total: number; items: AgentFeedbackQueueItem[] }> => {
    const res = await apiClient.get<{ total: number; items: AgentFeedbackQueueItem[] }>(
      '/agent/feedback/queue',
      { params: { status, limit } },
    );
    return res.data;
  },

  getFeedbackStats: async (): Promise<AgentFeedbackStatsResponse> => {
    const res = await apiClient.get<AgentFeedbackStatsResponse>('/agent/feedback/stats');
    return res.data;
  },

  getFeedbackTools: async (): Promise<Array<{ tool_id: string; title: string }>> => {
    const res =
      await apiClient.get<Array<{ tool_id: string; title: string }>>('/agent/feedback/tools');
    return res.data;
  },

  reviewFeedback: async (
    id: string,
    payload: { review_status: 'approved' | 'rejected'; corrected_tool_id?: string },
  ): Promise<{ id: string; review_status: string; corrected_tool_id: string | null }> => {
    const res = await apiClient.patch<{
      id: string;
      review_status: string;
      corrected_tool_id: string | null;
    }>(`/agent/feedback/${encodeURIComponent(id)}/review`, payload);
    return res.data;
  },

  exportFeedbackJsonl: async (split: 'train' | 'gold-test' = 'train'): Promise<Blob> => {
    const res = await apiClient.get<Blob>('/agent/feedback/export', {
      params: { split },
      responseType: 'blob',
    });
    return res.data;
  },
};
