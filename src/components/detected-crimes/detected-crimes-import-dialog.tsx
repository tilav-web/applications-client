import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Loader2,
  RefreshCw,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';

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
import { toast } from '@/components/ui/sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { detectedCrimesApi } from '@/lib/api';
import { invalidateDetectedCrimeQueries } from '@/lib/detected-crime-cache';
import { getErrorMessage } from '@/lib/error';
import type {
  DetectedCrimeImportAction,
  DetectedCrimeImportCommitResponse,
  DetectedCrimeImportPreviewResponse,
} from '@/types/models';

interface DetectedCrimesImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const ACTION_META: Record<DetectedCrimeImportAction, { label: string; cls: string }> = {
  NEW: {
    label: 'Yangi yozuv',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
  },
  UPDATE_JI: {
    label: 'JI raqami yangilanadi',
    cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30',
  },
  UPDATE_META: {
    label: 'Ma’lumot yangilanadi',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
  },
  UNCHANGED: {
    label: 'O‘zgarishsiz mavjud',
    cls: 'bg-muted text-muted-foreground border-border',
  },
  ERROR: {
    label: 'Xatolik',
    cls: 'bg-rose-500/15 text-rose-600 border-rose-500/30',
  },
};

export function DetectedCrimesImportDialog({
  open,
  onOpenChange,
}: DetectedCrimesImportDialogProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [preview, setPreview] = useState<DetectedCrimeImportPreviewResponse | null>(null);
  const [commitResult, setCommitResult] = useState<DetectedCrimeImportCommitResponse | null>(null);
  const [filterAction, setFilterAction] = useState<DetectedCrimeImportAction | 'ALL'>('ALL');

  const resetState = () => {
    setSelectedFile(null);
    setPreview(null);
    setCommitResult(null);
    setFilterAction('ALL');
    setIsPreviewing(false);
    setIsCommitting(false);
  };

  const handleDownloadTemplate = async () => {
    try {
      setIsDownloadingTemplate(true);
      const blob = await detectedCrimesApi.downloadImportTemplate();
      const url = window.URL.createObjectURL(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = `Aniqlangan_Jinoyatlar_Import_Shabloni_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Excel import shabloni yuklab olindi');
    } catch (err) {
      toast.error('Shablonni yuklab olishda xatolik', {
        description: getErrorMessage(err),
      });
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleFileSelect = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      toast.error('Faqat .xlsx formatidagi Excel faylni tanlang');
      return;
    }
    setSelectedFile(file);
    setCommitResult(null);
    setFilterAction('ALL');
    setIsPreviewing(true);
    try {
      const res = await detectedCrimesApi.previewImport(file);
      setPreview(res);
    } catch (err) {
      setPreview(null);
      toast.error('Excel faylni tahlil qilishda xatolik', {
        description: getErrorMessage(err),
      });
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleCommit = async () => {
    if (!selectedFile) return;
    setIsCommitting(true);
    try {
      const res = await detectedCrimesApi.commitImport(selectedFile);
      setCommitResult(res);
      await Promise.all([
        ...invalidateDetectedCrimeQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: ['investigating-organs-active'] }),
        queryClient.invalidateQueries({ queryKey: ['investigating-organs-all'] }),
        queryClient.invalidateQueries({ queryKey: ['investigators-active'] }),
        queryClient.invalidateQueries({ queryKey: ['investigators-all'] }),
        queryClient.invalidateQueries({ queryKey: ['crimes-for-dc-form'] }),
        queryClient.invalidateQueries({ queryKey: ['neighborhoods'] }),
        queryClient.invalidateQueries({ queryKey: ['citizens'] }),
        queryClient.invalidateQueries({ queryKey: ['cards'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-statistics'] }),
      ]);
      toast.success('Excel ma’lumotlari muvaffaqiyatli bazaga yozildi va yangilandi');
    } catch (err) {
      toast.error('Bazaga saqlashda xatolik', { description: getErrorMessage(err) });
    } finally {
      setIsCommitting(false);
    }
  };

  const actionableCount = preview
    ? preview.newCount + preview.updateJiCount + preview.updateMetaCount
    : 0;

  const filteredRows = (preview?.rows || []).filter((r) =>
    filterAction === 'ALL' ? true : r.action === filterAction,
  );

  const orphanErrors = preview?.orphanErrors || [];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetState();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-5xl max-h-[92vh] flex flex-col overflow-hidden p-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/70 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>Aniqlangan Jinoyatlarni Excel Orqali Yuklash va JI Raqamini Yangilash</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Maxsus <strong>Excel shablonini</strong> (jonli dropdownlar, davomidagi ustunlar va
            qo‘shimcha tablar bilan) yoki rasmiy <strong>tahliliy_hisobot.xlsx</strong> faylini
            yuklang. Yangi <strong>«ЖИ рақами»</strong> bilan qayta kelgan yozuvlar dublikat
            yaratmasdan ommaviy yangilanadi.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* FAYL TANLASH VA SHABLON YUKLAB OLISH PANELI */}
          <div className="rounded-xl border-2 border-dashed border-border hover:border-primary/50 bg-muted/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileSelect(f);
                e.target.value = '';
              }}
            />
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                <Upload className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                {selectedFile ? (
                  <>
                    <p className="text-xs sm:text-sm font-bold text-foreground truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                      {preview ? ` • Sarlavha ${preview.detectedHeaderRow}-qatorda aniqlandi` : ''}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs sm:text-sm font-semibold text-foreground">
                      To‘ldirilgan Shablon (.xlsx) yoki tahliliy hisobot faylini tanlang
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Avval tayyor Excel shablonini yuklab olib ko‘rishingiz mumkin (barcha
                      yo‘riqnomalar ichida mavjud)
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDownloadingTemplate || isCommitting}
                onClick={() => void handleDownloadTemplate()}
                className="h-9 text-xs gap-1.5 border-blue-500/40 text-blue-700 dark:text-blue-300 hover:bg-blue-500/10 font-semibold cursor-pointer"
              >
                {isDownloadingTemplate ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Shablon (.xlsx)
              </Button>

              {selectedFile && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetState}
                  disabled={isPreviewing || isCommitting}
                  className="h-9 text-xs gap-1 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  Tozalash
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isPreviewing || isCommitting}
                className="h-9 text-xs gap-1.5 border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                {selectedFile ? 'Boshqa fayl tanlash' : 'Faylni tanlash'}
              </Button>
            </div>
          </div>

          {/* FAYL TANLANMAGANDA QISQACHA VIZUAL YO'RIQNOMA */}
          {!selectedFile && !isPreviewing && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                  <Table2 className="h-4 w-4 shrink-0" />
                  <span>1. 1:1 Nusxa ko‘chirish + Davomi</span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Shablonning <strong>A–AJ (1..36) ustunlari</strong> rasmiy{' '}
                  <code>tahliliy_hisobot.xlsx</code> bilan 100% bir xil tartibda: qatorlarni{' '}
                  <strong>Ctrl+C → A3 katakka Ctrl+V</strong> qilib, o‘ng tomondagi{' '}
                  <strong>AK ustunidan</strong> davomidan qo‘shimcha ma’lumotlarni yozib keting!
                </p>
              </div>

              <div className="rounded-xl border border-purple-500/25 bg-purple-500/5 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-300">
                  <Layers className="h-4 w-4 shrink-0" />
                  <span>2. Qo‘shimcha tablar (2, 3, 4-sahifa)</span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Arizalardagi kabi <strong>«2. Gumonlanuvchilar»</strong>,{' '}
                  <strong>«3. Raqamli izlar va Kartalar»</strong> hamda{' '}
                  <strong>«4. Choralar va Dalillar»</strong> sahifalarida bir nechta ob’ektlarni{' '}
                  <em>Bog‘lash kodi / JI № / Stat ID</em> orqali bog‘lang.
                </p>
              </div>

              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <RefreshCw className="h-4 w-4 shrink-0" />
                  <span>3. Tahliliy hisobot va Ommaviy JI yangilash</span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Rasmiy <strong>tahliliy_hisobot.xlsx</strong> o‘zgartirishsiz ham qabul qilinadi.
                  Keyinchalik yangi <strong>«ЖИ рақами»</strong> bilan kelganda avvalgi yozuv
                  avtomatik topilib yangilanadi.
                </p>
              </div>
            </div>
          )}

          {isPreviewing && (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-xs font-medium">
                Excel sahifalari, jinoyatlar, gumonlanuvchilar va raqamli izlar tahlil qilinmoqda...
              </p>
            </div>
          )}

          {/* SAQLASH NATIJASI (COMMIT SUMMARY) */}
          {commitResult && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>Amaliyot muvaffaqiyatli yakunlandi!</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <div className="rounded-lg bg-background/80 p-2.5 border border-border/60">
                  <span className="text-muted-foreground block text-[10px]">Yangi qo‘shildi</span>
                  <span className="font-mono font-bold text-base text-emerald-600">
                    +{commitResult.createdCount}
                  </span>
                </div>
                <div className="rounded-lg bg-background/80 p-2.5 border border-border/60">
                  <span className="text-muted-foreground block text-[10px]">
                    JI raqami yangilandi
                  </span>
                  <span className="font-mono font-bold text-base text-blue-600">
                    {commitResult.updatedJiCount}
                  </span>
                </div>
                <div className="rounded-lg bg-background/80 p-2.5 border border-border/60">
                  <span className="text-muted-foreground block text-[10px]">
                    Rekvizit yangilandi
                  </span>
                  <span className="font-mono font-bold text-base text-amber-600">
                    {commitResult.updatedMetaCount}
                  </span>
                </div>
                <div className="rounded-lg bg-background/80 p-2.5 border border-border/60">
                  <span className="text-muted-foreground block text-[10px]">O‘zgarishsiz</span>
                  <span className="font-mono font-bold text-base">
                    {commitResult.unchangedCount}
                  </span>
                </div>
                <div className="rounded-lg bg-background/80 p-2.5 border border-border/60">
                  <span className="text-muted-foreground block text-[10px]">Xatolik</span>
                  <span className="font-mono font-bold text-base text-rose-600">
                    {commitResult.failedCount}
                  </span>
                </div>
              </div>

              {Boolean(
                (commitResult.linkedSuspectsCount || 0) +
                (commitResult.linkedCluesCount || 0) +
                (commitResult.linkedMeasuresCount || 0) +
                (commitResult.linkedEvidencesCount || 0),
              ) && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <span className="font-semibold text-muted-foreground">
                    Qo‘shimcha biriktirildi:
                  </span>
                  {(commitResult.linkedSuspectsCount || 0) > 0 && (
                    <Badge variant="outline" className="border-purple-500/40 text-purple-600">
                      +{commitResult.linkedSuspectsCount} ta gumonlanuvchi
                    </Badge>
                  )}
                  {(commitResult.linkedCluesCount || 0) > 0 && (
                    <Badge variant="outline" className="border-blue-500/40 text-blue-600">
                      +{commitResult.linkedCluesCount} ta raqamli iz / karta
                    </Badge>
                  )}
                  {(commitResult.linkedMeasuresCount || 0) > 0 && (
                    <Badge variant="outline" className="border-emerald-500/40 text-emerald-600">
                      +{commitResult.linkedMeasuresCount} ta chora
                    </Badge>
                  )}
                  {(commitResult.linkedEvidencesCount || 0) > 0 && (
                    <Badge variant="outline" className="border-amber-500/40 text-amber-600">
                      +{commitResult.linkedEvidencesCount} ta ashyoviy dalil
                    </Badge>
                  )}
                </div>
              )}

              {commitResult.jiUpdates.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-bold text-foreground">
                    Ommaviy yangilangan «ЖИ рақами» ro‘yxati:
                  </p>
                  <div className="max-h-36 overflow-y-auto space-y-1 rounded-lg bg-background/90 p-2 border border-border/60">
                    {commitResult.jiUpdates.map((u) => (
                      <div
                        key={u.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono px-2 py-1 rounded bg-blue-500/5"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-primary font-bold">{u.case_number}</span>
                          <span className="line-through text-muted-foreground">
                            {u.old_ji_number || '—'}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-blue-600" />
                          <span className="font-bold text-blue-700 dark:text-blue-400">
                            {u.new_ji_number}
                          </span>
                        </div>
                        {u.match_reason && (
                          <span className="text-[10px] text-muted-foreground">
                            Asos: {u.match_reason}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* OLDINDAN KO'RISH (PREVIEW) JADVALI */}
          {preview && !commitResult && (
            <div className="space-y-3">
              {/* Filtr kartochkalari */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <button
                  type="button"
                  onClick={() => setFilterAction('ALL')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    filterAction === 'ALL'
                      ? 'border-primary bg-primary/10 ring-1 ring-primary'
                      : 'border-border bg-card hover:bg-muted/40'
                  }`}
                >
                  <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                    Jami qator
                  </span>
                  <span className="text-base font-mono font-extrabold">{preview.totalRows}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterAction('NEW')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    filterAction === 'NEW'
                      ? 'border-emerald-500 bg-emerald-500/15 ring-1 ring-emerald-500'
                      : 'border-border bg-card hover:bg-muted/40'
                  }`}
                >
                  <span className="text-[10px] uppercase font-bold text-emerald-600 block">
                    Yangi qo‘shiladi
                  </span>
                  <span className="text-base font-mono font-extrabold text-emerald-600">
                    {preview.newCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterAction('UPDATE_JI')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    filterAction === 'UPDATE_JI'
                      ? 'border-blue-500 bg-blue-500/15 ring-1 ring-blue-500'
                      : 'border-border bg-card hover:bg-muted/40'
                  }`}
                >
                  <span className="text-[10px] uppercase font-bold text-blue-600 block">
                    JI № yangilanadi
                  </span>
                  <span className="text-base font-mono font-extrabold text-blue-600">
                    {preview.updateJiCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterAction('UPDATE_META')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    filterAction === 'UPDATE_META'
                      ? 'border-amber-500 bg-amber-500/15 ring-1 ring-amber-500'
                      : 'border-border bg-card hover:bg-muted/40'
                  }`}
                >
                  <span className="text-[10px] uppercase font-bold text-amber-600 block">
                    Rekvizit yangilanadi
                  </span>
                  <span className="text-base font-mono font-extrabold text-amber-600">
                    {preview.updateMetaCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterAction('UNCHANGED')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    filterAction === 'UNCHANGED'
                      ? 'border-primary bg-muted ring-1 ring-primary'
                      : 'border-border bg-card hover:bg-muted/40'
                  }`}
                >
                  <span className="text-[10px] uppercase font-bold text-muted-foreground block">
                    O‘zgarishsiz
                  </span>
                  <span className="text-base font-mono font-extrabold">
                    {preview.unchangedCount}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFilterAction('ERROR')}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    filterAction === 'ERROR'
                      ? 'border-rose-500 bg-rose-500/15 ring-1 ring-rose-500'
                      : 'border-border bg-card hover:bg-muted/40'
                  }`}
                >
                  <span className="text-[10px] uppercase font-bold text-rose-600 block">
                    Xatoliklar
                  </span>
                  <span className="text-base font-mono font-extrabold text-rose-600">
                    {preview.errorCount}
                  </span>
                </button>
              </div>
              {(preview.warningCount ?? 0) > 0 && (
                <div className="text-[11px] text-amber-600 font-medium">
                  Ogohlantirishlar: {preview.warningCount} ta qatorda ma'lumot o'qilmadi (qator
                  baribir import qilinadi, tegishli maydon bo'sh qoladi).
                </div>
              )}

              {/* Qo'shimcha tab bog'lanish ogohlantirishlari */}
              {orphanErrors.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Qo‘shimcha tablarda {orphanErrors.length} ta bog‘lanmagan qator aniqlandi:
                    </span>
                  </div>
                  <div className="max-h-24 overflow-y-auto space-y-0.5 text-[11px] text-amber-800 dark:text-amber-200">
                    {orphanErrors.map((oe, i) => (
                      <div key={i}>
                        • <strong>{oe.sheet}</strong> (#{oe.rowNumber}
                        {oe.crimeRef ? `, kod: ${oe.crimeRef}` : ''}): {oe.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-border overflow-hidden">
                <div className="max-h-[340px] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="text-[11px] w-12">Qator</TableHead>
                        <TableHead className="text-[11px]">Amal / Moslik</TableHead>
                        <TableHead className="text-[11px]">Stat ID / JI raqami</TableHead>
                        <TableHead className="text-[11px]">Modda / Qo‘shimchalar</TableHead>
                        <TableHead className="text-[11px]">Hudud & Sektor</TableHead>
                        <TableHead className="text-[11px]">Tergovchi / O‘zgarishlar</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredRows.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={6}
                            className="text-center py-8 text-xs text-muted-foreground"
                          >
                            Ushbu filtr bo‘yicha qatorlar yo‘q
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredRows.map((row, rIdx) => {
                          const meta = ACTION_META[row.action];
                          const extraTotal =
                            (row.suspectsCount || 0) +
                            (row.cluesCount || 0) +
                            (row.measuresCount || 0) +
                            (row.evidencesCount || 0);
                          return (
                            <TableRow key={`${row.rowNumber}-${rIdx}`}>
                              <TableCell className="font-mono text-xs text-muted-foreground">
                                #{row.rowNumber}
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col items-start gap-1">
                                  <Badge variant="outline" className={`text-[10px] ${meta.cls}`}>
                                    {meta.label}
                                  </Badge>
                                  {row.matchReason && (
                                    <span className="text-[10px] text-muted-foreground font-mono">
                                      {row.matchedCaseNumber ? `${row.matchedCaseNumber} • ` : ''}
                                      {row.matchReason}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="font-mono text-xs whitespace-nowrap">
                                {row.action === 'UPDATE_JI' ? (
                                  <div className="flex items-center gap-1.5">
                                    <span className="line-through text-muted-foreground">
                                      {row.oldJiNumber || '—'}
                                    </span>
                                    <ArrowRight className="h-3 w-3 text-blue-600" />
                                    <span className="font-bold text-blue-600">{row.jiNumber}</span>
                                  </div>
                                ) : (
                                  <div className="font-bold text-foreground">
                                    {row.jiNumber || '—'}
                                  </div>
                                )}
                                {row.externalStatId && (
                                  <div className="text-[10px] text-muted-foreground">
                                    id: {row.externalStatId}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-xs">
                                <div className="font-semibold text-foreground">
                                  {row.articleLabel || '—'}
                                </div>
                                <div className="text-[10px] text-muted-foreground">
                                  {row.committedAt ? `Sodir: ${row.committedAt}` : ''}
                                  {row.isSolved === true
                                    ? ' • Fosh etilgan'
                                    : row.isSolved === false
                                      ? ' • Fosh etilmagan'
                                      : ''}
                                </div>
                                {extraTotal > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {(row.suspectsCount || 0) > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-600 text-[10px] font-medium">
                                        +{row.suspectsCount} gumonlanuvchi
                                      </span>
                                    )}
                                    {(row.cluesCount || 0) > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 text-[10px] font-medium">
                                        +{row.cluesCount} iz/karta
                                      </span>
                                    )}
                                    {(row.measuresCount || 0) + (row.evidencesCount || 0) > 0 && (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 text-[10px] font-medium">
                                        +{(row.measuresCount || 0) + (row.evidencesCount || 0)}{' '}
                                        chora/dalil
                                      </span>
                                    )}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-xs">
                                <div className="font-medium">{row.districtName || '—'}</div>
                                <div className="text-[10px] text-muted-foreground">
                                  {[
                                    row.neighborhoodName,
                                    row.sector ? `${row.sector}-sektor` : null,
                                  ]
                                    .filter(Boolean)
                                    .join(' • ') || '—'}
                                </div>
                              </TableCell>
                              <TableCell className="text-xs max-w-[280px]">
                                {row.errors.length > 0 ? (
                                  <div className="space-y-0.5 text-rose-600">
                                    {row.errors.map((e, idx) => (
                                      <div key={idx} className="flex items-start gap-1 text-[11px]">
                                        <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                        <span>{e}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (row.warnings?.length ?? 0) > 0 ? (
                                  <div className="space-y-0.5 text-amber-600">
                                    {row.warnings!.map((w, idx) => (
                                      <div key={idx} className="flex items-start gap-1 text-[11px]">
                                        <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                        <span>{w}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : row.changes.length > 0 ? (
                                  <div className="space-y-0.5">
                                    {row.changes.map((ch, idx) => (
                                      <div
                                        key={idx}
                                        className="text-[11px] text-blue-700 dark:text-blue-400 font-medium truncate"
                                        title={ch}
                                      >
                                        • {ch}
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="truncate text-[11px] text-muted-foreground">
                                    {row.investigatorName || row.organName || '—'}
                                  </div>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-border/70 bg-muted/20 shrink-0 flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              resetState();
              onOpenChange(false);
            }}
            disabled={isCommitting}
            className="h-9 text-xs cursor-pointer"
          >
            {commitResult ? 'Yopish' : 'Bekor qilish'}
          </Button>

          {!commitResult && preview && (
            <Button
              type="button"
              size="sm"
              disabled={actionableCount === 0 || isCommitting}
              onClick={() => void handleCommit()}
              className="h-9 text-xs font-bold gap-2 bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              {isCommitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Bazaga yozilmoqda...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4" />
                  <span>Tasdiqlash va Bazani Yangilash ({actionableCount} ta yozuv)</span>
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
