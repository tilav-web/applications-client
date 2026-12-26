import { apiClient } from '../axios';

export type ImportJobEntityType = 'CRIMINAL_CASES' | 'APPLICATIONS' | 'DETECTED_CRIMES';
export type ImportJobStatus = 'QUEUED' | 'PARSING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface ImportJobChangedCaseItem {
  id: string;
  external_stat_id?: string | null;
  old_case_number: string | null;
  new_case_number: string;
  synced_applications_count?: number;
}

export interface ImportJobErrorItem {
  rowNumber: number;
  ref?: string | null;
  message: string;
}

export interface ImportJobDetails {
  detectedHeaderRow?: number;
  /** Jinoyat ishlari faylidan «Aniqlangan jinoyatlar»ga yozilgan qatorlar */
  detectedCrimes?: { created: number; updated: number };
  /** Boshqa bo'limda avvaldan borligi uchun o'tkazib yuborilgan qatorlar */
  crossTableConflicts?: number;
  changedCases?: ImportJobChangedCaseItem[];
  errors?: ImportJobErrorItem[];
  errorReportBase64?: string | null;
  errorReportFileName?: string | null;
}

export interface ImportJobState {
  jobId: string;
  entityType: ImportJobEntityType;
  fileName: string;
  fileSize: number;
  userId: string | null;
  authSub: string;
  status: ImportJobStatus;
  phaseLabel: string;
  totalRows: number;
  processedRows: number;
  percent: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  errorCount: number;
  caseNumberChangedCount: number;
  startedAt: string;
  finishedAt: string | null;
  elapsedMs: number;
  estimatedRemainingSec: number | null;
  errorMessage?: string | null;
  linkUrl: string;
  details?: ImportJobDetails;
}

export const importJobsApi = {
  uploadAndEnqueue: async (
    file: File,
    entityType: ImportJobEntityType,
    options?: {
      skipErrors?: boolean;
      /** «Aniqlangan jinoyatlar»ga yoziladigan moddalar (faqat CRIMINAL_CASES) */
      detectedArticles?: string[];
      onUploadProgress?: (percent: number) => void;
    },
  ): Promise<ImportJobState> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('entity_type', entityType);
    if (options?.skipErrors !== undefined) {
      formData.append('skip_errors', options.skipErrors ? 'true' : 'false');
    }
    if (options?.detectedArticles?.length) {
      formData.append('detected_articles', JSON.stringify(options.detectedArticles));
    }
    const res = await apiClient.post<ImportJobState>('/import-jobs/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
      onUploadProgress: (evt) => {
        if (evt.total && evt.total > 0) {
          const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
          options?.onUploadProgress?.(pct);
        }
      },
    });
    return res.data;
  },

  getMyJobs: async (): Promise<ImportJobState[]> => {
    const res = await apiClient.get<ImportJobState[]>('/import-jobs/my');
    return res.data;
  },

  getJobById: async (jobId: string): Promise<ImportJobState> => {
    const res = await apiClient.get<ImportJobState>(`/import-jobs/${jobId}`);
    return res.data;
  },
};
