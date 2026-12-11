import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { criminalCasesApi, detectedCrimesApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store';
import type { CriminalCaseImportPreviewResult, CriminalCaseImportResult } from '@/types/models';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}

export function CriminalCaseImportDialog({ open, onOpenChange, onImported }: Props) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isDistrictScoped = user?.role === 'DISTRICT_OFFICER' || user?.role === 'OPERATOR';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CriminalCaseImportPreviewResult | null>(null);
  const [selectedDetectedKeys, setSelectedDetectedKeys] = useState<Set<string>>(() => new Set());
  const [result, setResult] = useState<CriminalCaseImportResult | null>(null);
  const [undoConfirmOpen, setUndoConfirmOpen] = useState(false);

  const previewMutation = useMutation({
    mutationFn: (file: File) => criminalCasesApi.previewImportExcel(file),
    onSuccess: (data) => {
      setPreview(data);
      setSelectedDetectedKeys(new Set());
    },
    onError: (err: unknown) => {
      setPreview(null);
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Excel faylidagi moddalarni aniqlab bo‘lmadi';
      toast.error(msg);
    },
  });

  const importMutation = useMutation({
    mutationFn: ({ file, detectedArticles }: { file: File; detectedArticles: string[] }) =>
      criminalCasesApi.importExcel(file, detectedArticles),
    onSuccess: (data) => {
      setResult(data);
      const detectedTotal = (data.detectedCreatedCount ?? 0) + (data.detectedUpdatedCount ?? 0);
      toast.success(
        detectedTotal > 0
          ? `Import yakunlandi: Qo‘zg‘atilgan (${data.createdCount} yangi, ${data.updatedCount} yangilandi) • Aniqlangan (${data.detectedCreatedCount ?? 0} yangi, ${data.detectedUpdatedCount ?? 0} yangilandi)`
          : `Import yakunlandi: ${data.createdCount} ta yangi, ${data.updatedCount} ta yangilandi`,
      );
      if (detectedTotal > 0) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.detectedCrimes.all });
      }
      onImported();
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Excel faylini import qilishda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  const detectedRowCount = useMemo(() => {
    if (!preview) return 0;
    return preview.articles.reduce(
      (sum, a) => (selectedDetectedKeys.has(a.key) ? sum + a.count : sum),
      0,
    );
  }, [preview, selectedDetectedKeys]);

  const criminalRowCount = Math.max(0, (preview?.totalRows ?? 0) - detectedRowCount);

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSelectedFile(null);
      setPreview(null);
      setSelectedDetectedKeys(new Set());
      setResult(null);
    }
    onOpenChange(nextOpen);
  };

  const handleFilePick = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      toast.error('Faqat .xlsx (Excel) formatidagi faylni yuklash mumkin');
      return;
    }
    setSelectedFile(file);
    setPreview(null);
    setSelectedDetectedKeys(new Set());
    setResult(null);
    previewMutation.mutate(file);
  };

  const toggleDetectedArticle = (key: string) => {
    setSelectedDetectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleStartImport = () => {
    if (!selectedFile) return;
    importMutation.mutate({
      file: selectedFile,
      detectedArticles: Array.from(selectedDetectedKeys),
    });
  };

  const undoDetectedMutation = useMutation({
    mutationFn: (ids: string[]) => detectedCrimesApi.bulkDelete(ids),
    onSuccess: (res) => {
      toast.success(
        `Import paytida yangi yaratilgan ${res.affected} ta aniqlangan jinoyat o‘chirildi. Endi moddalarni qayta belgilab import qilishingiz mumkin.`,
      );
      setUndoConfirmOpen(false);
      setResult(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.detectedCrimes.all });
    },
    onError: () => {
      toast.error('Orqaga qaytarishda xatolik yuz berdi');
    },
  });

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <FileSpreadsheet className="h-5 w-5 text-emerald-500" />
            <span>Excel (tahliliy_hisobot.xlsx) Import</span>
          </DialogTitle>
          <DialogDescription>
            Tashqi tizimdan olingan Excel faylini to‘g‘ridan-to‘g‘ri yuklang. Tizim{' '}
            <span className="font-mono font-semibold text-foreground">id</span> ustuni bo‘yicha
            dublikatlarni avtomatik birlashtiradi va{' '}
            <span className="font-semibold text-foreground">ЖИ рақами</span> o‘zgargan bo‘lsa eski
            raqam tarixini saqlab qoladi.
          </DialogDescription>
        </DialogHeader>

        {isDistrictScoped && (
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-500/30 bg-blue-500/5 p-3 text-xs text-blue-700 dark:text-blue-300">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Fayldagi barcha tumanlar ma’lumotlari mualliflik izi bilan bazaga saqlanadi, ammo
              ro‘yxatda sizga faqat o‘zingizga biriktirilgan tuman jinoyatlari ko‘rsatiladi.
            </span>
          </div>
        )}

        {/* Dropzone */}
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
            onChange={(e) => handleFilePick(e.target.files?.[0])}
          />
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Upload className="h-6 w-6" />
          </div>
          {selectedFile ? (
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">{selectedFile.name}</p>
              <p className="text-xs text-muted-foreground">
                {(selectedFile.size / 1024).toFixed(1)} KB &bull; Boshqa fayl tanlash uchun bosing
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                Excel (.xlsx) faylni shu yerga tashlang yoki kompyuterdan tanlang
              </p>
              <p className="text-xs text-muted-foreground">
                Maksimal hajm: 20 MB &bull; 36 ustunli rasmiy Excel hisobot formati avtomatik
                aniqlanadi
              </p>
            </div>
          )}
        </div>

        {/* Detected articles preview & selection for Aniqlangan Jinoyatlar */}
        {previewMutation.isPending && (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Excel ichidagi JK moddalari aniqlanmoqda...</span>
          </div>
        )}

        {preview && !result && (
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                <span className="text-xs font-bold text-foreground">
                  Aniqlangan jinoyatlarga o‘tkaziladigan moddalarni belgilang
                </span>
              </div>
              {preview.articles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (selectedDetectedKeys.size === preview.articles.length) {
                      setSelectedDetectedKeys(new Set());
                    } else {
                      setSelectedDetectedKeys(new Set(preview.articles.map((a) => a.key)));
                    }
                  }}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  {selectedDetectedKeys.size === preview.articles.length
                    ? 'Barchasini tozalash'
                    : 'Barchasini belgilash'}
                </button>
              )}
            </div>

            <p className="text-[11px] text-muted-foreground">
              Belgilangan moddalar <strong>Aniqlangan Jinoyatlar</strong> bo‘limiga, belgilanmagan
              moddalar esa <strong>Qo‘zg‘atilgan Jinoyatlar</strong> bo‘limiga saqlanadi.
            </p>

            {preview.articles.length === 0 ? (
              <div className="text-xs text-muted-foreground py-2">
                Faylda modda ustuni topilmadi.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                {preview.articles.map((art) => {
                  const checked = selectedDetectedKeys.has(art.key);
                  return (
                    <label
                      key={art.key}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-foreground'
                          : 'border-border/70 bg-muted/20 hover:bg-muted/40 text-foreground/90'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDetectedArticle(art.key)}
                          className="h-4 w-4 rounded border-border accent-emerald-600 cursor-pointer shrink-0"
                        />
                        <span className="font-medium truncate" title={art.label}>
                          {art.label}
                        </span>
                      </span>
                      <Badge variant="secondary" className="font-mono text-[10px] shrink-0">
                        {art.count} ta
                      </Badge>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 text-[11px]">
              <span className="text-muted-foreground">
                Qo‘zg‘atilgan jinoyatlarga:{' '}
                <strong className="font-mono text-foreground">{criminalRowCount} ta</strong>
              </span>
              <span className="text-emerald-700 dark:text-emerald-400">
                Aniqlangan jinoyatlarga:{' '}
                <strong className="font-mono">{detectedRowCount} ta</strong>
              </span>
            </div>
          </div>
        )}

        {/* Result summary */}
        {result && (
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Import natijasi (Sarlavha: {result.detectedHeaderRow}-qator)
              </span>
              <Badge variant="outline" className="font-mono text-xs">
                Jami: {result.totalRows} qator
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5 text-center">
                <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                  {result.createdCount}
                </div>
                <div className="text-[11px] text-muted-foreground">Yangi qo‘shildi</div>
              </div>
              <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 p-2.5 text-center">
                <div className="text-lg font-extrabold text-blue-600 dark:text-blue-400">
                  {result.updatedCount}
                </div>
                <div className="text-[11px] text-muted-foreground">Yangilandi</div>
              </div>
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-2.5 text-center">
                <div className="text-lg font-extrabold text-amber-600 dark:text-amber-400">
                  {result.caseNumberChangedCount}
                </div>
                <div className="text-[11px] text-muted-foreground">ЖИ raqami o‘zgardi</div>
              </div>
              <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-2.5 text-center">
                <div className="text-lg font-extrabold text-red-600 dark:text-red-400">
                  {result.errorCount}
                </div>
                <div className="text-[11px] text-muted-foreground">Xatoliklar</div>
              </div>
            </div>

            {((result.detectedCreatedCount ?? 0) > 0 || (result.detectedUpdatedCount ?? 0) > 0) && (
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Aniqlangan jinoyatlarga o‘tkazildi:
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                    {result.detectedCreatedCount ?? 0} ta yangi, {result.detectedUpdatedCount ?? 0}{' '}
                    ta yangilandi
                  </span>
                </div>
                {result.createdDetectedIds && result.createdDetectedIds.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={undoDetectedMutation.isPending}
                    onClick={() => setUndoConfirmOpen(true)}
                    title="Faqat shu importda yangi yaratilgan aniqlangan jinoyatlar o‘chiriladi"
                    className="h-7 text-[11px] font-semibold gap-1 border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                  >
                    {undoDetectedMutation.isPending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3 w-3" />
                    )}
                    {result.createdDetectedIds.length} ta yangisini o‘chirish
                  </Button>
                )}
              </div>
            )}

            {(result.crossTableConflictCount ?? 0) > 0 && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
                <Info className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  <strong className="font-mono">{result.crossTableConflictCount} ta</strong> qator
                  boshqa bo‘limda (Qo‘zg‘atilgan ↔ Aniqlangan) allaqachon mavjud bo‘lgani uchun
                  dublikat yaratmaslik maqsadida o‘tkazib yuborildi. Tafsilotlar quyidagi ro‘yxatda.
                </span>
              </div>
            )}

            {result.changedCases.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  Rasmiy ЖИ рақамига o‘tgan jinoyatlar ({result.changedCases.length} ta):
                </p>
                <div className="max-h-36 overflow-y-auto space-y-1 rounded-lg border border-border/70 bg-muted/30 p-2 text-xs">
                  {result.changedCases.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-0.5"
                    >
                      <div className="flex items-center gap-1.5 font-mono">
                        <span className="text-muted-foreground line-through">
                          {item.old_case_number}
                        </span>
                        <ArrowRight className="h-3 w-3 text-amber-500" />
                        <span className="font-bold text-foreground">{item.new_case_number}</span>
                      </div>
                      {item.synced_applications_count > 0 && (
                        <Badge variant="secondary" className="text-[10px]">
                          {item.synced_applications_count} ta ariza raqami sinxronlandi
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.errors.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Xatolik chiqqan qatorlar:
                </p>
                <div className="max-h-32 overflow-y-auto space-y-1 rounded-lg border border-red-500/30 bg-red-500/5 p-2 text-xs text-red-700 dark:text-red-300">
                  {result.errors.map((e, idx) => (
                    <div key={`${e.rowNumber}-${idx}`}>
                      <span className="font-mono font-semibold">{e.rowNumber}-qator</span>
                      {e.external_stat_id ? ` (ID: ${e.external_stat_id})` : ''}: {e.message}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => handleClose(false)}>
            Yopish
          </Button>
          <Button
            type="button"
            disabled={!selectedFile || previewMutation.isPending || importMutation.isPending}
            onClick={handleStartImport}
            className="gap-2"
          >
            {importMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Yuklanmoqda...</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                <span>Importni boshlash</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>

      <ConfirmDialog
        open={undoConfirmOpen}
        onOpenChange={setUndoConfirmOpen}
        variant="destructive"
        title="Yangi yaratilgan aniqlangan jinoyatlarni o‘chirish"
        description={
          <span className="space-y-2 block">
            <span className="block">
              Shu importda <strong>yangi yaratilgan</strong>{' '}
              {result?.createdDetectedIds?.length ?? 0} ta aniqlangan jinoyat o‘chiriladi.
            </span>
            {(result?.detectedUpdatedCount ?? 0) > 0 && (
              <span className="block text-amber-700 dark:text-amber-400">
                Diqqat: import paytida <strong>yangilangan</strong> {result?.detectedUpdatedCount}{' '}
                ta aniqlangan jinoyat avvalgi holatiga qaytmaydi.
              </span>
            )}
            {((result?.createdCount ?? 0) > 0 || (result?.updatedCount ?? 0) > 0) && (
              <span className="block text-muted-foreground">
                Qo‘zg‘atilgan jinoyatlarga yozilgan qatorlar ({result?.createdCount ?? 0} ta yangi,{' '}
                {result?.updatedCount ?? 0} ta yangilangan) bu amalga kirmaydi.
              </span>
            )}
          </span>
        }
        confirmText="Ha, o‘chirish"
        isLoading={undoDetectedMutation.isPending}
        onConfirm={() => {
          if (result?.createdDetectedIds?.length) {
            undoDetectedMutation.mutate(result.createdDetectedIds);
          }
        }}
      />
    </Dialog>
  );
}
