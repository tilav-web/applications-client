import { apiClient } from '../axios';
import type { DocumentEditorConfigResponse } from './documents';

export interface RegionalSummaryItem {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  summary_date: string;
  current_version: number;
  file_name: string;
  size: number;
  created_by_id: string | null;
  uploader_name: string | null;
  uploader_district: string | null;
  created_at: string;
  updated_at: string;
}

export interface RegionalSummaryListParams {
  page?: number;
  limit?: number;
  search?: string;
  date_from?: string;
  date_to?: string;
  uploader_id?: string;
}

export interface RegionalSummaryListResponse {
  data: RegionalSummaryItem[];
  meta: { total: number; page: number; limit: number; total_pages: number };
}

export interface RegionalSummaryVersion {
  version: number;
  size: number;
  source: 'upload' | 'onlyoffice';
  edited_by_id: string | null;
  edited_by_name: string | null;
  created_at: string;
  is_current: boolean;
}

export interface RegionalSummaryUploader {
  id: string;
  name: string;
}

/** Svodkaning qaysi qismi yuklanadi: 'appeals' — faqat IT murojaatlari bo'limi */
export type RegionalSummaryEnrichPart = 'appeals' | 'full';

export interface RegionalSummaryEnrichStats {
  total: number;
  matched: number;
  nameMismatch: number;
  notFound: number;
}

function parseEnrichStats(raw: unknown): RegionalSummaryEnrichStats | null {
  if (typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as RegionalSummaryEnrichStats;
  } catch {
    return null;
  }
}

export const MAX_SUMMARY_FILE_BYTES = 25 * 1024 * 1024;

export const regionalSummariesApi = {
  list: async (params: RegionalSummaryListParams) => {
    const res = await apiClient.get<RegionalSummaryListResponse>('/regional-summaries', {
      params,
    });
    return res.data;
  },
  uploaders: async () => {
    const res = await apiClient.get<RegionalSummaryUploader[]>('/regional-summaries/uploaders');
    return res.data;
  },
  upload: async (payload: { file: File; title?: string; summary_date?: string }) => {
    const formData = new FormData();
    formData.append('file', payload.file);
    if (payload.title) formData.append('title', payload.title);
    if (payload.summary_date) formData.append('summary_date', payload.summary_date);
    const res = await apiClient.post<RegionalSummaryItem>('/regional-summaries', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
  update: async (id: string, payload: { title?: string; summary_date?: string }) => {
    const res = await apiClient.patch<RegionalSummaryItem>(
      `/regional-summaries/${encodeURIComponent(id)}`,
      payload,
    );
    return res.data;
  },
  remove: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean }>(
      `/regional-summaries/${encodeURIComponent(id)}`,
    );
    return res.data;
  },
  getConfig: async (id: string) => {
    const res = await apiClient.get<DocumentEditorConfigResponse>(
      `/regional-summaries/${encodeURIComponent(id)}/config`,
    );
    return res.data;
  },
  getVersions: async (id: string) => {
    const res = await apiClient.get<RegionalSummaryVersion[]>(
      `/regional-summaries/${encodeURIComponent(id)}/versions`,
    );
    return res.data;
  },
  /** Joriy versiya (sessiya cookie orqali ochiladi) */
  getFileUrl: (id: string) => {
    const base = apiClient.defaults.baseURL || '';
    return `${base}/regional-summaries/${encodeURIComponent(id)}/file`;
  },
  /**
   * Kengaytirilgan svodka: IT murojaatlari ostiga tizimdagi ariza maydonlari qo'shilgan.
   * `stats` — nechta E-raqam bog'langani (server `X-Enrich-Stats` sarlavhasi).
   */
  downloadEnriched: async (
    id: string,
    script: 'krill' | 'lotin',
    part: RegionalSummaryEnrichPart = 'full',
  ) => {
    const res = await apiClient.get<Blob>(
      `/regional-summaries/${encodeURIComponent(id)}/enriched`,
      { params: { script, part }, responseType: 'blob' },
    );
    return { blob: res.data, stats: parseEnrichStats(res.headers?.['x-enrich-stats']) };
  },
  /** Sanaga yuklangan svodkaning IT murojaatlari bo'limi (tizim ma'lumotlari bilan) */
  downloadAppeals: async (date: string, script: 'krill' | 'lotin') => {
    const res = await apiClient.get<Blob>('/regional-summaries/appeals', {
      params: { date, script },
      responseType: 'blob',
    });
    return { blob: res.data, stats: parseEnrichStats(res.headers?.['x-enrich-stats']) };
  },
  downloadVersion: async (id: string, version: number) => {
    const res = await apiClient.get<Blob>(
      `/regional-summaries/${encodeURIComponent(id)}/versions/${version}/file`,
      { responseType: 'blob' },
    );
    return res.data;
  },
};
