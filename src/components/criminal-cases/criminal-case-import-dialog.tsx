import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Info,
  Loader2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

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
import { criminalCasesApi } from '@/lib/api';
import { useAuthStore } from '@/store';
import type { CriminalCaseImportResult } from '@/types/models';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}

export function CriminalCaseImportDialog({ open, onOpenChange, onImported }: Props) {
  const user = useAuthStore((s) => s.user);
  const isDistrictScoped = user?.role === 'DISTRICT_OFFICER' || user?.role === 'OPERATOR';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [result, setResult] = useState<CriminalCaseImportResult | null>(null);

  const importMutation = useMutation({
    mutationFn: (file: File) => criminalCasesApi.importExcel(file),
    onSuccess: (data) => {
      setResult(data);
      toast.success(
        `Import yakunlandi: ${data.createdCount} ta yangi, ${data.updatedCount} ta yangilandi`,
      );
      onImported();
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Excel faylini import qilishda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSelectedFile(null);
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
    setResult(null);
  };

  const handleStartImport = () => {
    if (!selectedFile) return;
    importMutation.mutate(selectedFile);
  };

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
            disabled={!selectedFile || importMutation.isPending}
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
    </Dialog>
  );
}
