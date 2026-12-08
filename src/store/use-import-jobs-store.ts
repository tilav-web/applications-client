import { create } from 'zustand';

import type { ImportJobEntityType, ImportJobState } from '@/lib/api/import-jobs';

export function isJobActive(status?: string): boolean {
  return status === 'QUEUED' || status === 'PARSING' || status === 'PROCESSING';
}

interface ImportJobsStoreState {
  jobs: ImportJobState[];
  dialogOpen: boolean;
  dialogEntityType: ImportJobEntityType;
  activeJobId: string | null;
  dismissedWidgetIds: string[];

  openDialogFor: (entityType: ImportJobEntityType) => void;
  openJobDialog: (jobId: string) => void;
  startNewUploadInDialog: () => void;
  closeDialog: () => void;
  setJobs: (jobs: ImportJobState[]) => void;
  upsertJob: (job: ImportJobState) => void;
  dismissWidget: (jobId: string) => void;
  reset: () => void;
}

export const useImportJobsStore = create<ImportJobsStoreState>((set, get) => ({
  jobs: [],
  dialogOpen: false,
  dialogEntityType: 'CRIMINAL_CASES',
  activeJobId: null,
  dismissedWidgetIds: [],

  openDialogFor: (entityType) => {
    const runningForType = get().jobs.find(
      (j) => j.entityType === entityType && isJobActive(j.status),
    );
    set({
      dialogOpen: true,
      dialogEntityType: entityType,
      activeJobId: runningForType ? runningForType.jobId : null,
    });
  },

  openJobDialog: (jobId) => {
    const found = get().jobs.find((j) => j.jobId === jobId);
    set({
      dialogOpen: true,
      dialogEntityType: found?.entityType || get().dialogEntityType,
      activeJobId: jobId,
    });
  },

  startNewUploadInDialog: () => {
    set({ activeJobId: null });
  },

  closeDialog: () => {
    set({ dialogOpen: false });
  },

  setJobs: (jobs) => {
    set({ jobs });
  },

  upsertJob: (job) => {
    set((state) => {
      const idx = state.jobs.findIndex((j) => j.jobId === job.jobId);
      const next =
        idx >= 0
          ? state.jobs.map((j, i) => (i === idx ? job : j))
          : [job, ...state.jobs].slice(0, 15);
      return {
        jobs: next,
        dismissedWidgetIds: state.dismissedWidgetIds.filter((id) => id !== job.jobId),
      };
    });
  },

  dismissWidget: (jobId) => {
    set((state) => ({
      dismissedWidgetIds: state.dismissedWidgetIds.includes(jobId)
        ? state.dismissedWidgetIds
        : [...state.dismissedWidgetIds, jobId],
    }));
  },

  reset: () => {
    set({
      jobs: [],
      dialogOpen: false,
      activeJobId: null,
      dismissedWidgetIds: [],
    });
  },
}));
