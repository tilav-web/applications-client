import type {
  Application,
  ApplicationChainResponse,
  ApplicationRelationsData,
  ApplicationRepeatType,
  ApplicationRowColor,
  Card,
  CardPhoneLinkType,
  Citizen,
  CitizenPreviousApplication,
  InlineCitizenPayload,
  PaginatedResponse,
  Transfer,
} from '@/types/models';

import { API_BASE_URL, apiClient } from '../axios';

export interface ExtractedDamage {
  amount: number | null;
  currency: 'UZS' | 'USD' | 'EUR' | 'RUB';
}

// 1. Applications API
export const applicationsApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    status_id?: string;
    district_id?: string;
    crime_id?: string;
    crime_method_id?: string;
    application_number?: string;
    citizen_name?: string;
    card_number?: string;
    phone_number?: string;
    description?: string;
    date?: string;
    date_from?: string;
    date_to?: string;
    min_amount?: number;
    max_amount?: number;
    relations_filter?: string;
    sla_filter?: string;
    quality_issue?: string;
    repeat_type?: string;
    /** '1' — faqat joriy hodim mas'uliyatiga mos yozuvlar */
    mine?: string;
    awareness_status_id?: string;
    external_system_id?: string;
    external_system_status?: 'not_entered' | 'entered';
    missing_external_system_id?: string;
    row_color?: string;
    has_criminal_case?: string;
    informed?: string;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
  }) => {
    const res = await apiClient.get<PaginatedResponse<Application>>('/applications', { params });
    return res.data;
  },
  getSlaOverview: async () => {
    const res = await apiClient.get<import('@/types/models').SlaOverviewResponse>(
      '/applications/sla/overview',
    );
    return res.data;
  },
  extendDeadline: async (
    id: string,
    data: {
      new_deadline_at?: string;
      extend_days?: number;
      reason: string;
      prosecutor_approval_number?: string;
      prosecutor_approval_date?: string;
      switch_to_extended_status?: boolean;
    },
  ) => {
    const res = await apiClient.post<Application>(`/applications/${id}/extend-deadline`, data);
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<Application>(`/applications/${id}`);
    return res.data;
  },
  getRelations: async (id: string) => {
    const res = await apiClient.get<ApplicationRelationsData>(`/applications/${id}/relations`);
    return res.data;
  },
  getChain: async (id: string) => {
    const res = await apiClient.get<ApplicationChainResponse>(`/applications/${id}/chain`);
    return res.data;
  },
  getByCitizen: async (citizenId: string, excludeId?: string) => {
    const res = await apiClient.get<CitizenPreviousApplication[]>(
      `/applications/by-citizen/${citizenId}`,
      { params: excludeId ? { exclude_id: excludeId } : undefined },
    );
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
    const res = await apiClient.get<NeighborhoodApplicationItem[]>(
      `/applications/by-neighborhood/${neighborhoodId}`,
      { params },
    );
    return res.data;
  },
  extractDamage: async (text: string) => {
    const res = await apiClient.post<ExtractedDamage>('/applications/extract-damage', { text });
    return res.data;
  },
  create: async (data: Record<string, unknown>) => {
    const res = await apiClient.post<Application>('/applications', data);
    return res.data;
  },
  update: async (id: string, data: Record<string, unknown>) => {
    const res = await apiClient.patch<Application>(`/applications/${id}`, data);
    return res.data;
  },
  toggleExternalSystem: async (
    id: string,
    payload: { external_system_id: string; entered: boolean },
  ) => {
    const res = await apiClient.patch<Application>(`/applications/${id}/external-systems`, payload);
    return res.data;
  },
  updateRowColor: async (id: string, row_color: ApplicationRowColor | null) => {
    const res = await apiClient.patch<{
      id: string;
      row_color: ApplicationRowColor | null;
      row_color_by: string | null;
      row_color_updated_at: string | null;
    }>(`/applications/${id}/row-color`, { row_color });
    return res.data;
  },
  bulkUpdateRowColor: async (
    selection:
      | string[]
      | {
          mode?: 'ids' | 'filter';
          ids?: string[];
          excluded_ids?: string[];
          filters?: Record<string, string | number | undefined>;
        },
    row_color: ApplicationRowColor | null,
  ) => {
    const body = Array.isArray(selection)
      ? { mode: 'ids' as const, ids: selection, row_color }
      : { ...selection, row_color };
    const res = await apiClient.patch<{
      updatedCount: number;
      items: Array<{
        id: string;
        row_color: ApplicationRowColor | null;
        row_color_by: string | null;
        row_color_updated_at: string | null;
      }>;
    }>('/applications/bulk/row-color', body);
    return res.data;
  },
  bulkUpdateStatus: async (body: { ids: string[]; status_id: string; note?: string }) => {
    const res = await apiClient.patch<{ updated: number; skipped: number }>(
      '/applications/bulk/status',
      body,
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
          filters?: Record<string, string | number | undefined>;
        },
  ) => {
    const body = Array.isArray(selection) ? { mode: 'ids' as const, ids: selection } : selection;
    const res = await apiClient.post<{ success: boolean; affected: number }>(
      '/applications/bulk/delete',
      body,
    );
    return res.data;
  },
  getEventsStreamUrl: () => {
    const base = API_BASE_URL.replace(/\/+$/, '');
    return `${base}/applications/events/stream`;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/applications/${id}`,
    );
    return res.data;
  },
  getStatistics: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    crime_method_id?: string;
  }) => {
    const res = await apiClient.get<DashboardStatistics>('/applications/statistics', { params });
    return res.data;
  },
  /** Faqat xarita uchun yengil javob (tuman/mahalla kesimi) — to'liq statistikani yuklamaydi */
  getMapStats: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    crime_method_id?: string;
  }) => {
    const res = await apiClient.get<
      Pick<
        DashboardStatistics,
        | 'byDistrict'
        | 'unassignedCount'
        | 'byNeighborhood'
        | 'byOccupation'
        | 'byVictim'
        | 'byAwareness'
        | 'scopedDistrictNames'
      >
    >('/applications/map-stats', { params });
    return res.data;
  },
  getDistrictReport: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    min_amount?: number;
    max_amount?: number;
    crime_id?: string;
    crime_method_id?: string;
    status?: string;
    repeat_type?: string;
    has_criminal_case?: string;
    sla_filter?: string;
    informed?: string;
  }) => {
    const res = await apiClient.get<DistrictReportResponse>('/applications/district-report', {
      params,
    });
    return res.data;
  },
  exportDistrictReportExcel: async (params?: {
    period?: string;
    startDate?: string;
    endDate?: string;
    expandedCrimeIds?: string[];
    min_amount?: number;
    max_amount?: number;
    crime_id?: string;
    crime_method_id?: string;
    status?: string;
    repeat_type?: string;
    has_criminal_case?: string;
    sla_filter?: string;
    informed?: string;
  }) => {
    const res = await apiClient.get('/applications/district-report/export', {
      params: {
        period: params?.period,
        startDate: params?.startDate,
        endDate: params?.endDate,
        expandedCrimeIds: params?.expandedCrimeIds?.length
          ? params.expandedCrimeIds.join(',')
          : undefined,
        min_amount: params?.min_amount,
        max_amount: params?.max_amount,
        crime_id: params?.crime_id,
        crime_method_id: params?.crime_method_id,
        status: params?.status,
        repeat_type: params?.repeat_type,
        has_criminal_case: params?.has_criminal_case,
        sla_filter: params?.sla_filter,
        informed: params?.informed,
      },
      responseType: 'blob',
    });
    return res.data as Blob;
  },
  exportExcel: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/applications/export/excel', {
      params,
      responseType: 'blob',
    });
    return res.data as Blob;
  },
  exportCyberControlExcel: async (ids: string[]) => {
    const res = await apiClient.post(
      '/applications/export/cybercontrol-template',
      { ids },
      { responseType: 'blob' },
    );
    return res.data as Blob;
  },
  downloadImportTemplate: async () => {
    const res = await apiClient.get('/applications/import/template', {
      responseType: 'blob',
    });
    return res.data as Blob;
  },
  previewExcelImport: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<ApplicationImportPreviewResponse>(
      '/applications/import/preview',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return res.data;
  },
  commitExcelImport: async (file: File, options?: { skipErrors?: boolean }) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('skip_errors', String(options?.skipErrors !== false));
    const res = await apiClient.post<ApplicationImportCommitResponse>(
      '/applications/import/commit',
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return res.data;
  },
  downloadImportErrorReport: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/applications/import/error-report', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      responseType: 'blob',
    });
    return res.data as Blob;
  },
};

export interface NeighborhoodApplicationItem {
  id: string;
  application_number: string | null;
  citizen_name: string | null;
  description: string | null;
  crime_article: string | null;
  crime_title: string | null;
  amount: number;
  date: string | null;
  status_name: string | null;
  status_color: string | null;
}

export interface ApplicationImportCellError {
  sheet: 'APPLICATIONS' | 'EXTRA_TRANSFERS' | 'SUSPECT_CLUES';
  rowNumber: number;
  columnKey: string;
  message: string;
}

export interface ApplicationImportPreviewRow {
  rowNumber: number;
  linkCode: string | null;
  applicationNumber: string | null;
  date: string | null;
  districtName: string | null;
  citizenFullName: string | null;
  citizenIdentifier: string | null;
  crimeLabel: string | null;
  totalAmount: number;
  currency: string;
  transfersCount: number;
  suspectCluesCount: number;
  nonCardDamagesCount?: number;
  status: 'READY' | 'DUPLICATE' | 'ERROR';
  duplicateReason?: string | null;
  matchedExistingCitizen?: boolean;
  matchedExistingCards?: string[];
  errors: string[];
  cellErrors: ApplicationImportCellError[];
  warnings: string[];
}

export interface ApplicationImportOrphanError {
  sheet: 'EXTRA_TRANSFERS' | 'SUSPECT_CLUES' | 'NON_CARD_DAMAGES';
  rowNumber: number;
  appRef: string | null;
  message: string;
  columnKey: string;
}

export interface ApplicationImportPreviewResponse {
  templateValid: boolean;
  totalRows: number;
  readyCount: number;
  duplicateCount: number;
  errorCount: number;
  orphanErrorsCount: number;
  ignoredExtraColumns: string[];
  rows: ApplicationImportPreviewRow[];
  orphanErrors: ApplicationImportOrphanError[];
}

export interface ApplicationImportCommitResponse {
  totalRows: number;
  createdCount: number;
  skippedDuplicateCount: number;
  failedCount: number;
  createdApplications: Array<{
    id: string;
    rowNumber: number;
    application_number: string | null;
    citizen_name: string | null;
  }>;
  skippedDuplicates: Array<{
    rowNumber: number;
    application_number: string | null;
    reason: string;
  }>;
  failedRows: Array<{
    rowNumber: number;
    application_number: string | null;
    errors: string[];
  }>;
  errorReportBase64: string | null;
  errorReportFileName: string | null;
}

export interface DashboardStatistics {
  period: string;
  startDate: string;
  endDate: string;
  summary: {
    totalApplications: number;
    newApplications: number;
    inProgressApplications: number;
    resolvedApplications: number;
    rejectedApplications: number;
    totalLoss: number;
    cardTransfersLoss?: number;
    nonCardDamagesLoss?: number;
    resolvedLoss: number;
    avgLoss: number;
    maxLoss: number;
    resolutionRate: number;
    comparison: {
      totalPercentChange: number;
      lossPercentChange: number;
    };
  };
  byRepeatType?: {
    primary: number;
    repeat: number;
    duplicate: number;
    supplemental: number;
  };
  byAwarenessStatus?: {
    informedCount: number;
    notInformedCount: number;
    unspecifiedCount: number;
    informedPercent: number;
    items: Array<{
      id: string;
      name: string;
      code: string | null;
      is_informed: boolean;
      source_channel: string | null;
      count: number;
      percent: number;
    }>;
  };
  timeline: Array<{
    date: string;
    label: string;
    total: number;
    resolved: number;
    in_progress: number;
    new: number;
    loss: number;
  }>;
  byStatus: Array<{
    status: string;
    label: string;
    count: number;
    percent: number;
    color: string;
  }>;
  byDistrict: Array<{
    id: string;
    name: string;
    code?: string | null;
    region_id?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    population?: number | null;
    count: number;
    percent: number;
    totalLoss: number;
    crimeBreakdown?: { fraud: number; theft: number; other: number };
    crimeLoss?: { fraud: number; theft: number; other: number };
    methodCounts?: Record<string, number>;
  }>;
  byNeighborhood?: Array<{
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
  /** Kasb toifasi × tuman (fuqaroning kasb toifasi; yo'q bo'lsa "Ko'rsatilmagan") */
  byOccupation?: Array<{
    name: string;
    icon?: string | null;
    district_id: string | null;
    count: number;
    totalLoss: number;
  }>;
  /** Jabrlanuvchi jinsi × yosh guruhi × tuman (murojaatlar soni) */
  byVictim?: Array<{
    district_id: string | null;
    gender: 'male' | 'female' | null;
    age: '0-15' | '16-17' | '18-29' | '30-59' | '60+' | null;
    count: number;
  }>;
  /** Targ'ibot holati × kanal × tuman (`informed: null` — ko'rsatilmagan) */
  byAwareness?: Array<{
    district_id: string | null;
    informed: boolean | null;
    channel: string | null;
    count: number;
  }>;
  byCrime: Array<{
    id: string;
    article: string;
    title: string | null;
    gravity: string | null;
    count: number;
    percent: number;
  }>;
  byCrimeAndMethod?: Array<{
    id: string;
    article: string;
    title: string | null;
    sort_order: number;
    count: number;
    resolvedCount: number;
    totalLoss: number;
    percent: number;
    unspecifiedMethodCount: number;
    methods: Array<{
      id: string;
      code: string | null;
      name: string;
      group_name: string | null;
      count: number;
      resolvedCount: number;
      totalLoss: number;
      percentOfCrime: number;
      percentOfTotal: number;
    }>;
  }>;
  unspecifiedCrimeCount?: number;
  unspecifiedCrimeLoss?: number;
  /** Tumani ko'rsatilmagan arizalar soni */
  unassignedCount?: number;
  byPaymentProvider: Array<{
    name: string;
    count: number;
    totalAmount: number;
    percent: number;
  }>;
  recentApplications: Array<{
    id: string;
    application_number: string | null;
    description: string | null;
    officer_notes?: string | null;
    status: string | null;
    date: string | null;
    created_at: string;
    citizen_name: string | null;
    district_name: string | null;
    crime_article: string | null;
    repeat_type?: ApplicationRepeatType;
    repeat_sequence?: number;
    amount: number | null;
  }>;
  scopedDistrictNames?: string[] | null;
}

export interface DistrictReportMethodMeta {
  id: string;
  name: string;
  group_name: string | null;
  sort_order: number;
  count: number;
  totalLoss: number;
}

export interface DistrictReportCrimeMeta {
  id: string;
  article: string;
  title: string | null;
  label: string;
  sort_order: number;
  count: number;
  totalLoss: number;
  unspecifiedMethodCount: number;
  methods: DistrictReportMethodMeta[];
}

export interface DistrictReportRow {
  districtId: string;
  districtName: string;
  totalCount: number;
  sharePercent: number;
  newCount: number;
  inProgressCount: number;
  resolvedCount: number;
  rejectedCount: number;
  resolutionRate: number;
  criminalCaseCount: number;
  criminalCaseRate?: number;
  primaryCount: number;
  repeatCount: number;
  slaOverdueCount: number;
  informedCount: number;
  awarenessRate: number;
  totalLoss: number;
  resolvedLoss: number;
  avgLoss: number;
  unspecifiedCrimeCount: number;
  unspecifiedCrimeCriminalCaseCount?: number;
  crimeCounts: Record<string, number>;
  crimeCriminalCaseCounts?: Record<string, number>;
  crimeLoss: Record<string, number>;
  methodCounts: Record<string, Record<string, number>>;
  methodCriminalCaseCounts?: Record<string, Record<string, number>>;
}

export interface DistrictReportResponse {
  period: string;
  startDate: string;
  endDate: string;
  summary: Omit<DistrictReportRow, 'districtId' | 'districtName' | 'sharePercent'>;
  crimeCatalog: DistrictReportCrimeMeta[];
  rows: DistrictReportRow[];
}

// 2. Citizens API
export interface CitizenStatsResponse {
  total: number;
  maleCount: number;
  femaleCount: number;
  withPhoneCount: number;
  withPassportCount: number;
  withCardsCount: number;
  topDistricts: Array<{ id: string; name: string; count: number; percent: number }>;
}

export const citizensApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    full_name?: string;
    first_name?: string;
    last_name?: string;
    middle_name?: string;
    passport?: string;
    phone_number?: string;
    card_number?: string;
    pinfl?: string;
    gender?: string;
    district_id?: string;
  }) => {
    const res = await apiClient.get<PaginatedResponse<Citizen>>('/citizens', {
      params,
    });
    return res.data;
  },
  getStats: async () => {
    const res = await apiClient.get<CitizenStatsResponse>('/citizens/stats');
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<Citizen>(`/citizens/${id}`);
    return res.data;
  },
  create: async (data: Partial<Citizen>) => {
    const res = await apiClient.post<Citizen>('/citizens', data);
    return res.data;
  },
  update: async (id: string, data: Partial<Citizen>) => {
    const res = await apiClient.patch<Citizen>(`/citizens/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/citizens/${id}`);
    return res.data;
  },
  exportExcel: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/citizens/export/excel', {
      params,
      responseType: 'blob',
    });
    return res.data as Blob;
  },
};

// 3. Cards API
export interface CardStatsResponse {
  total: number;
  attachedCount: number;
  unattachedCount: number;
  uzcardCount: number;
  humoCount: number;
  visaMasterCount: number;
  otherSystemCount: number;
  topBanks: Array<{ id: string; name: string; count: number; percent: number }>;
}

export const cardsApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    citizen_id?: string;
    bank_id?: string;
    owner_state?: string;
    card_number?: string;
    owner_name?: string;
    phone_number?: string;
    expire_date?: string;
  }) => {
    const res = await apiClient.get<PaginatedResponse<Card>>('/cards', {
      params,
    });
    return res.data;
  },
  getStats: async () => {
    const res = await apiClient.get<CardStatsResponse>('/cards/stats');
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<Card>(`/cards/${id}`);
    return res.data;
  },
  create: async (data: Partial<Card>) => {
    const res = await apiClient.post<Card>('/cards', data);
    return res.data;
  },
  update: async (
    id: string,
    data: Partial<Card> & { owner?: InlineCitizenPayload; detach_citizen?: boolean },
  ) => {
    const res = await apiClient.patch<Card>(`/cards/${id}`, data);
    return res.data;
  },
  attachPhone: async (
    cardId: string,
    data: {
      phone_number: string;
      link_type?: CardPhoneLinkType;
      is_active?: boolean;
      note?: string | null;
      owner_citizen_id?: string | null;
      detach_owner?: boolean;
      owner?: InlineCitizenPayload;
    },
  ) => {
    const res = await apiClient.post<Card>(`/cards/${cardId}/phones`, data);
    return res.data;
  },
  updatePhone: async (
    cardId: string,
    cardPhoneId: string,
    data: {
      link_type?: CardPhoneLinkType;
      is_active?: boolean;
      note?: string | null;
      owner_citizen_id?: string | null;
      detach_owner?: boolean;
      owner?: InlineCitizenPayload;
    },
  ) => {
    const res = await apiClient.patch<Card>(`/cards/${cardId}/phones/${cardPhoneId}`, data);
    return res.data;
  },
  removePhone: async (cardId: string, cardPhoneId: string) => {
    const res = await apiClient.delete<Card>(`/cards/${cardId}/phones/${cardPhoneId}`);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/cards/${id}`);
    return res.data;
  },
  exportExcel: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/cards/export/excel', {
      params,
      responseType: 'blob',
    });
    return res.data as Blob;
  },
};

// 4. Transfers API
export interface TransferStatsResponse {
  total: number;
  totalAmountUzs: number;
  avgAmountUzs: number;
  successCount: number;
  pendingCount: number;
  cancelledCount: number;
  cardToCardCount: number;
  cryptoCount: number;
  otherChannelCount: number;
  topProviders: Array<{
    id: string;
    name: string;
    count: number;
    totalAmount: number;
    percent: number;
  }>;
}

export const transfersApi = {
  /** Terminal/merchant kodi master jadvalda bormi (AGENTS.md 1B — "bazada mavjud" belgisi) */
  lookupCode: async (params: {
    kind: 'terminal' | 'merchant';
    code: string;
    excludeAppId?: string;
  }) => {
    const res = await apiClient.get<{
      found: boolean;
      code: string | null;
      transfersCount: number;
      applicationsCount: number;
    }>('/transfers/codes/lookup', {
      params: {
        kind: params.kind,
        code: params.code,
        exclude_application_id: params.excludeAppId,
      },
    });
    return res.data;
  },
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    application_id?: string;
    status?: string;
    payment_provider_id?: string;
    transaction_id?: string;
    sender_card_number?: string;
    receiver_card_number?: string;
    transfer_date?: string;
  }) => {
    const res = await apiClient.get<PaginatedResponse<Transfer>>('/transfers', {
      params,
    });
    return res.data;
  },
  getStats: async () => {
    const res = await apiClient.get<TransferStatsResponse>('/transfers/stats');
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<Transfer>(`/transfers/${id}`);
    return res.data;
  },
  create: async (data: Record<string, unknown>) => {
    const res = await apiClient.post<Transfer>('/transfers', data);
    return res.data;
  },
  update: async (id: string, data: Record<string, unknown>) => {
    const res = await apiClient.patch<Transfer>(`/transfers/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/transfers/${id}`);
    return res.data;
  },
  exportExcel: async (params?: Record<string, unknown>) => {
    const res = await apiClient.get('/transfers/export/excel', {
      params,
      responseType: 'blob',
    });
    return res.data as Blob;
  },
};
