import { apiClient } from '../axios';

export type ResponsibilityEntityType = 'APPLICATION' | 'CRIMINAL_CASE' | 'DETECTED_CRIME';
export type ResponsibilityCriterion = 'CRIME_METHOD' | 'CRIME' | 'MIN_AMOUNT' | 'REPEAT';

export interface ResponsibilityInput {
  entity_type: ResponsibilityEntityType;
  criterion: ResponsibilityCriterion;
  crime_method_id?: string | null;
  crime_id?: string | null;
  min_amount?: number | null;
}

export interface ResponsibilityItem extends ResponsibilityInput {
  /** Kim belgilagan; tahrirlagichda yangi qo'shilgan qatorda bo'lmaydi */
  source?: 'ADMIN' | 'SELF';
  label?: string;
}

export interface ResponsibilitiesResponse {
  items: ResponsibilityItem[];
}

export interface ResponsibilityOverviewUser {
  id: string;
  username: string;
  role: string;
  first_name: string | null;
  last_name: string | null;
  districts_count: number;
}

export interface ResponsibilityOverview {
  users: ResponsibilityOverviewUser[];
  assignments: Array<ResponsibilityInput & { user_id: string; source: 'ADMIN' | 'SELF' }>;
  /** Oxirgi 30 kundagi yozuvlar: usul + modda juftligi bo'yicha */
  counts: Array<{
    entity_type: ResponsibilityEntityType;
    crime_method_id: string | null;
    crime_id: string | null;
    count: number;
  }>;
}

/** Serverga faqat mezon maydonlari boradi (label/source emas) */
export function toResponsibilityInput(r: ResponsibilityInput): ResponsibilityInput {
  const base = { entity_type: r.entity_type, criterion: r.criterion };
  if (r.criterion === 'CRIME_METHOD') return { ...base, crime_method_id: r.crime_method_id };
  if (r.criterion === 'CRIME') return { ...base, crime_id: r.crime_id };
  if (r.criterion === 'MIN_AMOUNT') return { ...base, min_amount: Number(r.min_amount) };
  return base;
}

export const responsibilitiesApi = {
  getMine: async () => (await apiClient.get<ResponsibilitiesResponse>('/responsibilities/me')).data,
  saveMine: async (items: readonly ResponsibilityInput[], confirmAdminOverride = false) =>
    (
      await apiClient.put<ResponsibilitiesResponse>('/responsibilities/me', {
        items: items.map(toResponsibilityInput),
        confirm_admin_override: confirmAdminOverride,
      })
    ).data,
  getForUser: async (userId: string) =>
    (await apiClient.get<ResponsibilitiesResponse>(`/responsibilities/users/${userId}`)).data,
  saveForUser: async (userId: string, items: readonly ResponsibilityInput[]) =>
    (
      await apiClient.put<ResponsibilitiesResponse>(`/responsibilities/users/${userId}`, {
        items: items.map(toResponsibilityInput),
      })
    ).data,
  getOverview: async () =>
    (await apiClient.get<ResponsibilityOverview>('/responsibilities/overview')).data,
  bulk: async (data: {
    action: 'add' | 'remove';
    user_ids: string[];
    items: readonly ResponsibilityInput[];
  }) =>
    (
      await apiClient.post<{ changed_users: number }>('/responsibilities/bulk', {
        ...data,
        items: data.items.map(toResponsibilityInput),
      })
    ).data,
};
