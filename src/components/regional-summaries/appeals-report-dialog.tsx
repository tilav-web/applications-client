import { Download, Loader2 } from 'lucide-react';
import { useState } from 'react';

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
import { appealsReportApi, type AppealsReportScript } from '@/lib/api/appeals-report';
import { formatLocalDateISO } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';

import { saveBlob } from './summary-utils';

interface AppealsReportDialogProps {
  onClose: () => void;
}

/** Tanlangan sana bo'yicha "Мурожаатлар" hisobotini (kirill yoki lotin) yuklab olish */
export function AppealsReportDialog({ onClose }: AppealsReportDialogProps) {
  const [date, setDate] = useState(() => formatLocalDateISO());
  const [busy, setBusy] = useState<AppealsReportScript | null>(null);

  const download = async (script: AppealsReportScript) => {
    if (!date || busy) return;
    setBusy(script);
    try {
      const blob = await appealsReportApi.downloadDocx(date, script);
      const dmy = date.split('-').reverse().join('.');
      saveBlob(blob, script === 'krill' ? `${dmy} Мурожаатлар.docx` : `${dmy} Murojaatlar.docx`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Hisobotni yaratib bo‘lmadi'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Murojaatlar hisoboti</DialogTitle>
          <DialogDescription>
            Tanlangan sanadagi arizalar tizimdagi ma’lumotlar asosida tuman bo‘yicha Word faylga
            yig‘iladi: zarar, usul, kasb, ish joyi, izoh, jinoyat ishi va targ‘ibot.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <label className="text-xs font-medium" htmlFor="appeals-report-date">
            Sana
          </label>
          <Input
            id="appeals-report-date"
            type="date"
            value={date}
            max={formatLocalDateISO()}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Yopish
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="gap-1.5"
            disabled={!date || busy !== null}
            onClick={() => download('lotin')}
          >
            {busy === 'lotin' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Lotin
          </Button>
          <Button
            type="button"
            className="gap-1.5"
            disabled={!date || busy !== null}
            onClick={() => download('krill')}
          >
            {busy === 'krill' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Кирилл
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
