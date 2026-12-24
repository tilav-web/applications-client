import { useQuery } from '@tanstack/react-query';
import { FileText, Save } from 'lucide-react';
import { memo, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { AppFeedField, AppFeedPrefs, AppFeedScope } from '@/lib/api';
import { crimeMethodsActiveQueryOptions, crimesSelectQueryOptions } from '@/lib/reference-queries';
import { cn } from '@/lib/utils';

const SCOPES: Array<{ value: AppFeedScope; label: string; desc: string }> = [
  {
    value: 'auto',
    label: 'Huquqimga ko‘ra (standart)',
    desc: 'Biriktirilgan jinoyat usullari bo‘yicha; usul biriktirilmagan tuman mas’uliga — o‘z tumani arizalari',
  },
  {
    value: 'all',
    label: 'Barcha yangi arizalar',
    desc: 'Ko‘rish huquqingiz bor hududlardagi har bir yangi ariza',
  },
  {
    value: 'selected',
    label: 'Faqat tanlangan jinoyat turlari / usullari',
    desc: 'Pastda belgilagan moddalar va usullar bo‘yicha',
  },
];

const APP_FEED_FIELD_LABELS: Record<AppFeedField, string> = {
  number: 'Ariza raqami',
  date: 'Sana va vaqt',
  applicant: 'Arizachi F.I.O.',
  phone: 'Arizachi telefoni',
  district: 'Hudud (tuman)',
  mahalla: 'Mahalla',
  crime: 'Jinoyat turi (modda)',
  method: 'Jinoyat usuli',
  amount: 'Zarar summasi',
  cards: 'Qabul qiluvchi karta (niqoblangan)',
  status: 'Ariza holati',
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
  districtScope: string[] | null | undefined;
  saving: boolean;
  onSave: (next: AppFeedPrefs) => void;
}

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export const AppFeedSettings = memo(function AppFeedSettings({
  value,
  districtScope,
  saving,
  onSave,
}: Props) {
  // Lokal qoralama: saqlash tugmasigacha serverga yuborilmaydi
  const [draft, setDraft] = useState<AppFeedPrefs>(value);
  const [search, setSearch] = useState('');
  const dirty = JSON.stringify(draft) !== JSON.stringify(value);

  const { data: crimesData } = useQuery({
    ...crimesSelectQueryOptions(),
    enabled: draft.scope === 'selected',
  });
  const { data: methods } = useQuery({
    ...crimeMethodsActiveQueryOptions(),
    enabled: draft.scope === 'selected',
  });

  const q = search.trim().toLowerCase();
  const crimes = useMemo(
    () =>
      (crimesData?.items ?? []).filter((c) =>
        `${c.article ?? ''} ${c.title ?? ''}`.toLowerCase().includes(q),
      ),
    [crimesData, q],
  );
  const methodList = useMemo(
    () =>
      (methods ?? []).filter((m) => `${m.name} ${m.group_name ?? ''}`.toLowerCase().includes(q)),
    [methods, q],
  );

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <FileText className="h-4 w-4 text-primary" />
            Ariza xabarlari
          </div>
          <p className="text-[11px] text-muted-foreground">
            Qaysi yangi arizalar haqida va qanday ma’lumotlar bilan xabar kelishini o‘zingiz
            belgilang. Bitta ariza uchun har doim bitta xabar keladi.
            {districtScope
              ? ` Hududingiz: ${districtScope.join(', ') || 'biriktirilmagan'}.`
              : ' Hududingiz: butun viloyat.'}
          </p>
        </div>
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

      <div className="grid gap-2 md:grid-cols-3">
        {SCOPES.map((s) => (
          <label
            key={s.value}
            className={cn(
              'flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 transition-colors',
              draft.scope === s.value
                ? 'border-primary bg-primary/5'
                : 'border-border/70 bg-background/60 hover:border-primary/40',
            )}
          >
            <input
              type="radio"
              name="app-feed-scope"
              checked={draft.scope === s.value}
              onChange={() => setDraft({ ...draft, scope: s.value })}
              className="mt-0.5 accent-primary"
            />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-foreground">{s.label}</span>
              <span className="block text-[11px] text-muted-foreground">{s.desc}</span>
            </span>
          </label>
        ))}
      </div>

      {draft.scope === 'selected' && (
        <div className="space-y-2">
          <Input
            placeholder="Modda yoki usul nomi bo‘yicha qidirish…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 text-xs"
          />
          <div className="grid gap-2 md:grid-cols-2">
            <fieldset className="rounded-lg border border-border/70 bg-background/60 p-2">
              <legend className="px-1 text-[11px] font-semibold text-muted-foreground">
                Jinoyat turlari · {draft.crime_ids.length} ta tanlangan
              </legend>
              <div className="max-h-52 space-y-0.5 overflow-y-auto pr-1">
                {crimes.map((c) => (
                  <label
                    key={c.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-xs hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={draft.crime_ids.includes(c.id)}
                      onChange={() =>
                        setDraft({ ...draft, crime_ids: toggle(draft.crime_ids, c.id) })
                      }
                      className="accent-primary"
                    />
                    <span className="font-semibold">{c.article}</span>
                    <span className="truncate text-muted-foreground">{c.title}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="rounded-lg border border-border/70 bg-background/60 p-2">
              <legend className="px-1 text-[11px] font-semibold text-muted-foreground">
                Jinoyat usullari · {draft.crime_method_ids.length} ta tanlangan
              </legend>
              <div className="max-h-52 space-y-0.5 overflow-y-auto pr-1">
                {methodList.map((m) => (
                  <label
                    key={m.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-xs hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={draft.crime_method_ids.includes(m.id)}
                      onChange={() =>
                        setDraft({
                          ...draft,
                          crime_method_ids: toggle(draft.crime_method_ids, m.id),
                        })
                      }
                      className="accent-primary"
                    />
                    <span className="truncate">{m.name}</span>
                    {m.group_name && (
                      <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
                        {m.group_name}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          {!draft.crime_ids.length && !draft.crime_method_ids.length && (
            <p className="text-[11px] text-warning">
              Hech narsa tanlanmagan — yangi arizalar haqida xabar kelmaydi (biriktirilgan
              usullaringiz bundan mustasno).
            </p>
          )}
        </div>
      )}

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
                title={f === 'number' ? 'Ariza raqami har doim ko‘rsatiladi' : undefined}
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
            <div className="font-semibold">🆕 Yangi ariza: № {SAMPLE.number} (Qarshi sh.)</div>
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
    </div>
  );
});
