import type {
  Application,
  CriminalCase,
  CriminalCaseImportPreviewResult,
  CriminalCaseStatFlags,
  CriminalCaseStats,
  CriminalCaseSuggestedApplication,
  PaginatedResponse,
} from '@/types/models';

import { apiClient } from '../axios';

export interface CriminalCaseDistrictReportMethodMeta {
  id: string;
  name: string;
  group_name: string | null;
  sort_order: number;
  count: number;
  totalLoss: number;
}

export interface CriminalCaseDistrictReportCrimeMeta {
  id: string;
  article: string;
  title: string | null;
  label: string;
  sort_order: number;
  count: number;
  totalLoss: number;
  unspecifiedMethodCount: number;
  methods: CriminalCaseDistrictReportMethodMeta[];
}

export interface CriminalCaseDistrictReportRow {
  districtId: string;
  districtName: string;
  totalCount: number;
  sharePercent: number;
  solvedCount: number;
  solvedRate: number;
  sentToCourtCount: number;
  inInvestigationCount: number;
  wantedCount: number;
  suspendedCount: number;
  terminatedCount: number;
  linkedCount: number;
  unlinkedCount: number;
  linkedPercent: number;
  totalLoss: number;
  resolvedLoss: number;
  avgLoss: number;
  unspecifiedCrimeCount: number;
  crimeCounts: Record<string, number>;
  crimeLoss: Record<string, number>;
  methodCounts: Record<string, Record<string, number>>;
}

export interface NeighborhoodCriminalCaseItem {
  id: string;
  case_number: string | null;
  victim_full_name: string | null;
  fabula: string | null;
  crime_article: string | null;
  crime_title: string | null;
  amount: number;
  date: string | null;
  is_solved: boolean;
  procedural_stage: string | null;
}

export interface ArticleStat {
  article: string;
  district_id: string | null;
  count: number;
}

/** null — status yoki natija kiritilmagan */
export interface OutcomeStat {
  status: string | null;
  result: string | null;
  district_id: string | null;
  count: number;
}

export interface CriminalCaseMapStatsResponse {
  total: number;
  totalDamage: number;
  /** Tuman ham, kiber-tuman ham ko'rsatilmagan ishlar soni */
  unassignedCount?: number;
  /** Modda × tuman */
  byArticle?: ArticleStat[];
  /** Kartochka statusi × tergov natijasi × tuman */
  byOutcome?: OutcomeStat[];
  byDistrict: Array<{
    id: string;
    name: string;
    region_id?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    population?: number | null;
    count: number;
    totalLoss: number;
    percent: number;
    crimeBreakdown?: { fraud: number; theft: number; other: number };
    crimeLoss?: { fraud: number; theft: number; other: number };
    methodCounts?: Record<string, number>;
  }>;
  byNeighborhood: Array<{
    id: string;
    name: string;
    district_id: string;
    district_name: string | null;
    latitude?: number | null;
    longitude?: number | null;
    population?: number | null;
    count: number;
    totalLoss: number;
    percent: number;
    crimeBreakdown?: { fraud: number; theft: number; other: number };
    crimeLoss?: { fraud: number; theft: number; other: number };
    methodCounts?: Record<string, number>;
  }>;
}

export interface CriminalCaseDistrictReportResponse {
  period: string;
  startDate: string;
  endDate: string;
  summary: Omit<CriminalCaseDistrictReportRow, 'districtId' | 'districtName' | 'sharePercent'>;
  crimeCatalog: CriminalCaseDistrictReportCrimeMeta[];
  rows: CriminalCaseDistrictReportRow[];
}

export interface CriminalCaseListParams {
  page?: number;
  limit?: number;
  search?: string;
  district_id?: string;
  crime_id?: string;
  crime_method_id?: string;
  procedural_stage?: string;
  platform?: string;
  has_data_quality_warning?: 'true' | 'false' | '';
  link_state?: 'all' | 'linked' | 'unlinked';
  is_solved?: 'true' | 'false' | '';
  /** '1' — faqat joriy hodim mas'uliyatiga mos yozuvlar */
  mine?: string;
  date_from?: string;
  date_to?: string;
  committed_from?: string;
  committed_to?: string;
  crime_part?: string;
  crime_band?: string;
  min_amount?: number;
  max_amount?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}

export interface SaveCriminalCasePayload {
  external_stat_id?: string | null;
  account_type?: string | null;
  case_number?: string | null;
  suspect_tree?: unknown[] | null;
  transfers?: Record<string, unknown>[] | null;
  damages?: Record<string, unknown>[] | null;
  is_attempt_jk25?: string | null;
  crime_id?: string | null;
  crime_article_raw?: string | null;
  crime_part?: string | null;
  crime_band?: string | null;
  committed_at?: string | null;
  committed_time_note?: string | null;
  decision_label?: string | null;
  initiated_at?: string | null;
  registered_at?: string | null;
  region_name?: string | null;
  district_id?: string | null;
  neighborhood_id?: string | null;
  cyber_district_id?: string | null;
  sector?: string | null;
  card_approval_status?: string | null;
  investigation_result?: string | null;
  crime_gravity?: string | null;
  classification?: string | null;
  investigating_organ_id?: string | null;
  investigator_id?: string | null;
  investigator_raw?: string | null;
  fabula?: string | null;
  stat_flags?: CriminalCaseStatFlags | null;
  refusal_organ?: string | null;
  is_solved?: boolean;
  solved_raw?: string | null;
  officer_notes?: string | null;
}

export interface CriminalCaseDistrictReportParams {
  period?: string;
  startDate?: string;
  endDate?: string;
  min_amount?: number;
  max_amount?: number;
  crime_id?: string;
  crime_method_id?: string;
  procedural_stage?: string;
  platform?: string;
  is_solved?: string;
  link_state?: 'linked' | 'unlinked';
}

export interface CriminalCaseVictimItem {
  id: string;
  case_number: string | null;
  crime_article_raw: string | null;
  initiated_at: string | null;
  district_name: string | null;
  is_solved: boolean;
  damage_amount: string | null;
  damage_currency: string | null;
}

function cleanListParams(params?: CriminalCaseListParams) {
  return Object.fromEntries(
    Object.entries(params ?? {}).filter(
      ([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all',
    ),
  );
}

export const criminalCasesApi = {
  getAll: async (params?: CriminalCaseListParams) => {
    const res = await apiClient.get<PaginatedResponse<CriminalCase>>('/criminal-cases', {
      params: cleanListParams(params),
    });
    return res.data;
  },

  /** Ro'yxat filtriga mos hamma ishlar (faqat ochiq sahifa emas) */
  exportExcel: async (params?: Omit<CriminalCaseListParams, 'page' | 'limit'>) => {
    const res = await apiClient.get<Blob>('/criminal-cases/export/excel', {
      params: cleanListParams(params),
      responseType: 'blob',
    });
    return res.data;
  },

  getStats: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    district_id?: string;
  }) => {
    const res = await apiClient.get<CriminalCaseStats>('/criminal-cases/stats', { params });
    return res.data;
  },

  getMapStats: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    crime_method_id?: string;
  }) => {
    const res = await apiClient.get<CriminalCaseMapStatsResponse>('/criminal-cases/map-stats', {
      params,
    });
    return res.data;
  },

  getByNeighborhood: async (
    neighborhoodId: string,
    params?: {
      period?: string;
      startDate?: string;
      endDate?: string;
      crime_category?: 'all' | 'fraud' | 'theft' | 'other';
      crime_method_id?: string;
    },
  ) => {
    const res = await apiClient.get<NeighborhoodCriminalCaseItem[]>(
      `/criminal-cases/by-neighborhood/${neighborhoodId}`,
      { params },
    );
    return res.data;
  },

  getDistrictReport: async (params?: CriminalCaseDistrictReportParams) => {
    const res = await apiClient.get<CriminalCaseDistrictReportResponse>(
      '/criminal-cases/district-report',
      { params },
    );
    return res.data;
  },

  exportDistrictReportExcel: async (params?: CriminalCaseDistrictReportParams) => {
    const res = await apiClient.get<Blob>('/criminal-cases/district-report/export', {
      params,
      responseType: 'blob',
    });
    return res.data;
  },

  getByVictimCitizen: async (citizenId: string) => {
    const res = await apiClient.get<CriminalCaseVictimItem[]>(
      `/criminal-cases/by-victim/${citizenId}`,
    );
    return res.data;
  },

  getById: async (id: string) => {
    const res = await apiClient.get<CriminalCase>(`/criminal-cases/${id}`);
    return res.data;
  },

  getSuggestedApplications: async (id: string) => {
    const res = await apiClient.get<CriminalCaseSuggestedApplication[]>(
      `/criminal-cases/${id}/suggested-applications`,
    );
    return res.data;
  },

  searchApplications: async (id: string, search?: string) => {
    const res = await apiClient.get<Application[]>(`/criminal-cases/${id}/search-applications`, {
      params: search?.trim() ? { search: search.trim() } : undefined,
    });
    return res.data;
  },

  create: async (payload: SaveCriminalCasePayload) => {
    const res = await apiClient.post<CriminalCase>('/criminal-cases', payload);
    return res.data;
  },

  update: async (id: string, payload: SaveCriminalCasePayload) => {
    const res = await apiClient.patch<CriminalCase>(`/criminal-cases/${id}`, payload);
    return res.data;
  },

  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean }>(`/criminal-cases/${id}`);
    return res.data;
  },

  bulkDelete: async (
    selection:
      | string[]
      | {
          mode?: 'ids' | 'filter';
          ids?: string[];
          excluded_ids?: string[];
          filters?: Record<string, string | undefined>;
        },
  ) => {
    const body = Array.isArray(selection) ? { mode: 'ids' as const, ids: selection } : selection;
    const res = await apiClient.post<{ success: boolean; affected: number }>(
      '/criminal-cases/bulk-delete',
      body,
    );
    return res.data;
  },

  bulkUpdateSolved: async (
    selection:
      | string[]
      | {
          mode?: 'ids' | 'filter';
          ids?: string[];
          excluded_ids?: string[];
          filters?: Record<string, string | undefined>;
        },
    is_solved: boolean,
  ) => {
    const body = Array.isArray(selection)
      ? { mode: 'ids' as const, ids: selection, is_solved }
      : { ...selection, is_solved };
    const res = await apiClient.patch<{ success: boolean; affected: number }>(
      '/criminal-cases/bulk-solved',
      body,
    );
    return res.data;
  },

  reanalyzeAll: async () => {
    const res = await apiClient.post<{
      totalAnalyzed: number;
      solvedCount: number;
      withDamageCount: number;
      withMethodCount: number;
      withVictimCount: number;
      linkedCardsCount: number;
      linkedPhonesCount: number;
      cleanedInvestigatorsCount: number;
      removedBogusInvestigatorsCount: number;
      dataQualityWarningsCount: number;
    }>('/criminal-cases/reanalyze', {}, { timeout: 180000 });
    return res.data;
  },

  previewImportExcel: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<CriminalCaseImportPreviewResult>(
      '/criminal-cases/import/preview',
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      },
    );
    return res.data;
  },

  linkApplications: async (id: string, applicationIds: string[]) => {
    const res = await apiClient.post<CriminalCase>(`/criminal-cases/${id}/applications`, {
      application_ids: applicationIds,
    });
    return res.data;
  },

  unlinkApplication: async (id: string, applicationId: string) => {
    const res = await apiClient.delete<CriminalCase>(
      `/criminal-cases/${id}/applications/${applicationId}`,
    );
    return res.data;
  },
};
