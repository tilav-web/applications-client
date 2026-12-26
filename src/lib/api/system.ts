import type { PaginatedResponse } from '@/types/models';

import { apiClient } from '../axios';

// 10. Users API
export interface UserItem {
  id: string;
  username: string;
  role: string;
  is_root?: boolean;
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  assigned_districts?: { id: string; name: string | null }[];
  assigned_crime_methods?: { id: string; name: string; group_name?: string }[];
  created_at?: string;
  updated_at?: string;
}

export interface UserStatsResponse {
  total: number;
  withDistrictsCount: number;
  rootCount: number;
  byRole: Array<{ role: string; count: number; percent: number }>;
}

export const usersApi = {
  getAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    full_name?: string;
    username?: string;
    phone_number?: string;
    district_id?: string;
    crime_method_id?: string;
  }) => {
    const res = await apiClient.get<PaginatedResponse<UserItem>>('/users', { params });
    return res.data;
  },
  getStats: async () => {
    const res = await apiClient.get<UserStatsResponse>('/users/stats');
    return res.data;
  },
  getOne: async (id: string) => {
    const res = await apiClient.get<UserItem>(`/users/${id}`);
    return res.data;
  },
  create: async (data: {
    username: string;
    password?: string;
    role?: string;
    first_name?: string;
    last_name?: string;
    phone_number?: string;
    assigned_district_ids?: string[];
  }) => {
    const res = await apiClient.post<UserItem>('/users', data);
    return res.data;
  },
  update: async (
    id: string,
    data: {
      username?: string;
      password?: string;
      role?: string;
      first_name?: string;
      last_name?: string;
      phone_number?: string;
      assigned_district_ids?: string[];
    },
  ) => {
    const res = await apiClient.patch<UserItem>(`/users/${id}`, data);
    return res.data;
  },
  delete: async (id: string) => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/users/${id}`);
    return res.data;
  },
};

// ============================================================================
// AUDIT LOG & TRAFFIC / CROWDSEC SECURITY API (SUPER_ADMIN)
// ============================================================================
export interface AuditLogItem {
  id: string;
  user_id: string | null;
  username: string | null;
  role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  summary: string | null;
  details: Record<string, unknown> | null;
  method: string;
  path: string;
  ip: string | null;
  user_agent: string | null;
  status_code: number;
  is_success: boolean;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  duration_ms: number;
  request_id?: string | null;
  source?: string | null;
  created_at: string;
}

export type EntityChangeAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'SOFT_DELETE' | 'RESTORE';

export interface EntityChangeItem {
  id: string;
  created_at: string;
  entity_type: string;
  entity_id: string;
  action: EntityChangeAction;
  changes: Record<string, { old: unknown; new: unknown }> | null;
  user_id: string | null;
  username: string | null;
  role: string | null;
  request_id: string | null;
  source: 'HTTP' | 'IMPORT' | 'JOB' | 'SCRIPT' | 'SYSTEM';
  summary: string | null;
  /** Serverda tayyorlangan ko'rinish: nomlar, sana va summa formatlangan, ichki kodlarsiz */
  display: {
    actor: string;
    role: string;
    entity: string;
    record: string | null;
    action: string;
    source: string;
    fields: ChangeDisplayField[];
  };
}

export interface ChangeDisplayField {
  field: string;
  label: string;
  old: string | null;
  new: string | null;
}

export type HistoryEntityType = 'application' | 'criminal_case' | 'detected_crime' | 'citizen';
export type HistoryAction = EntityChangeAction | 'LINK' | 'UNLINK';

/** Yozuv tarixidagi bitta saqlash */
export interface HistoryBlock {
  id: string;
  at: string;
  actor: string;
  role: string;
  source: string | null;
  action: HistoryAction;
  title: string;
  changes: Array<{
    entity_type: string;
    entity: string;
    action: HistoryAction;
    record: string | null;
    fields: ChangeDisplayField[];
  }>;
}

export interface EntityChangesParams {
  page?: number;
  limit?: number;
  entity_type?: string;
  entity_id?: string;
  username?: string;
  action?: string;
  request_id?: string;
  source?: string;
  date_from?: string;
  date_to?: string;
}

export interface AuditStatsResponse {
  total_logs: number;
  today_count: number;
  failed_auth_24h: number;
  exports_24h: number;
  deletes_24h: number;
  critical_24h: number;
}

export interface AuditSettingsResponse {
  audit_retention_days: number;
  audit_archive_to_minio: boolean;
}

export interface TrafficOverviewResponse {
  timeline: { time: string; requests: number }[];
  status_breakdown: {
    total: number;
    '2xx': number;
    '3xx': number;
    '4xx': number;
    '401': number;
    '403': number;
    '429': number;
    '5xx': number;
  };
  top_ips: { ip: string; requests: number; errors: number; is_blocked: boolean }[];
  top_endpoints: { endpoint: string; requests: number }[];
  blocked_ips: {
    ip: string;
    reason: string;
    blocked_by: string;
    blocked_at: string;
    expires_at: string;
  }[];
  crowdsec: {
    connected: boolean;
    decisions: {
      id?: number;
      origin?: string;
      type?: string;
      scope?: string;
      value?: string;
      duration?: string;
      scenario?: string;
    }[];
    error?: string;
  };
}

export const auditApi = {
  getLogs: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    action?: string;
    entity_type?: string;
    severity?: string;
    username?: string;
    entity_id?: string;
    request_id?: string;
    date_from?: string;
    date_to?: string;
  }) => {
    const res = await apiClient.get<PaginatedResponse<AuditLogItem>>('/audit/logs', { params });
    return res.data;
  },
  /** Yozuv tarixi (entity_type+entity_id) yoki global o'zgarishlar ro'yxati (faqat SUPER_ADMIN). */
  getChanges: async (params?: EntityChangesParams) => {
    const res = await apiClient.get<PaginatedResponse<EntityChangeItem>>('/audit/changes', {
      params,
    });
    return res.data;
  },
  /** Yozuv sahifasidagi «Tarix»: saqlashlar bo'yicha guruhlangan. */
  getHistory: async (params: {
    entity_type: HistoryEntityType;
    entity_id: string;
    page: number;
    limit: number;
  }) => {
    const res = await apiClient.get<
      PaginatedResponse<HistoryBlock> & { tracked_since: string | null }
    >('/audit/history', { params });
    return res.data;
  },
  /** O'zgarishlar Excel eksporti (SUPER_ADMIN, ADMIN); cheklangan bo'lsa truncated=true. */
  exportChangesExcel: async (params?: EntityChangesParams) => {
    const res = await apiClient.get('/audit/changes/export/excel', {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `ozgarishlar_${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
    const headers = res.headers as Record<string, string | undefined>;
    return {
      truncated: headers['x-export-truncated'] === 'true',
      rows: Number(headers['x-export-rows'] ?? 0),
    };
  },
  getStats: async () => {
    const res = await apiClient.get<AuditStatsResponse>('/audit/stats');
    return res.data;
  },
  getSettings: async () => {
    const res = await apiClient.get<AuditSettingsResponse>('/audit/settings');
    return res.data;
  },
  updateSettings: async (data: {
    audit_retention_days?: number;
    audit_archive_to_minio?: boolean;
  }) => {
    const res = await apiClient.patch<AuditSettingsResponse>('/audit/settings', data);
    return res.data;
  },
  runCleanup: async () => {
    const res = await apiClient.post<{
      deleted_count: number;
      archived_key: string | null;
      retention_days: number;
    }>('/audit/cleanup');
    return res.data;
  },
  exportExcel: async (params?: Record<string, string | undefined>) => {
    const res = await apiClient.get('/audit/export/excel', {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit_jurnal_${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
  },
  getTraffic: async () => {
    const res = await apiClient.get<TrafficOverviewResponse>('/audit/traffic');
    return res.data;
  },
  blockIp: async (data: { ip: string; reason?: string; duration_hours?: number }) => {
    const res = await apiClient.post('/audit/traffic/block-ip', data);
    return res.data;
  },
  unblockIp: async (ip: string) => {
    const res = await apiClient.delete(`/audit/traffic/block-ip/${encodeURIComponent(ip)}`);
    return res.data;
  },
};

// =========================================================================
// 16. NOTIFICATIONS & TELEGRAM BOT API
// =========================================================================

export interface NotificationItem {
  id: string;
  user_id: string;
  type:
    | 'HIGH_VALUE_ALERT'
    | 'CROSS_CASE_MATCH'
    | 'SLA_WARNING'
    | 'SLA_OVERDUE'
    | 'NEW_APPLICATION'
    | 'NEW_CRIMINAL_CASE'
    | 'NEW_DETECTED_CRIME'
    | 'RESPONSIBILITY_CHANGED'
    | 'RESPONSIBILITY_ASSIGNED'
    /** Eski yozuvlar uchun — endi yuborilmaydi */
    | 'CRIME_METHOD_ASSIGNED'
    /** Eski yozuvlar va rahbarga muddat uzaytirish xabari */
    | 'STATUS_CHANGED'
    | 'RECORD_CHANGED'
    | 'RESPONSIBILITY_LOST'
    | 'WATCH_MATCH'
    | 'SECURITY_ALERT'
    | 'DAILY_DIGEST'
    | 'SYSTEM';
  priority: 'CRITICAL' | 'WARNING' | 'INFO';
  title: string;
  message: string;
  link_url: string | null;
  metadata?: Record<string, unknown> | null;
  is_read: boolean;
  read_at: string | null;
  sent_to_telegram: boolean;
  created_at: string;
}

export interface NotificationPrefs {
  telegram_enabled: boolean;
  high_value: boolean;
  cross_case: boolean;
  watch_match: boolean;
  sla: boolean;
  new_application: boolean;
  new_criminal_case: boolean;
  new_detected_crime: boolean;
  status_changed: boolean;
  daily_digest: boolean;
  security: boolean;
  /** Yangi yozuv xabarida ko'rinadigan maydonlar */
  app_feed: AppFeedPrefs;
  /** Xabar turi -> qayerga borishi. O'zgarishlar bo'lim bo'yicha: `changed:APPLICATION` */
  channels: Record<string, ChannelPrefs>;
  changes: ChangeRules;
}

export interface ChannelPrefs {
  bell: boolean;
  telegram: boolean;
}

/** Bo'lim -> maydon -> yoqiq/o'chiq (faqat standartdan farqi) */
export type ChangeRules = Record<string, Record<string, boolean>>;

export interface ChangeCatalogGroup {
  key: string;
  label: string;
  default_on: boolean;
  fields: Array<{ key: string; label: string }>;
}

export interface ChangeCatalogSection {
  kind: string;
  label: string;
  noun: string;
  groups: ChangeCatalogGroup[];
}

export type AppFeedField =
  | 'number'
  | 'date'
  | 'applicant'
  | 'phone'
  | 'district'
  | 'mahalla'
  | 'crime'
  | 'method'
  | 'amount'
  | 'cards'
  | 'status'
  | 'fabula';

export interface AppFeedPrefs {
  fields: AppFeedField[];
}

export interface MyNotificationPrefsResponse {
  telegram_connected: boolean;
  telegram_username: string | null;
  telegram_first_name: string | null;
  bot_available: boolean;
  bot_username: string | null;
  bot_name: string | null;
  prefs: NotificationPrefs;
  /** Hududiy huquq: tuman nomlari; null — butun viloyat */
  district_scope?: string[] | null;
}

export interface TelegramBotConfigView {
  is_configured: boolean;
  enabled: boolean;
  polling_active: boolean;
  bot_id: string | null;
  bot_username: string | null;
  bot_name: string | null;
  token_masked: string | null;
}

export interface NotificationAdminSettingsResponse {
  bot: TelegramBotConfigView;
  linkedUsersCount: number;
  queue?: {
    connected: boolean;
    delayed: number;
    waiting: number;
    active: number;
    failed: number;
  };
  rules: {
    high_value_threshold: number;
    sla_days: number;
    sla_warn_hours_before?: number;
    sla_urgent_hours_before?: number;
    sla_escalate_hours_after?: number;
    sla_max_extension_days?: number;
    daily_digest_enabled: boolean;
    daily_digest_hour: number;
  };
}

export const notificationsApi = {
  getMine: async (params?: { page?: number; limit?: number; unreadOnly?: boolean }) => {
    const cleanParams: Record<string, string | number> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.limit) cleanParams.limit = params.limit;
    if (params?.unreadOnly) cleanParams.unreadOnly = 'true';
    const res = await apiClient.get<{
      items: NotificationItem[];
      unreadCount: number;
      meta: { total: number; page: number; limit: number; totalPages: number };
    }>('/notifications', { params: cleanParams });
    return res.data;
  },
  markRead: async (id: string) => {
    const res = await apiClient.patch<{ success: boolean }>(`/notifications/${id}/read`);
    return res.data;
  },
  markAllRead: async () => {
    const res = await apiClient.post<{ success: boolean }>('/notifications/read-all');
    return res.data;
  },
  getPreferences: async () => {
    const res = await apiClient.get<MyNotificationPrefsResponse>('/notifications/preferences');
    return res.data;
  },
  /** O'zgarish xabarlari uchun bo'limlar va tanlanadigan maydonlar */
  getCatalog: async () => {
    const res = await apiClient.get<{ sections: ChangeCatalogSection[] }>('/notifications/catalog');
    return res.data;
  },
  updatePreferences: async (data: Partial<NotificationPrefs>) => {
    const res = await apiClient.patch<MyNotificationPrefsResponse>(
      '/notifications/preferences',
      data,
    );
    return res.data;
  },
  generateTelegramLink: async () => {
    const res = await apiClient.post<{
      available: boolean;
      deep_link?: string;
      bot_username?: string;
      expires_in_minutes?: number;
      message?: string;
    }>('/notifications/telegram/link-token');
    return res.data;
  },
  unlinkTelegram: async () => {
    const res = await apiClient.delete<{ success: boolean }>('/notifications/telegram/unlink');
    return res.data;
  },
  sendTest: async () => {
    const res = await apiClient.post<{ success: boolean; sentToTelegram: boolean }>(
      '/notifications/test',
    );
    return res.data;
  },
  getAdminSettings: async () => {
    const res = await apiClient.get<NotificationAdminSettingsResponse>(
      '/notifications/admin/settings',
    );
    return res.data;
  },
  updateAdminRules: async (data: {
    high_value_threshold?: number;
    sla_days?: number;
    sla_warn_hours_before?: number;
    sla_urgent_hours_before?: number;
    sla_escalate_hours_after?: number;
    sla_max_extension_days?: number;
    daily_digest_enabled?: boolean;
    daily_digest_hour?: number;
  }) => {
    const res = await apiClient.patch<NotificationAdminSettingsResponse>(
      '/notifications/admin/settings',
      data,
    );
    return res.data;
  },
  reconcileSlaQueue: async () => {
    const res = await apiClient.post<{ scheduled: number }>('/notifications/admin/sla/reconcile');
    return res.data;
  },
  configureTelegramBot: async (data: { token: string; enabled?: boolean }) => {
    const res = await apiClient.post<TelegramBotConfigView>(
      '/notifications/admin/telegram/configure',
      data,
    );
    return res.data;
  },
  toggleTelegramBot: async (enabled: boolean) => {
    const res = await apiClient.post<TelegramBotConfigView>(
      '/notifications/admin/telegram/toggle',
      {
        enabled,
      },
    );
    return res.data;
  },
  removeTelegramBot: async () => {
    const res = await apiClient.delete<TelegramBotConfigView>('/notifications/admin/telegram');
    return res.data;
  },
  sendDigestNow: async () => {
    const res = await apiClient.post<{ sentCount: number }>('/notifications/admin/digest/send-now');
    return res.data;
  },
};
