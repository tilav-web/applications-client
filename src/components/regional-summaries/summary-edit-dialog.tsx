import { Loader2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';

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
import type { RegionalSummaryItem } from '@/lib/api';

interface SummaryEditDialogProps {
  summary: RegionalSummaryItem;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: { title: string; summary_date: string }) => void;
}

export function SummaryEditDialog({
  summary,
  isSaving,
  onClose,
  onSubmit,
}: SummaryEditDialogProps) {
  const [title, setTitle] = useState(summary.title);
  const [date, setDate] = useState(summary.summary_date);

  const canSave = title.trim().length > 0 && title.trim().length <= 255 && Boolean(date);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSubmit({ title: title.trim(), summary_date: date });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Svodka ma’lumotlarini o‘zgartirish</DialogTitle>
            <DialogDescription>Sarlavha va svodka sanasini yangilang.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="edit-summary-title">
              Sarlavha
            </label>
            <Input
              id="edit-summary-title"
              value={title}
              maxLength={255}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="edit-summary-date">
              Svodka sanasi
            </label>
            <Input
              id="edit-summary-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Bekor qilish
            </Button>
            <Button type="submit" disabled={!canSave || isSaving} className="gap-1.5">
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              Saqlash
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
