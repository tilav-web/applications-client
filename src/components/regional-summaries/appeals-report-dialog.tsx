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

import { saveBlob } from './summary-utils';

interface AppealsReportDialogProps {
  onClose: () => void;
}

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
 * Svodka yuklanmagan bo'lsa — faqat tizim ma'lumotidan tuzilgan hisobot taklif qilinadi.
 */
export function AppealsReportDialog({ onClose }: AppealsReportDialogProps) {
  const [date, setDate] = useState(() => formatLocalDateISO());
  const [busy, setBusy] = useState<string | null>(null);
  const [stats, setStats] = useState<RegionalSummaryEnrichStats | null>(null);
  const [missingFor, setMissingFor] = useState<string | null>(null);

  const changeDate = (value: string) => {
    setDate(value);
    setStats(null);
    setMissingFor(null);
  };

  const download = async (script: AppealsReportScript) => {
    if (!date || busy) return;
    setBusy(script);
    try {
      const res = await regionalSummariesApi.downloadAppeals(date, script);
      saveBlob(res.blob, fileName(date, script));
      setStats(res.stats);
      setMissingFor(null);
    } catch (err) {
      if (httpStatus(err) === 404) {
        setMissingFor(date);
        setStats(null);
      } else {
        toast.error(getErrorMessage(err, 'Hisobotni yaratib bo‘lmadi'));
      }
    } finally {
      setBusy(null);
    }
  };

  const downloadSystem = async (script: AppealsReportScript) => {
    if (!date || busy) return;
    setBusy(`system-${script}`);
    try {
      const blob = await appealsReportApi.downloadDocx(date, script);
      saveBlob(blob, fileName(date, script));
    } catch (err) {
      toast.error(getErrorMessage(err, 'Hisobotni yaratib bo‘lmadi'));
    } finally {
      setBusy(null);
    }
  };

  const icon = (key: string) =>
    busy === key ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />;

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

        {stats && (
          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <div>
              Svodkadagi raqamlar: <b>{stats.total}</b>
            </div>
            <div className="text-emerald-700 dark:text-emerald-400">
              Tizimda aniq topildi: <b>{stats.matched}</b>
            </div>
            {stats.nameMismatch > 0 && (
              <div className="text-amber-700 dark:text-amber-400">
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

        {missingFor === date && (
          <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/30">
            <p>
              Bu sanaga viloyat svodkasi yuklanmagan. Avval svodkani yuklang yoki faqat tizimdagi
              arizalardan tuzilgan hisobotni oling.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={busy !== null}
                onClick={() => downloadSystem('lotin')}
              >
                {icon('system-lotin')}
                Tizimdan · Lotin
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="gap-1.5"
                disabled={busy !== null}
                onClick={() => downloadSystem('krill')}
              >
                {icon('system-krill')}
                Tizimdan · Кирилл
              </Button>
            </div>
          </div>
        )}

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
            {icon('lotin')}
            Lotin
          </Button>
          <Button
            type="button"
            className="gap-1.5"
            disabled={!date || busy !== null}
            onClick={() => download('krill')}
          >
            {icon('krill')}
            Кирилл
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
