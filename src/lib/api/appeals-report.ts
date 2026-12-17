import { apiClient } from '../axios';

export type AppealsReportScript = 'krill' | 'lotin';

export const appealsReportApi = {
  /** "Мурожаатлар" kunlik hisoboti (.docx) — tizimdagi arizalardan, sana bo'yicha */
  downloadDocx: async (date: string, script: AppealsReportScript) => {
    const res = await apiClient.get<Blob>('/appeals-report/docx', {
      params: { date, script },
      responseType: 'blob',
    });
    return res.data;
  },
};
