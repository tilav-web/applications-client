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
import { regionalSummariesApi, type RegionalSummaryEnrichStats } from '@/lib/api';
import { appealsReportApi, type AppealsReportScript } from '@/lib/api/appeals-report';
import { formatLocalDateISO } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';

import { saveBlob } from './summary-utils';

interface AppealsReportDialogProps {
  onClose: () => void;
}

const SCRIPTS: { value: AppealsReportScript; label: string }[] = [
  { value: 'krill', label: 'Кирилл' },
  { value: 'lotin', label: 'Lotin' },
];

function httpStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } } | null)?.response?.status;
}

function fileName(date: string, script: AppealsReportScript) {
  const dmy = date.split('-').reverse().join('.');
  return script === 'krill' ? `${dmy} Мурожаатлар.docx` : `${dmy} Murojaatlar.docx`;
}

/**
 * Tanlangan sanaga yuklangan svodkaning "АХБОРОТ ТЕХНОЛОГИЯЛАРИ ... МУРОЖААТЛАР" bo'limini
 * asl ko'rinishida, har bir ariza ostida tizim ma'lumotlari bilan yuklab olish.
 * Svodka yuklanmagan bo'lsa — o'sha tugma faqat tizim ma'lumotidan tuzilgan hisobotni oladi.
 */
export function AppealsReportDialog({ onClose }: AppealsReportDialogProps) {
  const [date, setDate] = useState(() => formatLocalDateISO());
  const [script, setScript] = useState<AppealsReportScript>('krill');
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<RegionalSummaryEnrichStats | null>(null);
  const [missingFor, setMissingFor] = useState<string | null>(null);

  const missing = missingFor === date;

  const changeDate = (value: string) => {
    setDate(value);
    setStats(null);
    setMissingFor(null);
  };

  const download = async () => {
    if (!date || busy) return;
    setBusy(true);
    try {
      if (missing) {
        const blob = await appealsReportApi.downloadDocx(date, script);
        saveBlob(blob, fileName(date, script));
        return;
      }
      const res = await regionalSummariesApi.downloadAppeals(date, script);
      saveBlob(res.blob, fileName(date, script));
      setStats(res.stats);
    } catch (err) {
      if (!missing && httpStatus(err) === 404) {
        setMissingFor(date);
        setStats(null);
      } else {
        toast.error(getErrorMessage(err, 'Hisobotni yaratib bo‘lmadi'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Murojaatlar hisoboti</DialogTitle>
          <DialogDescription>
            Shu sanaga yuklangan svodkadagi “Axborot texnologiyalari orqali sodir etilgan jinoyat
            bo‘yicha murojaatlar” bo‘limi asl ko‘rinishida olinadi: tepada jadval, har bir ariza
            ostida tizimdagi zarar, usul, kasb, ish joyi, izoh va targ‘ibot.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium" htmlFor="appeals-report-date">
              Sana
            </label>
            <Input
              id="appeals-report-date"
              type="date"
              value={date}
              max={formatLocalDateISO()}
              onChange={(e) => changeDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <span className="text-xs font-medium">Yozuv</span>
            <div
              role="radiogroup"
              aria-label="Yozuv"
              className="grid h-9 grid-cols-2 gap-1 rounded-md border bg-muted/40 p-1"
            >
              {SCRIPTS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={script === opt.value}
                  disabled={busy}
                  onClick={() => setScript(opt.value)}
                  className={cn(
                    'rounded text-sm font-medium transition-colors',
                    script === opt.value
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {stats && (
          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <div>
              Svodkadagi raqamlar: <b>{stats.total}</b>
            </div>
            <div className="text-success">
              Tizimda aniq topildi: <b>{stats.matched}</b>
            </div>
            {stats.nameMismatch > 0 && (
              <div className="text-warning">
                F.I.Sh. mos emas: <b>{stats.nameMismatch}</b>
              </div>
            )}
            {stats.notFound > 0 && (
              <div className="text-destructive">
                Tizimda topilmadi: <b>{stats.notFound}</b>
              </div>
            )}
          </div>
        )}

        {missing && (
          <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">
            Bu sanaga viloyat svodkasi yuklanmagan. Avval svodkani yuklang yoki faqat tizimdagi
            arizalardan tuzilgan hisobotni oling.
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Yopish
          </Button>
          <Button type="button" className="gap-1.5" disabled={!date || busy} onClick={download}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            {missing ? 'Tizimdan yuklab olish' : 'Yuklab olish'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
