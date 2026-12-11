import { apiClient } from '../axios';

/** "Таҳлилий маълумот" DOCX hisoboti ko'rsatkichlari (server bilan bir xil shakl). */
export interface AnalyticalReportCountItem {
  label: string;
  count: number;
}

export interface AnalyticalReportAgeGroups {
  under18: number;
  from18to30: number;
  from31to40: number;
  from41to50: number;
  from51to60: number;
  over60: number;
}

export interface AnalyticalReportData {
  startDate: string;
  endDate: string;
  applications: {
    total: number;
    prevTotal: number;
    repeat: number;
    topDistricts: AnalyticalReportCountItem[];
  };
  crimes: {
    total: number;
    prevTotal: number;
    theft: number;
    fraud: number;
    otherArticles: AnalyticalReportCountItem[];
    otherRest: number;
  };
  methods: AnalyticalReportCountItem[];
  methodsOther: number;
  solved: { operative: number; ic: number | null };
  damage: { total: number; recovered: number | null };
  victimsAge: AnalyticalReportAgeGroups;
  investigationText: string;
  apkText: string;
  closingText: string;
}

export const analyticalReportApi = {
  getSummary: async (startDate: string, endDate: string) => {
    const res = await apiClient.get<AnalyticalReportData>('/analytical-report/summary', {
      params: { startDate, endDate },
    });
    return res.data;
  },
  downloadDocx: async (data: AnalyticalReportData) => {
    const res = await apiClient.post('/analytical-report/docx', data, { responseType: 'blob' });
    return res.data as Blob;
  },
};
