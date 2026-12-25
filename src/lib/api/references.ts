import type { CustomIcon } from '@/lib/custom-icon';
import type { GeoJsonPolygon } from '@/lib/geo/polygon-geometry.util';
import type {
  ApplicationSource,
  ApplicationStatusItem,
  Bank,
  Crime,
  CrimeMethod,
  District,
  Neighborhood,
  Occupation,
  OccupationCategory,
  PaginatedResponse,
  PaymentProvider,
  Region,
  RejectionReason,
  SuspectFieldConfig,
  TransferChannel,
} from '@/types/models';

import { apiClient } from '../axios';

// 4.9. Regions API
export const regionsApi = {
  getAll: async (params?: { page?: number; limit?: number; search?: string }) => {
    const res = await apiClient.get<PaginatedResponse<Region>>('/regions', {
      params,
    });
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<Region>(`/regions/${id}`);
    return res.data;
  },
  create: async (data: Partial<Region>) => {
    const res = await apiClient.post<Region>('/regions', data);
    return res.data;
  },
  update: async (id: string, data: Partial<Region>) => {
    const res = await apiClient.patch<Region>(`/regions/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/regions/${id}`);
    return res.data;
  },
};

// 5. Districts API
export const districtsApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    region_id?: string;
  }) => {
    const res = await apiClient.get<PaginatedResponse<District>>('/districts', {
      params,
    });
    return res.data;
  },
  create: async (data: Partial<District>) => {
    const res = await apiClient.post<District>('/districts', data);
    return res.data;
  },
  update: async (id: string, data: Partial<District>) => {
    const res = await apiClient.patch<District>(`/districts/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/districts/${id}`);
    return res.data;
  },
};

// 5.1. Neighborhoods API
export const neighborhoodsApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    district_id?: string;
    search?: string;
  }) => {
    const res = await apiClient.get<PaginatedResponse<Neighborhood>>('/neighborhoods', {
      params,
    });
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<Neighborhood>(`/neighborhoods/${id}`);
    return res.data;
  },
  create: async (data: {
    name: string;
    district_id: string;
    sector?: number | null;
    latitude?: number | null;
    longitude?: number | null;
  }) => {
    const res = await apiClient.post<Neighborhood>('/neighborhoods', data);
    return res.data;
  },
  update: async (
    id: string,
    data: Partial<{
      name: string;
      district_id: string;
      sector?: number | null;
      latitude?: number | null;
      longitude?: number | null;
    }>,
  ) => {
    const res = await apiClient.patch<Neighborhood>(`/neighborhoods/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/neighborhoods/${id}`,
    );
    return res.data;
  },
  getBoundaries: async (districtId?: string) => {
    const res = await apiClient.get<NeighborhoodBoundaryItem[]>('/neighborhoods/boundaries', {
      params: districtId ? { district_id: districtId } : undefined,
    });
    return res.data;
  },
  updateBoundary: async (
    id: string,
    payload: { boundary_geojson: GeoJsonPolygon; update_center?: boolean },
  ) => {
    const res = await apiClient.patch<NeighborhoodBoundaryItem>(
      `/neighborhoods/${id}/boundary`,
      payload,
    );
    return res.data;
  },
  deleteBoundary: async (id: string) => {
    const res = await apiClient.delete<NeighborhoodBoundaryItem>(`/neighborhoods/${id}/boundary`);
    return res.data;
  },
};

export interface NeighborhoodBoundaryItem {
  id: string;
  name: string;
  district_id: string;
  latitude: number | null;
  longitude: number | null;
  boundary_geojson: GeoJsonPolygon | null;
  boundary_area_km2: number | null;
  boundary_updated_at: string | null;
}

// 5.2. Application Statuses API
export const applicationStatusesApi = {
  getAll: async (params?: { page?: number; limit?: number; search?: string }) => {
    const res = await apiClient.get<PaginatedResponse<ApplicationStatusItem>>(
      '/application-statuses',
      {
        params,
      },
    );
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<ApplicationStatusItem>(`/application-statuses/${id}`);
    return res.data;
  },
  create: async (data: Partial<ApplicationStatusItem>) => {
    const res = await apiClient.post<ApplicationStatusItem>('/application-statuses', data);
    return res.data;
  },
  update: async (id: string, data: Partial<ApplicationStatusItem>) => {
    const res = await apiClient.patch<ApplicationStatusItem>(`/application-statuses/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/application-statuses/${id}`,
    );
    return res.data;
  },
};

export const workplacesApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    district_id?: string;
    occupation_category_id?: string;
    occupation_id?: string;
    include_inactive?: boolean;
  }) => {
    const res = await apiClient.get<PaginatedResponse<import('@/types/models').Workplace>>(
      '/workplaces',
      { params },
    );
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<import('@/types/models').Workplace>(`/workplaces/${id}`);
    return res.data;
  },
  create: async (data: {
    name: string;
    district_id?: string | null;
    neighborhood_id?: string | null;
    occupation_category_id?: string | null;
    occupation_ids?: string[];
    address?: string | null;
    inn?: string | null;
    is_active?: boolean;
  }) => {
    const res = await apiClient.post<import('@/types/models').Workplace>('/workplaces', data);
    return res.data;
  },
  update: async (
    id: string,
    data: Partial<{
      name: string;
      district_id?: string | null;
      neighborhood_id?: string | null;
      mahalla_id?: string | null;
      occupation_category_id?: string | null;
      occupation_ids?: string[];
      address?: string | null;
      inn?: string | null;
      is_active?: boolean;
    }>,
  ) => {
    const { mahalla_id, ...rest } = data;
    const normalizedPayload = {
      ...rest,
      ...(rest.neighborhood_id !== undefined
        ? { neighborhood_id: rest.neighborhood_id }
        : mahalla_id !== undefined
          ? { neighborhood_id: mahalla_id }
          : {}),
    };
    const res = await apiClient.patch<import('@/types/models').Workplace>(
      `/workplaces/${id}`,
      normalizedPayload,
    );
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/workplaces/${id}`);
    return res.data;
  },
};

// 5.3. Suspect Field Configs API (Gumonlanuvchi belgilari sozlamalari)
export const suspectFieldConfigsApi = {
  getAll: async (params?: { page?: number; limit?: number; search?: string }) => {
    const res = await apiClient.get<PaginatedResponse<SuspectFieldConfig>>(
      '/suspect-field-configs',
      {
        params,
      },
    );
    return res.data;
  },
  getAllActive: async () => {
    const res = await apiClient.get<SuspectFieldConfig[]>('/suspect-field-configs/active');
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<SuspectFieldConfig>(`/suspect-field-configs/${id}`);
    return res.data;
  },
  create: async (data: Partial<SuspectFieldConfig>) => {
    const res = await apiClient.post<SuspectFieldConfig>('/suspect-field-configs', data);
    return res.data;
  },
  update: async (id: string, data: Partial<SuspectFieldConfig>) => {
    const res = await apiClient.patch<SuspectFieldConfig>(`/suspect-field-configs/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/suspect-field-configs/${id}`,
    );
    return res.data;
  },
};

// 6. Crimes API
export const crimesApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    scope?: 'APPLICATION' | 'CRIMINAL_CODE' | 'ALL';
  }) => {
    const res = await apiClient.get<PaginatedResponse<Crime>>('/crimes', {
      params,
    });
    return res.data;
  },
  create: async (data: Partial<Crime>) => {
    const res = await apiClient.post<Crime>('/crimes', data);
    return res.data;
  },
  update: async (id: string, data: Partial<Crime>) => {
    const res = await apiClient.patch<Crime>(`/crimes/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/crimes/${id}`);
    return res.data;
  },
};

// 6.1. Crime Methods API
export const crimeMethodsApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    group_name?: string;
    crime_id?: string;
  }) => {
    const res = await apiClient.get<PaginatedResponse<CrimeMethod>>('/crime-methods', {
      params,
    });
    return res.data;
  },
  getAllActive: async (crimeId?: string) => {
    const res = await apiClient.get<CrimeMethod[]>('/crime-methods/active', {
      params: crimeId ? { crime_id: crimeId } : undefined,
    });
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<CrimeMethod>(`/crime-methods/${id}`);
    return res.data;
  },
  create: async (
    data: Omit<Partial<CrimeMethod>, 'fields'> & {
      crime_ids?: string[];
      fields?: Array<{
        key?: string;
        label: string;
        field_type?: string;
        options?: string[];
        placeholder?: string;
        is_required?: boolean;
        show_in_excel?: boolean;
        excel_header?: string;
        sort_order?: number;
        is_active?: boolean;
      }>;
    },
  ) => {
    const res = await apiClient.post<CrimeMethod>('/crime-methods', data);
    return res.data;
  },
  update: async (
    id: string,
    data: Omit<Partial<CrimeMethod>, 'fields'> & {
      crime_ids?: string[];
      fields?: Array<{
        key?: string;
        label: string;
        field_type?: string;
        options?: string[];
        placeholder?: string;
        is_required?: boolean;
        show_in_excel?: boolean;
        excel_header?: string;
        sort_order?: number;
        is_active?: boolean;
      }>;
    },
  ) => {
    const res = await apiClient.patch<CrimeMethod>(`/crime-methods/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/crime-methods/${id}`,
    );
    return res.data;
  },
};

// 7. Banks API
export const banksApi = {
  getAll: async (params?: { page?: number; limit?: number; search?: string }) => {
    const res = await apiClient.get<PaginatedResponse<Bank>>('/banks', {
      params,
    });
    return res.data;
  },
  create: async (data: Partial<Bank>) => {
    const res = await apiClient.post<Bank>('/banks', data);
    return res.data;
  },
  update: async (id: string, data: Partial<Bank>) => {
    const res = await apiClient.patch<Bank>(`/banks/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/banks/${id}`);
    return res.data;
  },
};

// 8. Payment Providers API
export const paymentProvidersApi = {
  getAll: async (params?: { page?: number; limit?: number; search?: string }) => {
    const res = await apiClient.get<PaginatedResponse<PaymentProvider>>('/payment-providers', {
      params,
    });
    return res.data;
  },
  create: async (data: Partial<PaymentProvider>) => {
    const res = await apiClient.post<PaymentProvider>('/payment-providers', data);
    return res.data;
  },
  update: async (id: string, data: Partial<PaymentProvider>) => {
    const res = await apiClient.patch<PaymentProvider>(`/payment-providers/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/payment-providers/${id}`,
    );
    return res.data;
  },
};

// 8.1. Transfer Exit Channels API (Dinamik chiqish kanallari)
export const transferChannelsApi = {
  getAll: async (params?: { page?: number; limit?: number; search?: string }) => {
    const res = await apiClient.get<PaginatedResponse<TransferChannel>>('/transfer-channels', {
      params,
    });
    return res.data;
  },
  create: async (data: Partial<TransferChannel>) => {
    const res = await apiClient.post<TransferChannel>('/transfer-channels', data);
    return res.data;
  },
  update: async (id: string, data: Partial<TransferChannel>) => {
    const res = await apiClient.patch<TransferChannel>(`/transfer-channels/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/transfer-channels/${id}`,
    );
    return res.data;
  },
};

// 11. Occupation Categories & Occupations API
export const occupationCategoriesApi = {
  getAll: async (params?: { includeInactive?: boolean }) => {
    const res = await apiClient.get<OccupationCategory[]>('/occupation-categories', { params });
    return res.data;
  },
  create: async (data: Partial<OccupationCategory>) => {
    const res = await apiClient.post<OccupationCategory>('/occupation-categories', data);
    return res.data;
  },
  update: async (id: string, data: Partial<OccupationCategory>) => {
    const res = await apiClient.put<OccupationCategory>(`/occupation-categories/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/occupation-categories/${id}`,
    );
    return res.data;
  },
};

export const occupationsApi = {
  getAll: async (params?: { category_id?: string; includeInactive?: boolean }) => {
    const res = await apiClient.get<Occupation[]>('/occupations', { params });
    return res.data;
  },
  create: async (data: Partial<Occupation> & { category_id: string }) => {
    const res = await apiClient.post<Occupation>('/occupations', data);
    return res.data;
  },
  update: async (id: string, data: Partial<Occupation>) => {
    const res = await apiClient.put<Occupation>(`/occupations/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/occupations/${id}`);
    return res.data;
  },
};

// 11.1. Yuklangan SVG ikonkalar
export const customIconsApi = {
  getAll: async () => {
    const res = await apiClient.get<CustomIcon[]>('/custom-icons');
    return res.data;
  },
  create: async (data: { svg: string; name?: string }) => {
    const res = await apiClient.post<CustomIcon>('/custom-icons', data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/custom-icons/${id}`,
    );
    return res.data;
  },
};

// 12. Application Sources API (Murojaat manbalari: 102, 112, etc.)
export const applicationSourcesApi = {
  getAll: async (params?: { includeInactive?: boolean }) => {
    const res = await apiClient.get<ApplicationSource[]>('/application-sources', { params });
    return res.data;
  },
  create: async (data: Partial<ApplicationSource>) => {
    const res = await apiClient.post<ApplicationSource>('/application-sources', data);
    return res.data;
  },
  update: async (id: string, data: Partial<ApplicationSource>) => {
    const res = await apiClient.put<ApplicationSource>(`/application-sources/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/application-sources/${id}`,
    );
    return res.data;
  },
};

// 13. Rejection Reasons API (Rad etish sabablari)
export const rejectionReasonsApi = {
  getAll: async (params?: { includeInactive?: boolean }) => {
    const res = await apiClient.get<RejectionReason[]>('/rejection-reasons', { params });
    return res.data;
  },
  create: async (data: Partial<RejectionReason>) => {
    const res = await apiClient.post<RejectionReason>('/rejection-reasons', data);
    return res.data;
  },
  update: async (id: string, data: Partial<RejectionReason>) => {
    const res = await apiClient.put<RejectionReason>(`/rejection-reasons/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/rejection-reasons/${id}`,
    );
    return res.data;
  },
};

// 16. Awareness Statuses API (Targ'ibot holatlari)
export const awarenessStatusesApi = {
  getAll: async (includeInactive = false) => {
    const res = await apiClient.get<import('@/types/models').AwarenessStatus[]>(
      '/awareness-statuses',
      {
        params: includeInactive ? { include_inactive: 'true' } : undefined,
      },
    );
    return res.data;
  },
  create: async (data: Partial<import('@/types/models').AwarenessStatus>) => {
    const res = await apiClient.post<import('@/types/models').AwarenessStatus>(
      '/awareness-statuses',
      data,
    );
    return res.data;
  },
  update: async (id: string, data: Partial<import('@/types/models').AwarenessStatus>) => {
    const res = await apiClient.patch<import('@/types/models').AwarenessStatus>(
      `/awareness-statuses/${id}`,
      data,
    );
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/awareness-statuses/${id}`,
    );
    return res.data;
  },
};

// 17. External Systems API (Tashqi tizimlar: CardBlock, E-Elektron, E-Material, CyberControl...)
export const externalSystemsApi = {
  getAll: async (includeInactive = false) => {
    const res = await apiClient.get<import('@/types/models').ExternalSystem[]>(
      '/external-systems',
      {
        params: includeInactive ? { include_inactive: 'true' } : undefined,
      },
    );
    return res.data;
  },
  create: async (data: Partial<import('@/types/models').ExternalSystem>) => {
    const res = await apiClient.post<import('@/types/models').ExternalSystem>(
      '/external-systems',
      data,
    );
    return res.data;
  },
  update: async (id: string, data: Partial<import('@/types/models').ExternalSystem>) => {
    const res = await apiClient.patch<import('@/types/models').ExternalSystem>(
      `/external-systems/${id}`,
      data,
    );
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/external-systems/${id}`,
    );
    return res.data;
  },
};

// 18. Application Row Colors API (Ariza qator ranglari va ma'nolari)
export const rowColorsApi = {
  getAll: async (includeInactive = false) => {
    const res = await apiClient.get<import('@/types/models').ApplicationRowColorItem[]>(
      '/row-colors',
      {
        params: includeInactive ? { include_inactive: 'true' } : undefined,
      },
    );
    return res.data;
  },
  create: async (data: Partial<import('@/types/models').ApplicationRowColorItem>) => {
    const res = await apiClient.post<import('@/types/models').ApplicationRowColorItem>(
      '/row-colors',
      data,
    );
    return res.data;
  },
  update: async (id: string, data: Partial<import('@/types/models').ApplicationRowColorItem>) => {
    const res = await apiClient.patch<import('@/types/models').ApplicationRowColorItem>(
      `/row-colors/${id}`,
      data,
    );
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/row-colors/${id}`);
    return res.data;
  },
};
