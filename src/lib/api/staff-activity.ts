import { apiClient } from '../axios';

export const staffActivityApi = {
  /** Joriy daqiqani faol deb belgilaydi */
  ping: async (section: string): Promise<void> => {
    await apiClient.post('/staff-activity/ping', { section });
  },
};
