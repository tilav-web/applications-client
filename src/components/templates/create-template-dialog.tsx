import { FileText, Layers, Loader2, Sparkles, Upload } from 'lucide-react';
import * as React from 'react';
import { useEffect, useState } from 'react';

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
import {
  type DocumentTemplateRecord,
  TEMPLATE_SCOPE_OPTIONS,
  templatesApi,
  type TemplateScope,
} from '@/lib/api';

interface CreateTemplateDialogProps {
  isOpen: boolean;
  initialScope?: TemplateScope;
  defaultScope?: TemplateScope;
  onClose: () => void;
  onSuccess: (template: DocumentTemplateRecord) => void;
}

export function CreateTemplateDialog({
  isOpen,
  initialScope,
  defaultScope = 'APPLICATION_SINGLE',
  onClose,
  onSuccess,
}: CreateTemplateDialogProps) {
  const resolvedDefaultScope = initialScope ?? defaultScope;
  const [activeTab, setActiveTab] = useState<'blank' | 'upload'>('blank');
  const [templateScope, setTemplateScope] = useState<TemplateScope>(resolvedDefaultScope);
  const [title, setTitle] = useState('');
  const [titleKrill, setTitleKrill] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedKrillFile, setSelectedKrillFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && resolvedDefaultScope) {
      setTemplateScope(resolvedDefaultScope);
    }
  }, [isOpen, resolvedDefaultScope]);

  const resetForm = () => {
    setTitle('');
    setTitleKrill('');
    setCategory('');
    setDescription('');
    setSelectedFile(null);
    setSelectedKrillFile(null);
    setIsSubmitting(false);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.toLowerCase().endsWith('.docx')) {
        toast.error('Faqat .docx formatidagi fayllar qabul qilinadi');
        return;
      }
      setSelectedFile(file);
      if (!title) {
        setTitle(file.name.replace(/\.docx$/i, ''));
      }
    }
  };

  const handleKrillFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.name.toLowerCase().endsWith('.docx')) {
        toast.error('Faqat .docx formatidagi fayllar qabul qilinadi');
        return;
      }
      setSelectedKrillFile(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Shablon nomini kiriting');
      return;
    }

    setIsSubmitting(true);
    try {
      if (activeTab === 'blank') {
        const res = await templatesApi.createBlank({
          title: title.trim(),
          title_krill: titleKrill.trim() || undefined,
          category: category.trim() || undefined,
          description: description.trim() || undefined,
          template_scope: templateScope,
        });
        toast.success('Yangi bo‘sh shablon yaratildi!');
        onSuccess(res);
        handleClose();
      } else {
        if (!selectedFile) {
          toast.error('Word (.docx) faylini tanlang');
          setIsSubmitting(false);
          return;
        }

        const formData = new FormData();
        formData.append('file', selectedFile);
        if (selectedKrillFile) {
          formData.append('file_krill', selectedKrillFile);
        }
        formData.append('title', title.trim());
        formData.append('template_scope', templateScope);
        if (titleKrill.trim()) formData.append('title_krill', titleKrill.trim());
        if (category.trim()) formData.append('category', category.trim());
        if (description.trim()) formData.append('description', description.trim());

        const res = await templatesApi.upload(formData);
        toast.success('Shablon muvaffaqiyatli yuklandi!');
        onSuccess(res);
        handleClose();
      }
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { message?: string } }; message?: string } | null;
      toast.error(
        'Xatolik: ' + (apiErr?.response?.data?.message || apiErr?.message || 'Xatolik yuz berdi'),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[620px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            Yangi Hujjat Shablonini Qo‘shish
          </DialogTitle>
          <DialogDescription>
            Shablon qaysi modul va necha dona ma’lumot uchun ishlashini (1 talik yoki yig‘ma)
            tanlang.
          </DialogDescription>
        </DialogHeader>

        {/* Tab switch */}
        <div className="flex rounded-lg bg-muted p-1 gap-1">
          <button
            type="button"
            className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'blank'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('blank')}
          >
            <FileText className="w-3.5 h-3.5" />
            Noldan yangi shablon (ONLYOFFICE)
          </button>
          <button
            type="button"
            className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'upload'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('upload')}
          >
            <Upload className="w-3.5 h-3.5" />
            .docx fayl yuklash
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 pt-1">
          {/* 5-Scope Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">
              Shablon turi va qo‘llanilish doirasi *
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {TEMPLATE_SCOPE_OPTIONS.map((opt) => {
                const selected = templateScope === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTemplateScope(opt.value)}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-primary bg-primary/[0.07] ring-1 ring-primary/30'
                        : 'border-border/80 bg-background hover:bg-muted/40'
                    }`}
                  >
                    <div className="mt-0.5 text-primary shrink-0">
                      {opt.isBulk ? (
                        <Layers className="w-4 h-4" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground">{opt.label}</div>
                      <div className="text-[11px] text-muted-foreground leading-snug">
                        {opt.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {activeTab === 'upload' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-foreground">
                  Asosiy (Lotin) .docx fayl *
                </label>
                <div className="mt-1 rounded-lg border border-dashed border-border p-3 text-center hover:border-primary/50 transition-colors bg-muted/20">
                  <label
                    htmlFor="file-upload-lotin"
                    className="cursor-pointer text-xs font-semibold text-primary hover:underline block"
                  >
                    {selectedFile ? selectedFile.name : 'Lotin .docx tanlash'}
                    <input
                      id="file-upload-lotin"
                      type="file"
                      accept=".docx"
                      className="sr-only"
                      onChange={handleFileChange}
                    />
                  </label>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {selectedFile
                      ? `${(selectedFile.size / 1024).toFixed(1)} KB`
                      : 'Majburiy (.docx)'}
                  </p>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-foreground">
                  Kirill .docx fayl (ixtiyoriy)
                </label>
                <div className="mt-1 rounded-lg border border-dashed border-border p-3 text-center hover:border-primary/50 transition-colors bg-muted/20">
                  <label
                    htmlFor="file-upload-krill"
                    className="cursor-pointer text-xs font-semibold text-primary hover:underline block"
                  >
                    {selectedKrillFile ? selectedKrillFile.name : 'Kirill .docx tanlash'}
                    <input
                      id="file-upload-krill"
                      type="file"
                      accept=".docx"
                      className="sr-only"
                      onChange={handleKrillFileChange}
                    />
                  </label>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    {selectedKrillFile
                      ? `${(selectedKrillFile.size / 1024).toFixed(1)} KB`
                      : 'Bo‘sh qolsa avtomatik o‘giriladi'}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Shablon nomi (Lotin) *</label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Masalan: Kunlik murojaatlar tahlili"
                className="text-xs h-9"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">
                Nomi (Kirillcha — ixtiyoriy)
              </label>
              <Input
                value={titleKrill}
                onChange={(e) => setTitleKrill(e.target.value)}
                placeholder="Масалан: Кунлик мурожаатлар таҳлили"
                className="text-xs h-9"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Toifa (Kategoriya)</label>
              <Input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Masalan: Tahliliy hisobot, Sanksiya..."
                className="text-xs h-9"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-foreground">Qisqa tavsif</label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Shablon vazifasi haqida izoh..."
                className="text-xs h-9"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleClose}
              disabled={isSubmitting}
            >
              Bekor qilish
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting} className="gap-1.5">
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {activeTab === 'blank' ? 'Yaratish va Tahrirlash' : 'Yuklash'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
