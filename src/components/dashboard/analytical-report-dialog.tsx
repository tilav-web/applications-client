import { useQuery } from '@tanstack/react-query';
import { Download, FileText, Loader2, Plus, Trash2 } from 'lucide-react';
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
import {
  type AnalyticalReportAgeGroups,
  analyticalReportApi,
  type AnalyticalReportCountItem,
  type AnalyticalReportData,
} from '@/lib/api/analytical-report';
import { formatLocalDateISO } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';

const MANUAL_STORAGE_KEY = 'uvd_analytical_report_manual';

type ManualFields = Pick<AnalyticalReportData, 'investigationText' | 'apkText' | 'closingText'>;

function loadSavedManual(): Partial<ManualFields> {
  try {
    const raw = window.localStorage.getItem(MANUAL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<ManualFields>) : {};
  } catch {
    return {};
  }
}

/** Standart davr: yil boshidan o'tgan oy oxirigacha (namunadagi "11 ойи" kabi). */
function defaultAnalyticalReportRange(now = new Date()): {
  startDate: string;
  endDate: string;
} {
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  const year = prevMonthEnd.getFullYear();
  return { startDate: `${year}-01-01`, endDate: formatLocalDateISO(prevMonthEnd) };
}

const toInt = (raw: string) => {
  const n = Number(raw.replace(/\D/g, ''));
  return Number.isFinite(n) ? n : 0;
};

function NumberField({
  label,
  value,
  onChange,
  optional,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  optional?: boolean;
  hint?: string;
}) {
  return (
    <label className="space-y-1 block">
      <span className="text-[11px] font-semibold text-muted-foreground">
        {label}
        {optional && <span className="ml-1 font-normal text-amber-600">(qo‘lda)</span>}
      </span>
      <Input
        inputMode="numeric"
        value={value === null ? '' : String(value)}
        placeholder={optional ? 'kiritilmasa — jumla chiqmaydi' : '0'}
        onChange={(e) => {
          const raw = e.target.value.trim();
          onChange(optional && raw === '' ? null : toInt(raw));
        }}
        className="h-8 text-xs font-mono"
      />
      {hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

function CountListField({
  title,
  items,
  onChange,
}: {
  title: string;
  items: AnalyticalReportCountItem[];
  onChange: (items: AnalyticalReportCountItem[]) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-muted-foreground">{title}</span>
        <button
          type="button"
          onClick={() => onChange([...items, { label: '', count: 0 }])}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
        >
          <Plus className="h-3 w-3" /> Qator
        </button>
      </div>
      {items.length === 0 && (
        <div className="text-[11px] text-muted-foreground italic">Ma‘lumot yo‘q</div>
      )}
      {items.map((item, idx) => (
        <div key={idx} className="flex items-center gap-1.5">
          <Input
            value={item.label}
            onChange={(e) =>
              onChange(items.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it)))
            }
            className="h-8 text-xs flex-1"
          />
          <Input
            inputMode="numeric"
            value={String(item.count)}
            onChange={(e) =>
              onChange(
                items.map((it, i) => (i === idx ? { ...it, count: toInt(e.target.value) } : it)),
              )
            }
            className="h-8 w-24 text-xs font-mono"
          />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, i) => i !== idx))}
            className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-md text-red-500 hover:bg-red-500/10 cursor-pointer"
            aria-label="Qatorni o‘chirish"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

const AGE_FIELDS: Array<{ key: keyof AnalyticalReportAgeGroups; label: string }> = [
  { key: 'under18', label: '18 yoshgacha' },
  { key: 'from18to30', label: '18–30' },
  { key: 'from31to40', label: '31–40' },
  { key: 'from41to50', label: '41–50' },
  { key: 'from51to60', label: '51–60' },
  { key: 'over60', label: '61 va undan katta' },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border/70 p-3 space-y-2.5">
      <h3 className="text-xs font-bold uppercase tracking-wide text-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** Server hisoblagan ko'rsatkichlar bilan boshlanadi; xodim tahrirlab, DOCX yuklab oladi. */
function AnalyticalReportForm({
  initial,
  onDone,
}: {
  initial: AnalyticalReportData;
  onDone: () => void;
}) {
  const [data, setData] = useState<AnalyticalReportData>(() => ({
    ...initial,
    ...loadSavedManual(),
  }));
  const [isDownloading, setIsDownloading] = useState(false);

  const patch = <K extends keyof AnalyticalReportData>(key: K, value: AnalyticalReportData[K]) =>
    setData((prev) => ({ ...prev, [key]: value }));

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      const blob = await analyticalReportApi.downloadDocx(data);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tahliliy-malumot_${data.startDate}_${data.endDate}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      try {
        const manual: ManualFields = {
          investigationText: data.investigationText,
          apkText: data.apkText,
          closingText: data.closingText,
        };
        window.localStorage.setItem(MANUAL_STORAGE_KEY, JSON.stringify(manual));
      } catch {
        // localStorage to'la bo'lsa ham hisobot yuklangan
      }
      toast.success('Hisobot (.docx) yuklab olindi');
      onDone();
    } catch (err) {
      toast.error(`Hisobotni yaratishda xatolik: ${getErrorMessage(err)}`);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <>
      <div className="space-y-3 max-h-[62vh] overflow-y-auto pr-1">
        <Section title="Murojaatlar">
          <div className="grid grid-cols-3 gap-2">
            <NumberField
              label="Jami"
              value={data.applications.total}
              onChange={(v) => patch('applications', { ...data.applications, total: v ?? 0 })}
            />
            <NumberField
              label="O‘tgan yil shu davr"
              value={data.applications.prevTotal}
              onChange={(v) => patch('applications', { ...data.applications, prevTotal: v ?? 0 })}
            />
            <NumberField
              label="Takroriy"
              value={data.applications.repeat}
              onChange={(v) => patch('applications', { ...data.applications, repeat: v ?? 0 })}
            />
          </div>
          <CountListField
            title="Tumanlar (eng ko‘p)"
            items={data.applications.topDistricts}
            onChange={(items) =>
              patch('applications', { ...data.applications, topDistricts: items })
            }
          />
        </Section>

        <Section title="Qayd etilgan jinoyatlar">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <NumberField
              label="Jami"
              value={data.crimes.total}
              onChange={(v) => patch('crimes', { ...data.crimes, total: v ?? 0 })}
            />
            <NumberField
              label="O‘tgan yil shu davr"
              value={data.crimes.prevTotal}
              onChange={(v) => patch('crimes', { ...data.crimes, prevTotal: v ?? 0 })}
            />
            <NumberField
              label="O‘g‘irlik"
              value={data.crimes.theft}
              onChange={(v) => patch('crimes', { ...data.crimes, theft: v ?? 0 })}
            />
            <NumberField
              label="Firibgarlik"
              value={data.crimes.fraud}
              onChange={(v) => patch('crimes', { ...data.crimes, fraud: v ?? 0 })}
            />
          </div>
          <CountListField
            title="Boshqa moddalar"
            items={data.crimes.otherArticles}
            onChange={(items) => patch('crimes', { ...data.crimes, otherArticles: items })}
          />
          <NumberField
            label="Boshqa ATS jinoyatlari (qolganlari)"
            value={data.crimes.otherRest}
            onChange={(v) => patch('crimes', { ...data.crimes, otherRest: v ?? 0 })}
          />
        </Section>

        <Section title="Jinoyat usullari (murojaatlar bo‘yicha)">
          <CountListField
            title="Usullar"
            items={data.methods}
            onChange={(items) => patch('methods', items)}
          />
          <NumberField
            label="Boshqa turdagi usullar"
            value={data.methodsOther}
            onChange={(v) => patch('methodsOther', v ?? 0)}
          />
        </Section>

        <Section title="Fosh etish va zarar">
          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label="Fosh etilgan (operativ)"
              value={data.solved.operative}
              onChange={(v) => patch('solved', { ...data.solved, operative: v ?? 0 })}
            />
            <NumberField
              label="ИЦ hisobotiga ko‘ra"
              optional
              value={data.solved.ic}
              onChange={(v) => patch('solved', { ...data.solved, ic: v })}
            />
            <NumberField
              label="Yetkazilgan zarar (so‘m)"
              value={data.damage.total}
              onChange={(v) => patch('damage', { ...data.damage, total: v ?? 0 })}
            />
            <NumberField
              label="Qoplangan zarar (so‘m)"
              optional
              value={data.damage.recovered}
              onChange={(v) => patch('damage', { ...data.damage, recovered: v })}
            />
          </div>
        </Section>

        <Section title="Jabrlanuvchilar yoshi">
          <div className="grid grid-cols-3 gap-2">
            {AGE_FIELDS.map((f) => (
              <NumberField
                key={f.key}
                label={f.label}
                value={data.victimsAge[f.key]}
                onChange={(v) => patch('victimsAge', { ...data.victimsAge, [f.key]: v ?? 0 })}
              />
            ))}
          </div>
          <p className="text-[10.5px] text-muted-foreground">
            Fuqaroning tug‘ilgan sanasi kiritilgan murojaatlar bo‘yicha hisoblangan.
          </p>
        </Section>

        <Section title="Qo‘lda yoziladigan bo‘limlar">
          {(
            [
              ['investigationText', 'Тергов йўналишида'],
              ['apkText', 'АПК Қўриқчи иловасига уланиш ҳолати'],
              ['closingText', 'Yakuniy so‘z (“Ҳурматли Вазирим!” dan keyin)'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="space-y-1 block">
              <span className="text-[11px] font-semibold text-muted-foreground">
                {label} — har bir qator alohida xatboshi; bo‘sh qolsa bo‘lim chiqmaydi
              </span>
              <textarea
                value={data[key]}
                onChange={(e) => patch(key, e.target.value)}
                rows={3}
                className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </label>
          ))}
        </Section>
      </div>

      <DialogFooter className="pt-3">
        <Button type="button" onClick={handleDownload} disabled={isDownloading} className="gap-1.5">
          {isDownloading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          DOCX yuklab olish
        </Button>
      </DialogFooter>
    </>
  );
}

export default function AnalyticalReportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [range, setRange] = useState(defaultAnalyticalReportRange);
  const isValid =
    /^\d{4}-\d{2}-\d{2}$/.test(range.startDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(range.endDate) &&
    range.startDate <= range.endDate;

  const { data, isFetching, isError, error, dataUpdatedAt } = useQuery({
    queryKey: ['analytical-report', 'summary', range.startDate, range.endDate],
    queryFn: () => analyticalReportApi.getSummary(range.startDate, range.endDate),
    enabled: open && isValid,
    staleTime: 60_000,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Tahliliy ma‘lumot (DOCX)
          </DialogTitle>
          <DialogDescription>
            Ko‘rsatkichlar bazadan hisoblandi. Kerak bo‘lsa tahrirlang, bazada yo‘q ma‘lumotlarni
            qo‘lda kiriting va yuklab oling.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-2">
          <label className="space-y-1">
            <span className="block text-[11px] font-semibold text-muted-foreground">Dan</span>
            <Input
              type="date"
              value={range.startDate}
              onChange={(e) => setRange((r) => ({ ...r, startDate: e.target.value }))}
              className="h-8 text-xs w-40"
            />
          </label>
          <label className="space-y-1">
            <span className="block text-[11px] font-semibold text-muted-foreground">Gacha</span>
            <Input
              type="date"
              value={range.endDate}
              onChange={(e) => setRange((r) => ({ ...r, endDate: e.target.value }))}
              className="h-8 text-xs w-40"
            />
          </label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setRange(defaultAnalyticalReportRange())}
            className="h-8 text-xs"
          >
            Yil boshidan o‘tgan oy oxirigacha
          </Button>
          {isFetching && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground mb-2" />}
        </div>
        {!isValid && (
          <p className="text-xs text-red-500">
            Sanalarni to‘g‘ri kiriting (boshlanishi ≤ tugashi).
          </p>
        )}
        {isError && (
          <p className="text-xs text-red-500">
            Ko‘rsatkichlarni olishda xatolik: {getErrorMessage(error)}
          </p>
        )}

        {data && isValid ? (
          <AnalyticalReportForm
            key={`${data.startDate}|${data.endDate}|${dataUpdatedAt}`}
            initial={data}
            onDone={() => onOpenChange(false)}
          />
        ) : (
          isValid &&
          !isError && (
            <div className="py-10 flex justify-center text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
