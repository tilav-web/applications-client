import {
  Calendar,
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  Languages,
  Layers,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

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
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { documentsApi, type DocumentTemplateItem } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';

interface BulkTemplateGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  target: 'application' | 'detected_crime';
  selectionMode: 'ids' | 'filter';
  selectedIds: string[];
  filters?: Record<string, unknown>;
  estimatedCount: number;
  onSuccess?: () => void;
}

export function BulkTemplateGeneratorModal({
  isOpen,
  onClose,
  target,
  selectionMode,
  selectedIds,
  filters,
  estimatedCount,
  onSuccess,
}: BulkTemplateGeneratorModalProps) {
  const [script, setScript] = useState<'lotin' | 'krill'>('krill');
  const [templates, setTemplates] = useState<DocumentTemplateItem[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reportTitle, setReportTitle] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsLoadingTemplates(true);
    documentsApi
      .getTemplates({ script, target, mode: 'bulk' })
      .then((list) => {
        if (cancelled) return;
        setTemplates(list);
        setSelectedTemplateId((prev) => {
          if (list.length > 0 && !list.some((t) => t.id === prev)) {
            return list[0].id;
          }
          return prev;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(`Yig‘ma shablonlarni yuklashda xatolik: ${getErrorMessage(err)}`);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTemplates(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, script, target]);

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId);
  const targetLabel = target === 'detected_crime' ? 'aniqlangan jinoyat' : 'murojaat';

  const handleGenerate = async () => {
    if (!selectedTemplateId) {
      toast.error('Avval yig‘ma shablonni tanlang');
      return;
    }
    if (selectionMode === 'ids' && selectedIds.length === 0) {
      toast.error(`Kamida bitta ${targetLabel} tanlanishi shart`);
      return;
    }

    setIsGenerating(true);
    try {
      const payload = {
        templateId: selectedTemplateId,
        script,
        selectionMode,
        ids: selectionMode === 'ids' ? selectedIds : undefined,
        filters: selectionMode === 'filter' ? filters : undefined,
        reportDate: reportDate || undefined,
        reportTitle: reportTitle.trim() || undefined,
      };

      const res =
        target === 'detected_crime'
          ? await documentsApi.bulkGenerateDetectedCrimes(payload)
          : await documentsApi.bulkGenerateApplications(payload);

      const url = window.URL.createObjectURL(res.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      toast.success(`Yig‘ma Word (.docx) hisobot yuklab olindi!`);
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(`Word hisobot yaratishda xatolik: ${getErrorMessage(err)}`);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isGenerating && onClose()}>
      <DialogContent className="w-[96vw] max-w-5xl xl:max-w-6xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden rounded-2xl border-border/80 shadow-2xl">
        <DialogHeader className="p-5 sm:p-6 pb-4 pr-12 border-b border-border bg-muted/20 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-500/20">
                <Layers className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-base sm:text-xl font-bold flex flex-wrap items-center gap-2.5">
                  <span>Yig‘ma Word (.docx) Hisobot Yuklash</span>
                  <Badge
                    variant="outline"
                    className="text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-semibold px-2.5 py-0.5"
                  >
                    {selectionMode === 'ids'
                      ? `${selectedIds.length} ta belgilangan`
                      : `Filtr: ${estimatedCount} ta`}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs sm:text-sm text-muted-foreground mt-1">
                  Tanlangan {estimatedCount} ta {targetLabel} asosida yagona umumlashtirilgan Word
                  tahliliy ma’lumotnomasi shakllantiriladi.
                </DialogDescription>
              </div>
            </div>

            {/* Script Switcher */}
            <div className="flex items-center gap-1 p-1 bg-muted/80 rounded-xl border border-border self-start sm:self-auto shrink-0">
              <Languages className="h-3.5 w-3.5 text-muted-foreground ml-2 mr-0.5" />
              <button
                type="button"
                onClick={() => setScript('lotin')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  script === 'lotin'
                    ? 'bg-background text-foreground shadow-xs ring-1 ring-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Lotin
              </button>
              <button
                type="button"
                onClick={() => setScript('krill')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  script === 'krill'
                    ? 'bg-background text-foreground shadow-xs ring-1 ring-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Кирилл
              </button>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 sm:p-6 space-y-5 flex-1 min-h-0 overflow-y-auto">
          {/* Report Meta Options */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 bg-muted/20 p-4 rounded-xl border border-border/70">
            <div className="sm:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                Hisobot sanasi
              </label>
              <Input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="h-10 text-xs sm:text-sm bg-background"
              />
            </div>
            <div className="sm:col-span-9 space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                Maxsus sarlavha (ixtiyoriy — bo‘sh qolsa shablon sarlavhasi)
              </label>
              <Input
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                placeholder={
                  target === 'detected_crime'
                    ? 'Masalan: AXBOROT TEXNOLOGIYALARI ORQALI SODIR ETILGAN JINOYATLAR'
                    : 'Masalan: AXBOROT TEXNOLOGIYALARI BO‘YICHA KUNLIK MUROJAATLAR TAHLILI'
                }
                className="h-10 text-xs sm:text-sm bg-background"
              />
            </div>
          </div>

          {/* Bulk Templates List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground uppercase tracking-wide">
                Yig‘ma Shablonni Tanlang ({templates.length})
              </span>
              <Link
                to="/templates"
                onClick={onClose}
                className="text-xs text-primary hover:underline flex items-center gap-1 font-medium"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                Yangi shablon yaratish / tahrirlash
              </Link>
            </div>

            {isLoadingTemplates ? (
              <div className="py-10 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <span className="text-xs">Shablonlar yuklanmoqda...</span>
              </div>
            ) : templates.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-border text-center space-y-2">
                <FileText className="w-8 h-8 mx-auto text-muted-foreground/50" />
                <p className="text-xs font-medium text-foreground">
                  Hozircha yig‘ma shablon topilmadi
                </p>
                <p className="text-[11px] text-muted-foreground">
                  “Hujjat Shablonlari” bo‘limidan yangi yig‘ma shablon qo‘shishingiz mumkin.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {templates.map((tmpl) => {
                  const isSelected = tmpl.id === selectedTemplateId;
                  return (
                    <div
                      key={tmpl.id}
                      onClick={() => setSelectedTemplateId(tmpl.id)}
                      className={`p-4 rounded-xl border cursor-pointer transition-all ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-500/8 ring-1 ring-emerald-500/30 shadow-xs'
                          : 'border-border/80 bg-card hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <CheckCircle2
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              isSelected ? 'text-emerald-600' : 'text-muted-foreground/40'
                            }`}
                          />
                          <div>
                            <div className="text-sm font-bold text-foreground">{tmpl.title}</div>
                            {tmpl.description && (
                              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                {tmpl.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <Badge variant="secondary" className="text-[11px] font-mono shrink-0">
                          {tmpl.availableTags?.length || 0} teg
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {selectedTemplate?.availableTags && selectedTemplate.availableTags.length > 0 && (
            <div className="p-4 rounded-xl bg-muted/30 border border-border/60">
              <span className="text-xs font-medium text-muted-foreground block mb-2">
                Shablonda ishlatiladigan dinamik teglar ({selectedTemplate.availableTags.length}{' '}
                ta):
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                {selectedTemplate.availableTags.map((tag) => (
                  <code
                    key={tag}
                    className="text-xs bg-background border border-border/60 px-2 py-0.5 rounded-md text-primary font-mono"
                  >
                    {`{{${tag}}}`}
                  </code>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="p-4 sm:px-6 sm:py-4 border-t border-border bg-muted/20 flex items-center justify-between shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isGenerating}
            className="text-xs h-9 px-4 cursor-pointer"
          >
            Bekor qilish
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleGenerate()}
            disabled={
              isGenerating || isLoadingTemplates || !selectedTemplateId || estimatedCount === 0
            }
            className="text-xs h-9 px-5 font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 gap-2 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Tayyorlanmoqda...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Word (.docx) Yuklab olish ({estimatedCount} ta)</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
