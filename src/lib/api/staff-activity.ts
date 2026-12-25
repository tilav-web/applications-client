import { apiClient } from '../axios';
import type { HistoryEntityType } from './system';

export interface RecordViewer {
  user_id: string | null;
  name: string;
  role: string;
  views: number;
  first_at: string;
  last_at: string;
}

export type StaffPeriodKey = 'today' | 'week' | 'month' | 'custom';

export interface StaffPeriodParams {
  period: StaffPeriodKey;
  startDate?: string;
  endDate?: string;
}

/** `null` — tanlangan davrda bu ma'lumot hali yig'ilmagan */
export interface StaffActivityRow {
  id: string;
  name: string;
  role: string;
  role_label: string;
  last_active_at: string | null;
  active: boolean;
  active_minutes: number | null;
  created: number;
  changed: number | null;
  status_changed: number;
  viewed: number | null;
  exported: number | null;
  imported: number;
}

interface StaffActivityMeta {
  period: { start_day: string; end_day: string };
  /** Qaysi kundan yig'ilgani (YYYY-MM-DD) */
  tracked_since: { changed: string | null; audit: string | null; active: string | null };
}

export interface StaffOverviewRow extends StaffActivityRow {
  /** null — mas'uliyat belgilanmagan */
  responsible: { total: number; worked: number } | null;
}

export type StaffResponsibleState = 'changed' | 'opened' | 'other' | 'untouched';
export type StaffResponsibleFilter = StaffResponsibleState | 'overdue';

export interface StaffResponsibleItem {
  entity_type: string;
  entity_id: string;
  entity: string;
  record: string | null;
  created_at: string;
  deadline_at: string | null;
  overdue: boolean;
  state: StaffResponsibleState;
  reasons: string[];
  others: string[];
}

export interface StaffResponsibility {
  assigned: boolean;
  totals: Record<StaffResponsibleFilter | 'total', number>;
  items: StaffResponsibleItem[];
  meta: { total: number; page: number; hasNextPage: boolean };
}

export interface StaffOverview extends StaffActivityMeta {
  items: StaffOverviewRow[];
}

export interface StaffDay {
  day: string;
  minutes: number | null;
  works: number;
  viewed: number | null;
}

export interface StaffHour {
  hour: number;
  minutes: number;
  works: number;
  viewed: number;
}

export interface StaffUserActivity extends StaffActivityMeta {
  user: StaffActivityRow;
  days: StaffDay[];
  hours: StaffHour[];
  sections: { section: string; minutes: number }[];
}

export type StaffWorkKind =
  'created' | 'changed' | 'status' | 'viewed' | 'export' | 'import' | 'login' | 'other';
export type StaffTimelineFilter = 'created' | 'changed' | 'viewed' | 'export';

export interface StaffTimelineItem {
  id: string;
  kind: StaffWorkKind;
  at: string;
  from: string | null;
  count: number;
  entity_type: string | null;
  entity_id: string | null;
  entity: string | null;
  record: string | null;
  deleted: boolean;
  detail: string | null;
}

export interface StaffTimelinePage {
  items: StaffTimelineItem[];
  meta: { total: number; page: number; hasNextPage: boolean };
}

export const staffActivityApi = {
  getResponsibility: async (
    id: string,
    params: StaffPeriodParams & { state?: StaffResponsibleFilter; page: number; limit: number },
  ): Promise<StaffResponsibility> =>
    (
      await apiClient.get<StaffResponsibility>(`/staff-activity/users/${id}/responsibility`, {
        params,
      })
    ).data,
  /** `ids` — ekranda ko'rinib turgan hodimlar, o'sha tartibda */
  exportOverview: async (body: StaffPeriodParams & { ids: string[] }): Promise<Blob> =>
    (await apiClient.post<Blob>('/staff-activity/export/excel', body, { responseType: 'blob' }))
      .data,
  exportUser: async (
    id: string,
    params: StaffPeriodParams & { kind?: StaffTimelineFilter },
  ): Promise<Blob> =>
    (
      await apiClient.get<Blob>(`/staff-activity/users/${id}/export/excel`, {
        params,
        responseType: 'blob',
      })
    ).data,
  getOverview: async (params: StaffPeriodParams): Promise<StaffOverview> =>
    (await apiClient.get<StaffOverview>('/staff-activity/overview', { params })).data,
  getUser: async (id: string, params: StaffPeriodParams): Promise<StaffUserActivity> =>
    (await apiClient.get<StaffUserActivity>(`/staff-activity/users/${id}`, { params })).data,
  getTimeline: async (
    id: string,
    params: StaffPeriodParams & { kind?: StaffTimelineFilter; page: number; limit: number },
  ): Promise<StaffTimelinePage> =>
    (await apiClient.get<StaffTimelinePage>(`/staff-activity/users/${id}/timeline`, { params }))
      .data,
  /** Joriy daqiqani faol deb belgilaydi */
  ping: async (section: string): Promise<void> => {
    await apiClient.post('/staff-activity/ping', { section });
  },
  /** Yozuvni kim ko'rgan (faqat SUPER_ADMIN va BOSS) */
  getRecordViews: async (params: {
    entity_type: HistoryEntityType;
    entity_id: string;
  }): Promise<RecordViewer[]> => {
    const res = await apiClient.get<RecordViewer[]>('/staff-activity/record-views', { params });
    return res.data;
  },
};
