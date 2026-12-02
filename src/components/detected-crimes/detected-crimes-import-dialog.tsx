import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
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
        queryClient.invalidateQueries({ queryKey: ['detected-crimes'] }),
        queryClient.invalidateQueries({ queryKey: ['detected-crimes-stats'] }),
        queryClient.invalidateQueries({ queryKey: ['investigating-organs-active'] }),
        queryClient.invalidateQueries({ queryKey: ['investigating-organs-all'] }),
        queryClient.invalidateQueries({ queryKey: ['investigators-active'] }),
        queryClient.invalidateQueries({ queryKey: ['investigators-all'] }),
        queryClient.invalidateQueries({ queryKey: ['crimes-for-dc-form'] }),
        queryClient.invalidateQueries({ queryKey: ['neighborhoods'] }),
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

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetState();
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-5xl max-h-[90vh] flex flex-col overflow-hidden p-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-border/70 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base sm:text-lg font-bold">
            <FileSpreadsheet className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>Tahliliy Hisobot (1-Shakl) Excel Yuklash va JI Raqamini Ommaviy Yangilash</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            <strong>tahliliy_hisobot.xlsx</strong> faylini yuklang. Yangi jinoyat ishlari bazaga
            qo‘shiladi; bir necha kundan so‘ng yangi <strong>«ЖИ рақами»</strong> bilan qayta kelgan
            yozuvlar esa <em>Stat ID</em> hamda <em>Sana + Tuman + Fabula</em> orqali avtomatik
            tanib olinib, dublikat yaratmasdan ommaviy yangilanadi.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* FAYL TANLASH PANELI */}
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
                      Excel (.xlsx) hisobot faylini tanlang
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      «Ҳисобга олинган жиноятлар рўйхати» (tahliliy_hisobot.xlsx) formatini to‘liq
                      qo‘llab-quvvatlaydi
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedFile && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={resetState}
                  disabled={isPreviewing || isCommitting}
                  className="h-8 text-xs gap-1 cursor-pointer"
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
                className="h-9 text-xs gap-1.5 font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                {selectedFile ? 'Boshqa fayl tanlash' : 'Faylni tanlash'}
              </Button>
            </div>
          </div>

          {isPreviewing && (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-xs font-medium">
                Excel qatorlari bazadagi jinoyatlar, mahallalar va tergovchilar bilan
                solishtirilmoqda...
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

              <div className="rounded-xl border border-border overflow-hidden">
                <div className="max-h-[360px] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="text-[11px] w-12">Qator</TableHead>
                        <TableHead className="text-[11px]">Amal / Moslik</TableHead>
                        <TableHead className="text-[11px]">Stat ID / JI raqami</TableHead>
                        <TableHead className="text-[11px]">Modda / Malaka</TableHead>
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
                        filteredRows.map((row) => {
                          const meta = ACTION_META[row.action];
                          return (
                            <TableRow key={row.rowNumber}>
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
