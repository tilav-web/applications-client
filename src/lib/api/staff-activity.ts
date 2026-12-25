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

export const staffActivityApi = {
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
