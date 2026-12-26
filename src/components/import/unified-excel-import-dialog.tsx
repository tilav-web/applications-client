import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  Minimize2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useShallow } from 'zustand/react/shallow';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { applicationsApi, criminalCasesApi, detectedCrimesApi, importJobsApi } from '@/lib/api';
import type { ImportJobEntityType } from '@/lib/api/import-jobs';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store';
import { isJobActive, useImportJobsStore } from '@/store/use-import-jobs-store';

import { ArticleRoutingPicker } from './article-routing-picker';

const ENTITY_CONFIG: Record<
  ImportJobEntityType,
  {
    title: string;
    description: string;
    hasTemplate: boolean;
    updatedLabel: string;
    thirdLabel: string;
  }
> = {
  CRIMINAL_CASES: {
    title: 'Qo‘zg‘atilgan Jinoyatlar — Excel Import',
    description:
      'Tashqi tizimdan olingan tahliliy_hisobot.xlsx faylini yuklang. Tizim id ustuni bo‘yicha dublikatlarni birlashtiradi, ЖИ рақами o‘zgarsa tarixni saqlaydi va navbatda fonda yozadi.',
    hasTemplate: false,
    updatedLabel: 'Yangilandi',
    thirdLabel: 'ЖИ o‘zgardi',
  },
  APPLICATIONS: {
    title: 'Arizalar & Murojaatlar — Excel Import',
    description:
      'To‘ldirilgan arizalar Excel (.xlsx) faylini yuklang. Import BullMQ navbatida bajariladi — oynani yopsangiz ham fonda davom etadi va tugagach bildirishnoma keladi.',
    hasTemplate: true,
    updatedLabel: 'Dublikat',
    thirdLabel: 'O‘tkazildi',
  },
  DETECTED_CRIMES: {
    title: 'Aniqlangan Jinoyatlar — Excel Import',
    description:
      'Aniqlangan jinoyatlar Excel (.xlsx) faylini yuklang. Mavjud yozuvlar yangilanadi, yangilari qo‘shiladi va natija bildirishnoma orqali yetkaziladi.',
    hasTemplate: true,
    updatedLabel: 'Yangilandi',
    thirdLabel: 'ЖИ o‘zgardi',
  },
};

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  if (sec < 60) return `${sec} soniya`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m} daq ${s} son`;
}

function downloadBase64Xlsx(base64: string, fileName: string) {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const url = window.URL.createObjectURL(
    new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export function UnifiedExcelImportDialog() {
  const user = useAuthStore((s) => s.user);
  const isDistrictScoped = user?.role === 'DISTRICT_OFFICER' || user?.role === 'OPERATOR';

  const {
    dialogOpen,
    dialogEntityType,
    closeDialog,
    upsertJob,
    openJobDialog,
    startNewUploadInDialog,
  } = useImportJobsStore(
    useShallow((s) => ({
      dialogOpen: s.dialogOpen,
      dialogEntityType: s.dialogEntityType,
      closeDialog: s.closeDialog,
      upsertJob: s.upsertJob,
      openJobDialog: s.openJobDialog,
      startNewUploadInDialog: s.startNewUploadInDialog,
    })),
  );
  const activeJob = useImportJobsStore((s) =>
    s.dialogOpen && s.activeJobId ? (s.jobs.find((j) => j.jobId === s.activeJobId) ?? null) : null,
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [detectedArticles, setDetectedArticles] = useState<ReadonlySet<string>>(() => new Set());
  const preview = useMutation({ mutationFn: criminalCasesApi.previewImportExcel });
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);

  const effectiveType: ImportJobEntityType = activeJob?.entityType || dialogEntityType;
  const config = ENTITY_CONFIG[effectiveType];
  // Moddalar aniqlanmaguncha yuklanmaydi: aks holda hammasi jimgina bitta bo'limga tushadi
  const picksArticles = effectiveType === 'CRIMINAL_CASES';

  const resetFile = () => {
    setSelectedFile(null);
    setDetectedArticles(new Set());
    preview.reset();
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      if (!isUploading) resetFile();
      closeDialog();
    }
  };

  const handleFilePick = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      toast.error('Faqat .xlsx (Excel) formatidagi faylni yuklash mumkin');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error('Fayl hajmi 25 MB dan oshmasligi kerak');
      return;
    }
    resetFile();
    setSelectedFile(file);
    if (picksArticles) preview.mutate(file);
  };

  const handleDownloadTemplate = async () => {
    try {
      setIsDownloadingTemplate(true);
      const blob =
        effectiveType === 'APPLICATIONS'
          ? await applicationsApi.downloadImportTemplate()
          : await detectedCrimesApi.downloadImportTemplate();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        effectiveType === 'APPLICATIONS'
          ? 'Arizalar_Import_Shablon.xlsx'
          : 'Aniqlangan_Jinoyatlar_Shablon.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Shablonni yuklab olishda xatolik yuz berdi');
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleStartUpload = async () => {
    if (!selectedFile) return;
    try {
      setIsUploading(true);
      setUploadPercent(0);
      const job = await importJobsApi.uploadAndEnqueue(selectedFile, effectiveType, {
        skipErrors: true,
        ...(picksArticles ? { detectedArticles: [...detectedArticles] } : {}),
        onUploadProgress: (pct) => setUploadPercent(pct),
      });
      upsertJob(job);
      openJobDialog(job.jobId);
      resetFile();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Faylni navbatga qo‘yishda xatolik yuz berdi';
      toast.error(msg);
    } finally {
      setIsUploading(false);
      setUploadPercent(0);
    }
  };

  const activeRunning = activeJob && isJobActive(activeJob.status);
  const isCompleted = activeJob?.status === 'COMPLETED';
  const isFailed = activeJob?.status === 'FAILED';
  const routed = activeJob?.details?.detectedCrimes;

  const currentStepIndex = (() => {
    if (isUploading) return 0;
    if (!activeJob) return -1;
    if (activeJob.status === 'QUEUED') return 1;
    if (activeJob.status === 'PARSING' || activeJob.status === 'PROCESSING') return 2;
    return 3;
  })();

  const steps = ['Yuklanmoqda', 'Navbatda', 'Bazaga yozilmoqda', 'Yakunlandi'];

  return (
    <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileSpreadsheet className="h-5 w-5 text-success shrink-0" />
            <span>{config.title}</span>
          </DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>

        {/* STEPPER (Yuklash yoki jarayon ketayotganda) */}
        {(isUploading || activeJob) && (
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            {steps.map((label, idx) => {
              const done = idx < currentStepIndex || (idx === 3 && isCompleted);
              const active = idx === currentStepIndex && !isCompleted && !isFailed;
              const failedStep = idx === 3 && isFailed;
              return (
                <div
                  key={label}
                  className={cn(
                    'rounded-lg border px-2 py-1.5 text-center text-[11px] font-semibold transition-all',
                    failedStep
                      ? 'border-danger/40 bg-danger/10 text-danger'
                      : done
                        ? 'border-success/40 bg-success/10 text-success'
                        : active
                          ? 'border-primary/50 bg-primary/10 text-primary animate-pulse'
                          : 'border-border/60 bg-muted/30 text-muted-foreground',
                  )}
                >
                  {idx + 1}. {label}
                </div>
              );
            })}
          </div>
        )}

        {/* 1. FAYL TANLASH KO'RINISHI */}
        {!activeJob && !isUploading && (
          <div className="space-y-3">
            {isDistrictScoped && effectiveType === 'CRIMINAL_CASES' && (
              <div className="flex items-start gap-2.5 rounded-xl border border-info/30 bg-info/5 p-3 text-xs text-info">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Fayldagi barcha tumanlar ma’lumotlari mualliflik izi bilan bazaga saqlanadi,
                  ro‘yxatda esa sizga biriktirilgan tuman jinoyatlari ko‘rsatiladi.
                </span>
              </div>
            )}

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFilePick(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-xl border-2 border-dashed border-border hover:border-primary/60 bg-muted/30 hover:bg-muted/50 transition-all p-6 text-center"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  handleFilePick(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-success/10 text-success">
                <Upload className="h-6 w-6" />
              </div>
              {selectedFile ? (
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">{selectedFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(selectedFile.size / 1024).toFixed(1)} KB &bull; Boshqa fayl tanlash uchun
                    bosing
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    Excel (.xlsx) faylni shu yerga tashlang yoki kompyuterdan tanlang
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Maksimal hajm: 25 MB &bull; BullMQ navbatida xavfsiz yuklanadi
                  </p>
                </div>
              )}
            </div>

            {picksArticles && preview.isPending && (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" /> Fayldagi moddalar
                aniqlanmoqda...
              </p>
            )}
            {picksArticles && preview.isError && (
              <p className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
                Faylni o‘qib bo‘lmadi: {getErrorMessage(preview.error)}
              </p>
            )}
            {picksArticles && preview.data && (
              <ArticleRoutingPicker
                preview={preview.data}
                selected={detectedArticles}
                onChange={setDetectedArticles}
              />
            )}

            {config.hasTemplate && (
              <div className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs">
                <span className="text-muted-foreground">Namuna Excel shabloni kerakmi?</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isDownloadingTemplate}
                  onClick={handleDownloadTemplate}
                  className="h-7 gap-1.5 text-xs"
                >
                  {isDownloadingTemplate ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>Shablonni yuklab olish</span>
                </Button>
              </div>
            )}
          </div>
        )}

        {/* 2. FAYL SERVERGA YUBORILMOQDA */}
        {isUploading && (
          <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/[0.03] p-5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-2 text-primary">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Fayl serverga yuborilmoqda: {selectedFile?.name}</span>
              </span>
              <span className="font-mono text-primary">{uploadPercent}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-200"
                style={{ width: `${Math.max(4, uploadPercent)}%` }}
              />
            </div>
          </div>
        )}

        {/* 3. JONLI PROGRESS (QUEUED / PARSING / PROCESSING) */}
        {activeJob && activeRunning && (
          <div className="space-y-4 rounded-xl border border-primary/30 bg-card p-5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground truncate">{activeJob.fileName}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
                  <span>{activeJob.phaseLabel}</span>
                </p>
              </div>
              <Badge className="bg-primary/15 text-primary border-primary/30 font-mono text-sm font-extrabold px-2.5 py-1">
                {activeJob.percent}%
              </Badge>
            </div>

            {/* Smooth Progress Bar */}
            <div className="space-y-1.5">
              <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-primary via-info to-success transition-all duration-500"
                  style={{ width: `${Math.max(3, activeJob.percent)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between text-[11px] text-muted-foreground font-mono">
                <span>
                  {activeJob.totalRows > 0
                    ? `${activeJob.processedRows.toLocaleString('uz-UZ')} / ${activeJob.totalRows.toLocaleString('uz-UZ')} qator`
                    : 'Qatorlar hisoblanmoqda...'}
                </span>
                <span className="inline-flex items-center gap-2">
                  <Clock className="h-3 w-3" />
                  <span>O‘tdi: {formatDuration(activeJob.elapsedMs)}</span>
                  {activeJob.estimatedRemainingSec !== null &&
                    activeJob.estimatedRemainingSec > 0 && (
                      <span className="text-primary font-semibold">
                        · ~{formatDuration(activeJob.estimatedRemainingSec * 1000)} qoldi
                      </span>
                    )}
                </span>
              </div>
            </div>

            {/* Jonli hisoblagichlar */}
            <div
              className={
                effectiveType === 'APPLICATIONS'
                  ? 'grid grid-cols-3 gap-2.5'
                  : 'grid grid-cols-2 sm:grid-cols-4 gap-2.5'
              }
            >
              <div className="rounded-lg border border-success/25 bg-success/5 p-2.5 text-center">
                <div className="text-lg font-extrabold font-mono text-success">
                  {activeJob.createdCount}
                </div>
                <div className="text-[11px] text-muted-foreground">Yangi qo‘shildi</div>
              </div>
              <div className="rounded-lg border border-info/25 bg-info/5 p-2.5 text-center">
                <div className="text-lg font-extrabold font-mono text-info">
                  {effectiveType === 'APPLICATIONS'
                    ? activeJob.skippedCount
                    : activeJob.updatedCount}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {effectiveType === 'APPLICATIONS' ? 'Dublikat / O‘tkazildi' : config.updatedLabel}
                </div>
              </div>
              {effectiveType !== 'APPLICATIONS' && (
                <div className="rounded-lg border border-warning/25 bg-warning/5 p-2.5 text-center">
                  <div className="text-lg font-extrabold font-mono text-warning">
                    {activeJob.caseNumberChangedCount}
                  </div>
                  <div className="text-[11px] text-muted-foreground">{config.thirdLabel}</div>
                </div>
              )}
              <div className="rounded-lg border border-danger/25 bg-danger/5 p-2.5 text-center">
                <div className="text-lg font-extrabold font-mono text-danger">
                  {activeJob.errorCount}
                </div>
                <div className="text-[11px] text-muted-foreground">Xatoliklar</div>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-border/70 bg-muted/35 p-2.5 text-xs text-muted-foreground">
              <Bell className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>
                Oynani yopsangiz ham import <strong>navbatda fonda davom etadi</strong>, boshqa
                sahifalarda bemalol ishlashingiz mumkin — tugashi bilan{' '}
                <strong>bildirishnoma (Notification)</strong> keladi.
              </span>
            </div>
          </div>
        )}

        {/* 4. YAKUNLANGAN NATIJA (COMPLETED / FAILED) */}
        {activeJob && (isCompleted || isFailed) && (
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                {isCompleted ? (
                  <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
                ) : (
                  <XCircle className="h-5 w-5 text-danger shrink-0" />
                )}
                <span>
                  {isCompleted
                    ? 'Import muvaffaqiyatli yakunlandi'
                    : 'Import xatolik bilan to‘xtadi'}
                </span>
              </span>
              <Badge variant="outline" className="font-mono text-xs">
                {activeJob.fileName} · {formatDuration(activeJob.elapsedMs)}
              </Badge>
            </div>

            {isFailed && activeJob.errorMessage && (
              <div className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
                {activeJob.errorMessage}
              </div>
            )}

            {isCompleted && (
              <>
                <div
                  className={
                    effectiveType === 'APPLICATIONS'
                      ? 'grid grid-cols-3 gap-2.5'
                      : 'grid grid-cols-2 sm:grid-cols-4 gap-2.5'
                  }
                >
                  <div className="rounded-lg border border-success/25 bg-success/5 p-2.5 text-center">
                    <div className="text-lg font-extrabold font-mono text-success">
                      {activeJob.createdCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground">Yangi qo‘shildi</div>
                  </div>
                  <div className="rounded-lg border border-info/25 bg-info/5 p-2.5 text-center">
                    <div className="text-lg font-extrabold font-mono text-info">
                      {effectiveType === 'APPLICATIONS'
                        ? activeJob.skippedCount
                        : activeJob.updatedCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {effectiveType === 'APPLICATIONS'
                        ? 'Dublikat / O‘tkazildi'
                        : config.updatedLabel}
                    </div>
                  </div>
                  {effectiveType !== 'APPLICATIONS' && (
                    <div className="rounded-lg border border-warning/25 bg-warning/5 p-2.5 text-center">
                      <div className="text-lg font-extrabold font-mono text-warning">
                        {activeJob.caseNumberChangedCount}
                      </div>
                      <div className="text-[11px] text-muted-foreground">{config.thirdLabel}</div>
                    </div>
                  )}
                  <div className="rounded-lg border border-danger/25 bg-danger/5 p-2.5 text-center">
                    <div className="text-lg font-extrabold font-mono text-danger">
                      {activeJob.errorCount}
                    </div>
                    <div className="text-[11px] text-muted-foreground">Xatoliklar</div>
                  </div>
                </div>

                {routed && routed.created + routed.updated > 0 && (
                  <p className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-success/35 bg-success/10 px-3 py-2.5 text-xs text-success">
                    <span>
                      Aniqlangan jinoyatlarga: <strong>{routed.created} ta yangi</strong>,{' '}
                      {routed.updated} ta yangilandi
                    </span>
                    <Link
                      to="/detected-crimes"
                      onClick={closeDialog}
                      className="font-semibold underline underline-offset-2"
                    >
                      Ko‘rish
                    </Link>
                  </p>
                )}
                {(activeJob.details?.crossTableConflicts ?? 0) > 0 && (
                  <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs text-warning">
                    {activeJob.details!.crossTableConflicts} ta qator boshqa bo‘limda (Qo‘zg‘atilgan
                    yoki Aniqlangan) avvaldan bor, takrorlanmasligi uchun o‘tkazib yuborildi.
                  </p>
                )}

                {activeJob.details?.errorReportBase64 && activeJob.details?.errorReportFileName && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-warning/35 bg-warning/10 px-3 py-2.5 text-xs">
                    <span className="text-warning">
                      Xatoli qatorlar qizil fon bilan belgilangan Excel faylida tayyorlandi.
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1.5 text-xs shrink-0"
                      onClick={() =>
                        downloadBase64Xlsx(
                          activeJob.details!.errorReportBase64!,
                          activeJob.details!.errorReportFileName!,
                        )
                      }
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Xatoli faylni yuklash</span>
                    </Button>
                  </div>
                )}

                {activeJob.details?.changedCases && activeJob.details.changedCases.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-xs font-semibold text-warning">
                      Rasmiy ЖИ рақамига o‘tgan jinoyatlar ({activeJob.details.changedCases.length}{' '}
                      ta):
                    </p>
                    <div className="max-h-36 overflow-y-auto space-y-1 rounded-lg border border-border/70 bg-muted/30 p-2 text-xs">
                      {activeJob.details.changedCases.map((item) => (
                        <div
                          key={`${item.id}-${item.new_case_number}`}
                          className="flex flex-wrap items-center justify-between gap-2 py-0.5"
                        >
                          <div className="flex items-center gap-1.5 font-mono">
                            <span className="text-muted-foreground line-through">
                              {item.old_case_number || '—'}
                            </span>
                            <ArrowRight className="h-3 w-3 text-warning" />
                            <span className="font-bold text-foreground">
                              {item.new_case_number}
                            </span>
                          </div>
                          {item.synced_applications_count ? (
                            <Badge variant="secondary" className="text-[10px]">
                              {item.synced_applications_count} ta ariza sinxronlandi
                            </Badge>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeJob.details?.errors && activeJob.details.errors.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-danger">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Xatolik chiqqan qatorlar ({activeJob.details.errors.length} ta):
                    </p>
                    <div className="max-h-32 overflow-y-auto space-y-1 rounded-lg border border-danger/30 bg-danger/5 p-2 text-xs text-danger">
                      {activeJob.details.errors.map((e, idx) => (
                        <div key={`${e.rowNumber}-${idx}`}>
                          <span className="font-mono font-semibold">{e.rowNumber}-qator</span>
                          {e.ref ? ` (${e.ref})` : ''}: {e.message}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          {activeRunning ? (
            <Button type="button" variant="outline" onClick={closeDialog} className="gap-1.5">
              <Minimize2 className="h-4 w-4" />
              <span>Fonda davom ettirish</span>
            </Button>
          ) : activeJob ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  resetFile();
                  startNewUploadInDialog();
                }}
              >
                Yangi fayl yuklash
              </Button>
              <Button type="button" onClick={closeDialog}>
                Yopish
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={isUploading}
                onClick={() => handleOpenChange(false)}
              >
                Bekor qilish
              </Button>
              <Button
                type="button"
                disabled={!selectedFile || isUploading || (picksArticles && !preview.data)}
                onClick={() => void handleStartUpload()}
                className="gap-2"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Yuborilmoqda...</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    <span>Navbatga qo‘yish va yuklash</span>
                  </>
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
