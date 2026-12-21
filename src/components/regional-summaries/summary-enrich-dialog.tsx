import { Check, Download, FileText, Loader2 } from 'lucide-react';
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
import { toast } from '@/components/ui/sonner';
import {
  regionalSummariesApi,
  type RegionalSummaryEnrichPart,
  type RegionalSummaryEnrichStats,
  type RegionalSummaryItem,
} from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';

import { saveBlob } from './summary-utils';

type Script = 'krill' | 'lotin';

interface PartOption {
  value: RegionalSummaryEnrichPart;
  title: string;
  description: string;
  /** Fayl nomiga qo'shiladigan qism */
  suffix: Record<Script, string>;
}

/** Yuklanadigan bo'limlar. Keyinchalik yangi bo'limlar shu ro'yxatga qo'shiladi. */
const PARTS: PartOption[] = [
  {
    value: 'appeals',
    title: 'Arizalar bo‘yicha',
    description:
      '“Ахборот технологиялари орқали содир этилган жиноят бўйича мурожаатлар – N та” sarlavhasidan oxirgi arizagacha. Sarlavha ostida sana va tizim ma’lumotlari bo‘yicha jadval (usullar soni). Har bir ariza ostiga tizimdagi ma’lumotlar qo‘shiladi: moddiy zarar, usul, kasb, ish joyi, izoh, targ‘ibot.',
    suffix: { krill: 'аризалар', lotin: 'arizalar, lotin' },
  },
];

interface SummaryEnrichDialogProps {
  summary: RegionalSummaryItem;
  onClose: () => void;
}

/** Svodkaning tanlangan bo'limini tizim ma'lumotlari bilan kengaytirib yuklab olish */
export function SummaryEnrichDialog({ summary, onClose }: SummaryEnrichDialogProps) {
  const [part, setPart] = useState<PartOption | null>(null);
  const [busy, setBusy] = useState<Script | null>(null);
  const [stats, setStats] = useState<RegionalSummaryEnrichStats | null>(null);

  const download = async (script: Script) => {
    if (busy || !part) return;
    setBusy(script);
    try {
      const res = await regionalSummariesApi.downloadEnriched(summary.id, script, part.value);
      const base = (summary.file_name || summary.title).replace(/\.docx$/i, '');
      saveBlob(res.blob, `${base} (${part.suffix[script]}).docx`);
      setStats(res.stats);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Svodka bo‘limini yaratib bo‘lmadi'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Svodkadan yuklash</DialogTitle>
          <DialogDescription>
            “{summary.title}” svodkasining qaysi qismini yuklamoqchisiz? Bo‘limni tanlang.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2" role="radiogroup" aria-label="Yuklanadigan bo‘lim">
          {PARTS.map((opt) => {
            const active = part?.value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setPart(opt);
                  setStats(null);
                }}
                className={cn(
                  'flex w-full items-start gap-3 rounded-md border p-3 text-left transition-colors',
                  active ? 'border-primary bg-primary/5' : 'hover:bg-muted/50',
                )}
              >
                <FileText
                  className={cn(
                    'mt-0.5 h-5 w-5 shrink-0',
                    active ? 'text-primary' : 'text-muted-foreground',
                  )}
                />
                <span className="flex-1">
                  <span className="block text-sm font-medium">{opt.title}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {opt.description}
                  </span>
                </span>
                {active && <Check className="h-4 w-4 shrink-0 text-primary" />}
              </button>
            );
          })}
        </div>

        {stats && (
          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <p>
              Jami <b>{stats.total}</b> ta E-raqamdan <b>{stats.matched}</b> tasi tizimdagi arizaga
              bog‘landi.
            </p>
            {stats.notFound > 0 && (
              <p className="text-destructive">Tizimda topilmadi: {stats.notFound} ta</p>
            )}
            {stats.nameMismatch > 0 && (
              <p className="text-destructive">
                Raqam bor, lekin fuqaro mos emas: {stats.nameMismatch} ta
              </p>
            )}
            {(stats.notFound > 0 || stats.nameMismatch > 0) && (
              <p className="mt-1 text-xs text-muted-foreground">
                Ular hujjatda sariq rang bilan belgilangan.
              </p>
            )}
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
            disabled={!part || busy !== null}
            onClick={() => void download('lotin')}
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
            disabled={!part || busy !== null}
            onClick={() => void download('krill')}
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
