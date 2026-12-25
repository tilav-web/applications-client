import type {
  DetectedCrime,
  DetectedCrimeImportCommitResponse,
  DetectedCrimeImportPreviewResponse,
  DetectedCrimeQualification,
  DetectedCrimeStatusItem,
  DetectionSource,
  InvestigatingOrgan,
  Investigator,
  PaginatedResponse,
} from '@/types/models';

import { apiClient } from '../axios';

export const detectionSourcesApi = {
  getAll: async (includeInactive = false) => {
    const res = await apiClient.get<DetectionSource[]>('/detection-sources', {
      params: includeInactive ? { include_inactive: 'true' } : undefined,
    });
    return res.data;
  },
  create: async (data: {
    name: string;
    code?: string;
    description?: string;
    sort_order?: number;
    is_active?: boolean;
  }) => {
    const res = await apiClient.post<DetectionSource>('/detection-sources', data);
    return res.data;
  },
  update: async (
    id: string,
    data: Partial<{
      name: string;
      code?: string;
      description?: string;
      sort_order?: number;
      is_active?: boolean;
    }>,
  ) => {
    const res = await apiClient.patch<DetectionSource>(`/detection-sources/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/detection-sources/${id}`,
    );
    return res.data;
  },
};

export const detectedCrimeStatusesApi = {
  getAll: async (includeInactive = false) => {
    const res = await apiClient.get<DetectedCrimeStatusItem[]>('/detected-crime-statuses', {
      params: includeInactive ? { include_inactive: 'true' } : undefined,
    });
    return res.data;
  },
  create: async (payload: {
    name: string;
    code?: string;
    color?: string;
    is_default?: boolean;
    is_final?: boolean;
    sort_order?: number;
  }) => {
    const res = await apiClient.post<DetectedCrimeStatusItem>('/detected-crime-statuses', payload);
    return res.data;
  },
  update: async (
    id: string,
    payload: {
      name?: string;
      code?: string;
      color?: string;
      is_default?: boolean;
      is_final?: boolean;
      sort_order?: number;
      is_active?: boolean;
    },
  ) => {
    const res = await apiClient.patch<DetectedCrimeStatusItem>(
      `/detected-crime-statuses/${id}`,
      payload,
    );
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/detected-crime-statuses/${id}`,
    );
    return res.data;
  },
};

export const investigatingOrgansApi = {
  getAll: async (params?: {
    search?: string;
    district_id?: string;
    include_inactive?: boolean;
  }) => {
    const res = await apiClient.get<InvestigatingOrgan[]>('/investigating-organs', {
      params: {
        ...(params?.search ? { search: params.search } : {}),
        ...(params?.district_id ? { district_id: params.district_id } : {}),
        ...(params?.include_inactive ? { include_inactive: 'true' } : {}),
      },
    });
    return res.data;
  },
  create: async (data: {
    name: string;
    short_name?: string | null;
    district_id?: string | null;
    is_active?: boolean;
  }) => {
    const res = await apiClient.post<InvestigatingOrgan>('/investigating-organs', data);
    return res.data;
  },
  update: async (
    id: string,
    data: Partial<{
      name: string;
      short_name: string | null;
      district_id: string | null;
      is_active: boolean;
    }>,
  ) => {
    const res = await apiClient.patch<InvestigatingOrgan>(`/investigating-organs/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/investigating-organs/${id}`,
    );
    return res.data;
  },
};

export const investigatorsApi = {
  getAll: async (params?: {
    search?: string;
    district_id?: string;
    investigating_organ_id?: string;
    include_inactive?: boolean;
  }) => {
    const res = await apiClient.get<Investigator[]>('/investigators', {
      params: {
        ...(params?.search ? { search: params.search } : {}),
        ...(params?.district_id ? { district_id: params.district_id } : {}),
        ...(params?.investigating_organ_id
          ? { investigating_organ_id: params.investigating_organ_id }
          : {}),
        ...(params?.include_inactive ? { include_inactive: 'true' } : {}),
      },
    });
    return res.data;
  },
  create: async (data: {
    full_name: string;
    position?: string | null;
    rank?: string | null;
    phone_number?: string | null;
    investigating_organ_id?: string | null;
    district_id?: string | null;
    is_active?: boolean;
  }) => {
    const res = await apiClient.post<Investigator>('/investigators', data);
    return res.data;
  },
  update: async (
    id: string,
    data: Partial<{
      full_name: string;
      position: string | null;
      rank: string | null;
      phone_number: string | null;
      investigating_organ_id: string | null;
      district_id: string | null;
      is_active: boolean;
    }>,
  ) => {
    const res = await apiClient.patch<Investigator>(`/investigators/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/investigators/${id}`,
    );
    return res.data;
  },
};

export interface NeighborhoodDetectedCrimeItem {
  id: string;
  case_number: string | null;
  title: string | null;
  suspect_name: string | null;
  crime_article: string | null;
  crime_title: string | null;
  amount: number;
  date: string | null;
  status_name: string | null;
  status_color: string | null;
  is_solved: boolean;
}

/** Ro'yxat (getAll) filtrlari bilan bir xil: statistika kartalari filtrlangan ro'yxatga mos keladi */
export interface DetectedCrimeStatsFilters {
  search?: string;
  district_id?: string;
  neighborhood_id?: string;
  crime_id?: string;
  detection_source_id?: string;
  crime_status_id?: string;
  qualification_type?: string;
  is_solved?: string;
  /** '1' — faqat joriy hodim mas'uliyatiga mos yozuvlar */
  mine?: string;
  investigator_id?: string;
  investigating_organ_id?: string;
  crime_gravity?: string;
  date_from?: string;
  date_to?: string;
}

export const detectedCrimesApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    district_id?: string;
    neighborhood_id?: string;
    crime_id?: string;
    detection_source_id?: string;
    crime_status_id?: string;
    status_id?: string;
    qualification_type?: string;
    is_solved?: string;
    mine?: string;
    investigator_id?: string;
    investigating_organ_id?: string;
    crime_gravity?: string;
    date_from?: string;
    date_to?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }) => {
    const res = await apiClient.get<PaginatedResponse<DetectedCrime>>('/detected-crimes', {
      params,
    });
    return res.data;
  },
  getOfficers: async () => {
    const res = await apiClient.get<Array<{ id: string; full_name: string }>>(
      '/detected-crimes/officers',
    );
    return res.data;
  },
  getStats: async (params?: DetectedCrimeStatsFilters) => {
    const res = await apiClient.get<{
      total: number;
      criminalCount: number;
      adminCount: number;
      preInvCount: number;
      finalCount: number;
      inProgressCount: number;
      overdueCount: number;
      solvedCount: number;
      unsolvedCount: number;
    }>('/detected-crimes/stats', { params });
    return res.data;
  },
  getMapStats: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    crime_method_id?: string;
  }) => {
    const res = await apiClient.get<{
      total: number;
      totalDamage: number;
      /** Tumani ko'rsatilmagan aniqlangan jinoyatlar soni */
      unassignedCount?: number;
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
        count: number;
        totalLoss: number;
        percent: number;
        crimeBreakdown?: { fraud: number; theft: number; other: number };
        crimeLoss?: { fraud: number; theft: number; other: number };
        methodCounts?: Record<string, number>;
      }>;
    }>('/detected-crimes/map-stats', { params });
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
    const res = await apiClient.get<NeighborhoodDetectedCrimeItem[]>(
      `/detected-crimes/by-neighborhood/${neighborhoodId}`,
      { params },
    );
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<DetectedCrime>(`/detected-crimes/${id}`);
    return res.data;
  },
  getByCitizen: async (citizenId: string) => {
    const res = await apiClient.get<
      Array<{
        id: string;
        case_number: string | null;
        title: string;
        qualification_type: DetectedCrimeQualification;
        crime_article: string | null;
        mjtk_article: string | null;
        district_name: string | null;
        source_name: string | null;
        status_name: string | null;
        status_color: string | null;
        role_in_crime: string;
        detention_status: string;
        detected_at: string;
      }>
    >(`/detected-crimes/citizen/${citizenId}`);
    return res.data;
  },
  checkCitizenRepeat: async (citizenId: string, excludeId?: string) => {
    const res = await apiClient.get<{
      isRepeat: boolean;
      count: number;
      items: Array<{
        id: string;
        case_number: string | null;
        title: string;
        qualification_type: string;
        article: string | null;
        detected_at: string;
        role_in_crime: string;
      }>;
    }>(`/detected-crimes/citizen/${citizenId}/repeat-check`, {
      params: excludeId ? { exclude_id: excludeId } : undefined,
    });
    return res.data;
  },
  create: async (data: Record<string, unknown>) => {
    const res = await apiClient.post<DetectedCrime>('/detected-crimes', data);
    return res.data;
  },
  update: async (id: string, data: Record<string, unknown>) => {
    const res = await apiClient.patch<DetectedCrime>(`/detected-crimes/${id}`, data);
    return res.data;
  },
  extendDeadline: async (
    id: string,
    data: {
      new_deadline_at?: string;
      extend_days?: number;
      reason: string;
      prosecutor_approval_number?: string;
    },
  ) => {
    const res = await apiClient.post<DetectedCrime>(`/detected-crimes/${id}/extend-deadline`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/detected-crimes/${id}`,
    );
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
      '/detected-crimes/bulk-delete',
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
      '/detected-crimes/bulk-solved',
      body,
    );
    return res.data;
  },
  exportExcel: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/detected-crimes/export/excel', {
      params,
      responseType: 'blob',
    });
    return res.data as Blob;
  },
  downloadImportTemplate: async () => {
    const res = await apiClient.get('/detected-crimes/import/template', {
      responseType: 'blob',
    });
    return res.data as Blob;
  },
  previewImport: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await apiClient.post<DetectedCrimeImportPreviewResponse>(
      '/detected-crimes/import/preview',
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return res.data;
  },
  commitImport: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await apiClient.post<DetectedCrimeImportCommitResponse>(
      '/detected-crimes/import/commit',
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return res.data;
  },
};
