import { Loader2, Upload } from 'lucide-react';
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react';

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
import { toTashkentDateInput } from '@/lib/date';

import { validateSummaryFile } from './summary-utils';

interface SummaryUploadDialogProps {
  onClose: () => void;
  onSubmit: (payload: { file: File; title: string; summary_date: string }) => Promise<void>;
}

/** Dialog har ochilganda yangidan mount qilinadi (holat avtomatik tozalanadi) */
export function SummaryUploadDialog({ onClose, onSubmit }: SummaryUploadDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  // null = foydalanuvchi tegmagan: sarlavha fayl nomidan olinadi (derived, effectsiz)
  const [titleInput, setTitleInput] = useState<string | null>(null);
  const [date, setDate] = useState(() => toTashkentDateInput(new Date()));
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const title = titleInput ?? (file ? file.name.replace(/\.docx$/i, '') : '');

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    const problem = validateSummaryFile(picked);
    if (problem) {
      setError(problem);
      setFile(null);
      e.target.value = '';
      return;
    }
    setError(null);
    setFile(picked);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Word (.docx) faylini tanlang');
      return;
    }
    if (!title.trim()) {
      setError('Sarlavhani kiriting');
      return;
    }
    if (title.trim().length > 255) {
      setError('Sarlavha 255 belgidan oshmasligi kerak');
      return;
    }
    if (!date) {
      setError('Svodka sanasini tanlang');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit({ file, title: title.trim(), summary_date: date });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Yuklashda xatolik yuz berdi');
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Yangi viloyat svodkasi</DialogTitle>
            <DialogDescription>
              Word (.docx) faylini yuklang. Keyin uni tizim ichida tahrirlash mumkin.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="summary-file">
              Word fayli (.docx, 25 MB gacha)
            </label>
            <input
              id="summary-file"
              ref={inputRef}
              type="file"
              accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={handleFile}
              className="hidden"
              data-testid="summary-file-input"
            />
            <Button
              type="button"
              variant="outline"
              className="w-full justify-start gap-2 text-xs"
              onClick={() => inputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              <span className="truncate">{file ? file.name : 'Faylni tanlash'}</span>
            </Button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="summary-title">
              Sarlavha
            </label>
            <Input
              id="summary-title"
              value={title}
              maxLength={255}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Svodka sarlavhasi"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="summary-date">
              Svodka sanasi
            </label>
            <Input
              id="summary-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Bekor qilish
            </Button>
            <Button type="submit" disabled={isSubmitting} className="gap-1.5">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Yuklash
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
