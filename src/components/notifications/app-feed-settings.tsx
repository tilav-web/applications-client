import { Save } from 'lucide-react';
import { memo, useState } from 'react';

import { Button } from '@/components/ui/button';
import type { AppFeedField, AppFeedPrefs } from '@/lib/api';
import { cn } from '@/lib/utils';

const APP_FEED_FIELD_LABELS: Record<AppFeedField, string> = {
  number: 'Murojaat raqami',
  date: 'Sana va vaqt',
  applicant: 'Murojaatchi F.I.O.',
  phone: 'Murojaatchi telefoni',
  district: 'Hudud (tuman)',
  mahalla: 'Mahalla',
  crime: 'Jinoyat turi (modda)',
  method: 'Jinoyat usuli',
  amount: 'Zarar summasi',
  cards: 'Qabul qiluvchi karta (niqoblangan)',
  status: 'Murojaat holati',
  fabula: 'Fabula (qisqartirilgan)',
};

const FIELD_ORDER = Object.keys(APP_FEED_FIELD_LABELS) as AppFeedField[];

/** Xabar namunasi — hodim nimani olishini oldindan ko'radi */
const SAMPLE: Record<AppFeedField, string> = {
  number: 'M0110245/2026-10237',
  date: '24.12.2026, 18:40',
  applicant: 'Karimov Ali Valiyevich',
  phone: '+998 90 123 45 67',
  district: 'Qarshi sh.',
  mahalla: 'Bog‘ishamol MFY',
  crime: '168-modda — Firibgarlik',
  method: 'Zararli APK fayl',
  amount: '4 500 000 UZS',
  cards: '5614 68** **** 6696',
  status: 'Yangi (Qabul qilindi)',
  fabula: 'Telegram orqali yuborilgan APK ilova o‘rnatilgach, kartadan pul yechilgan…',
};

interface Props {
  value: AppFeedPrefs;
  saving: boolean;
  onSave: (next: AppFeedPrefs) => void;
}

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export const AppFeedSettings = memo(function AppFeedSettings({ value, saving, onSave }: Props) {
  // Lokal qoralama: saqlash tugmasigacha serverga yuborilmaydi
  const [draft, setDraft] = useState<AppFeedPrefs>(value);
  const dirty = JSON.stringify(draft) !== JSON.stringify(value);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Xabarda ko‘rinadigan ma’lumotlar
          </div>
          <div className="grid grid-cols-2 gap-1">
            {FIELD_ORDER.map((f) => (
              <label
                key={f}
                className={cn(
                  'flex items-center gap-2 rounded px-1.5 py-1 text-xs',
                  f === 'number' ? 'opacity-70' : 'cursor-pointer hover:bg-muted',
                )}
                title={f === 'number' ? 'Murojaat raqami har doim ko‘rsatiladi' : undefined}
              >
                <input
                  type="checkbox"
                  disabled={f === 'number'}
                  checked={f === 'number' || draft.fields.includes(f)}
                  onChange={() => setDraft({ ...draft, fields: toggle(draft.fields, f) })}
                  className="accent-primary"
                />
                {APP_FEED_FIELD_LABELS[f]}
              </label>
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Telegram xabari namunasi
          </div>
          <div className="rounded-lg border border-border bg-background p-2.5 text-xs leading-relaxed text-foreground">
            <div className="font-semibold">🆕 Yangi murojaat: № {SAMPLE.number} (Qarshi sh.)</div>
            <div className="mt-1 space-y-0.5">
              {FIELD_ORDER.filter((f) => f === 'number' || draft.fields.includes(f)).map((f) => (
                <div key={f} className={cn(f === 'fabula' && 'pt-1 italic text-muted-foreground')}>
                  <b className="not-italic text-foreground">{APP_FEED_FIELD_LABELS[f]}:</b>{' '}
                  {SAMPLE[f]}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          disabled={!dirty}
          loading={saving}
          onClick={() => onSave(draft)}
          className="gap-1.5 text-xs cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" />
          Saqlash
        </Button>
      </div>
    </div>
  );
});
