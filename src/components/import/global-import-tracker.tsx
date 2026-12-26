import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileSpreadsheet, Loader2, Maximize2, X, XCircle } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import {
  type ImportJobEntityType,
  importJobsApi,
  type ImportJobState,
} from '@/lib/api/import-jobs';
import { invalidateDetectedCrimeQueries } from '@/lib/detected-crime-cache';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store';
import { isJobActive, useImportJobsStore } from '@/store/use-import-jobs-store';

const LazyUnifiedExcelImportDialog = lazy(() =>
  import('./unified-excel-import-dialog').then((m) => ({
    default: m.UnifiedExcelImportDialog,
  })),
);

const ENTITY_SHORT_LABEL: Record<ImportJobEntityType, string> = {
  CRIMINAL_CASES: 'Qo‘zg‘atilgan Jinoyatlar',
  APPLICATIONS: 'Arizalar',
  DETECTED_CRIMES: 'Aniqlangan Jinoyatlar',
};

export function GlobalImportTracker() {
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const jobs = useImportJobsStore((s) => s.jobs);
  const dialogOpen = useImportJobsStore((s) => s.dialogOpen);
  const dismissedWidgetIds = useImportJobsStore((s) => s.dismissedWidgetIds);
  const setJobs = useImportJobsStore((s) => s.setJobs);
  const openJobDialog = useImportJobsStore((s) => s.openJobDialog);
  const dismissWidget = useImportJobsStore((s) => s.dismissWidget);

  const prevStatusMapRef = useRef<Map<string, string>>(new Map());
  const initializedRef = useRef(false);
  const inFlightRef = useRef(false);
  const cleanupTimersRef = useRef<number[]>([]);
  const [recentFinishedIds, setRecentFinishedIds] = useState<string[]>([]);

  useEffect(() => {
    return () => {
      for (const t of cleanupTimersRef.current) {
        window.clearTimeout(t);
      }
      cleanupTimersRef.current = [];
    };
  }, []);

  const invalidateForEntity = useCallback(
    (entityType: ImportJobEntityType) => {
      void queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['my-notifications-infinite'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });

      if (entityType === 'CRIMINAL_CASES') {
        void queryClient.invalidateQueries({ queryKey: ['criminal-cases'] });
        void queryClient.invalidateQueries({ queryKey: ['criminal-cases-side-statistics'] });
        void queryClient.invalidateQueries({ queryKey: [...queryKeys.criminalCases.mapStats] });
        void queryClient.invalidateQueries({
          queryKey: [...queryKeys.applications.dashboardStatistics],
        });
        void queryClient.invalidateQueries({ queryKey: ['criminal-cases-district-report'] });
        void queryClient.invalidateQueries({ queryKey: ['applications-district-report'] });
        // Tanlangan moddalar «Aniqlangan jinoyatlar»ga yozilgan bo'lishi mumkin
        void invalidateDetectedCrimeQueries(queryClient);
      } else if (entityType === 'APPLICATIONS') {
        void queryClient.invalidateQueries({ queryKey: ['applications'] });
        void queryClient.invalidateQueries({
          queryKey: [...queryKeys.applications.dashboardStatistics],
        });
        void queryClient.invalidateQueries({ queryKey: ['applications-side-statistics'] });
        void queryClient.invalidateQueries({ queryKey: ['applications-district-report'] });
        void queryClient.invalidateQueries({ queryKey: ['citizens'] });
        void queryClient.invalidateQueries({ queryKey: ['cards'] });
        void queryClient.invalidateQueries({ queryKey: ['transfers'] });
      } else if (entityType === 'DETECTED_CRIMES') {
        void invalidateDetectedCrimeQueries(queryClient);
      }
    },
    [queryClient],
  );

  // Dastlabki yuklash (F5 qilinganda ham faol importlar qayta tiklanadi)
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    importJobsApi
      .getMyJobs()
      .then((list) => {
        if (cancelled) return;
        for (const j of list) {
          prevStatusMapRef.current.set(j.jobId, j.status);
        }
        initializedRef.current = true;
        setJobs(list);
      })
      .catch(() => {
        initializedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, setJobs]);

  const hasActiveJobs = jobs.some((j) => isJobActive(j.status));

  // Faol import ketayotganda har 1 soniyada jonli holatni yangilab borish (yashirin tabda to'xtatiladi)
  useEffect(() => {
    if (!isAuthenticated || !hasActiveJobs) return;
    let cancelled = false;

    const pollOnce = () => {
      if (cancelled || document.hidden || inFlightRef.current) return;
      inFlightRef.current = true;
      importJobsApi
        .getMyJobs()
        .then((list) => {
          if (cancelled) return;
          const isDialogCurrentlyOpen = useImportJobsStore.getState().dialogOpen;
          const openJobId = useImportJobsStore.getState().activeJobId;

          for (const job of list) {
            const prevStatus = prevStatusMapRef.current.get(job.jobId);
            const wasActive = isJobActive(prevStatus);
            const nowDone = job.status === 'COMPLETED' || job.status === 'FAILED';

            if (wasActive && nowDone) {
              invalidateForEntity(job.entityType);
              setRecentFinishedIds((prev) =>
                prev.includes(job.jobId) ? prev : [...prev, job.jobId],
              );
              const timerId = window.setTimeout(() => {
                setRecentFinishedIds((prev) => prev.filter((id) => id !== job.jobId));
              }, 25_000);
              cleanupTimersRef.current.push(timerId);

              const viewingThisJob = isDialogCurrentlyOpen && openJobId === job.jobId;
              if (!viewingThisJob) {
                const label = ENTITY_SHORT_LABEL[job.entityType];
                if (job.status === 'COMPLETED') {
                  const secondMetric =
                    job.entityType === 'APPLICATIONS'
                      ? `${job.skippedCount} ta dublikat`
                      : `${job.updatedCount} ta yangilandi`;
                  toast.success(`${label}: Excel import yakunlandi`, {
                    description: `${job.fileName} — ${job.createdCount} ta yangi, ${secondMetric}${job.errorCount > 0 ? `, ${job.errorCount} ta xato` : ''}`,
                    action: {
                      label: 'Natijani ko‘rish',
                      onClick: () => openJobDialog(job.jobId),
                    },
                    duration: 9000,
                  });
                } else {
                  toast.error(`${label}: Excel import xatosi`, {
                    description: job.errorMessage || 'Faylni yuklashda xatolik yuz berdi',
                    action: {
                      label: 'Batafsil',
                      onClick: () => openJobDialog(job.jobId),
                    },
                    duration: 9000,
                  });
                }
              }
            }
            prevStatusMapRef.current.set(job.jobId, job.status);
          }
          setJobs(list);
        })
        .catch(() => undefined)
        .finally(() => {
          inFlightRef.current = false;
        });
    };

    const timer = window.setInterval(pollOnce, 1000);
    const onVisibility = () => {
      if (!document.hidden) pollOnce();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAuthenticated, hasActiveJobs, setJobs, openJobDialog, invalidateForEntity]);

  // Dialog yopiq paytda pastki o'ng burchakda ko'rinadigan fon progress paneli
  const floatingJobs: ImportJobState[] = !dialogOpen
    ? jobs.filter((j) => {
        if (isJobActive(j.status)) return true;
        if (dismissedWidgetIds.includes(j.jobId)) return false;
        return recentFinishedIds.includes(j.jobId);
      })
    : [];

  return (
    <>
      {dialogOpen && (
        <Suspense fallback={null}>
          <LazyUnifiedExcelImportDialog />
        </Suspense>
      )}

      {floatingJobs.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[340px] max-w-[92vw]">
          {floatingJobs.slice(0, 3).map((job) => {
            const active = isJobActive(job.status);
            return (
              <div
                key={job.jobId}
                role="button"
                tabIndex={0}
                onClick={() => openJobDialog(job.jobId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openJobDialog(job.jobId);
                  }
                }}
                className="cursor-pointer rounded-xl border border-border/90 bg-card/95 backdrop-blur-md shadow-xl p-3.5 space-y-2 hover:border-primary/50 transition-all animate-in fade-in slide-in-from-bottom-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {active ? (
                      <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />
                    ) : job.status === 'COMPLETED' ? (
                      <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-danger shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <FileSpreadsheet className="h-3 w-3 text-success shrink-0" />
                        <span className="text-xs font-bold text-foreground truncate">
                          {job.fileName}
                        </span>
                      </div>
                      <span className="text-[10px] text-muted-foreground">
                        {ENTITY_SHORT_LABEL[job.entityType]}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">
                      {job.percent}%
                    </Badge>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openJobDialog(job.jobId);
                      }}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Oynani ochish"
                    >
                      <Maximize2 className="h-3 w-3" />
                    </button>
                    {!active && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          dismissWidget(job.jobId);
                        }}
                        className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                        title="Yopish"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div
                    className={
                      job.status === 'FAILED'
                        ? 'h-full bg-danger rounded-full'
                        : job.status === 'COMPLETED'
                          ? 'h-full bg-success rounded-full'
                          : 'h-full bg-primary rounded-full transition-all duration-500'
                    }
                    style={{ width: `${Math.max(4, job.percent)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                  <span className="truncate">{job.phaseLabel}</span>
                  <span className="shrink-0 ml-2">
                    +{job.createdCount} /{' '}
                    {job.entityType === 'APPLICATIONS'
                      ? `⊘${job.skippedCount}`
                      : `↻${job.updatedCount}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
