import { ChevronDown, Save } from 'lucide-react';
import { memo, useState } from 'react';

import { Button } from '@/components/ui/button';
import type { ChangeCatalogGroup, ChangeCatalogSection, ChangeRules } from '@/lib/api';
import { cn } from '@/lib/utils';

import { isOn, setRules, signature } from './change-rules';

const NO_RULES: Record<string, boolean> = {};

/** Namunadagi qiymatlar (sun'iy) */
const SAMPLE: Record<string, string> = {
  status_id: 'Yangi → Jarayonda',
  procedural_stage: 'Dastlabki tergov → Sudga yuborilgan',
  deadline_at: '20.12.2026 → 30.12.2026',
  decision_number: 'kiritildi: 125',
  crime_method_id: 'Fishing → Zararli APK fayl',
  damage_amount: '4 500 000 → 6 000 000',
  estimated_damage: '4 500 000 → 6 000 000',
  'transfer:add': '1 500 000 UZS',
  district_id: 'Qarshi sh. → Kitob tumani',
  documents: 'kiritildi: ilova.pdf',
};
const SAMPLE_LINES = 4;

function GroupRow({
  group,
  rules,
  onChange,
}: {
  group: ChangeCatalogGroup;
  rules: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
}) {
  const [open, setOpen] = useState(false);
  const count = group.fields.filter((f) => isOn(rules, group, f.key)).length;
  const all = count === group.fields.length;

  return (
    <li>
      <div className="flex items-center gap-2 px-3 py-1.5 hover:bg-muted/40">
        <input
          type="checkbox"
          checked={all}
          ref={(el) => {
            if (el) el.indeterminate = count > 0 && !all;
          }}
          onChange={() =>
            onChange(
              setRules(
                rules,
                group,
                group.fields.map((f) => f.key),
                !all,
              ),
            )
          }
          aria-label={`${group.label}: hammasi`}
          className="h-4 w-4 cursor-pointer accent-primary"
        />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex min-h-7 flex-1 cursor-pointer items-center gap-2 text-left text-xs font-semibold text-foreground"
        >
          {group.label}
          <span className="font-normal tabular-nums text-muted-foreground">
            {count} / {group.fields.length}
          </span>
          <ChevronDown
            className={cn(
              'ml-auto h-4 w-4 text-muted-foreground transition-transform',
              open && 'rotate-180',
            )}
          />
        </button>
      </div>
      {open && (
        <div className="grid gap-x-3 px-3 pb-2 pl-9 sm:grid-cols-2">
          {group.fields.map((f) => (
            <label
              key={f.key}
              className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted"
            >
              <input
                type="checkbox"
                checked={isOn(rules, group, f.key)}
                onChange={(e) => onChange(setRules(rules, group, [f.key], e.target.checked))}
                className="accent-primary"
              />
              {f.label}
            </label>
          ))}
        </div>
      )}
    </li>
  );
}

function Preview({
  section,
  rules,
}: {
  section: ChangeCatalogSection;
  rules: Record<string, boolean>;
}) {
  const chosen = section.groups.flatMap((g) => g.fields.filter((f) => isOn(rules, g, f.key)));
  const withSample = chosen.filter((f) => SAMPLE[f.key]);
  const shown = (withSample.length > 0 ? withSample : chosen).slice(0, SAMPLE_LINES);
  const noun = section.noun.charAt(0).toUpperCase() + section.noun.slice(1);

  return (
    <div>
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Xabar namunasi
      </div>
      <div className="rounded-lg border border-border bg-background p-2.5 text-xs leading-relaxed text-foreground">
        {shown.length === 0 ? (
          <p className="text-muted-foreground">
            Hech narsa tanlanmagan — bu bo‘limdagi o‘zgarishlar haqida xabar kelmaydi.
          </p>
        ) : (
          <>
            <div className="font-semibold">✏️ {noun} № 2026-0100 o‘zgardi</div>
            <div className="mt-1 space-y-0.5">
              {shown.map((f) => (
                <div key={f.key}>
                  <b>{f.label}:</b> {SAMPLE[f.key] ?? 'eski qiymat → yangi qiymat'}
                </div>
              ))}
            </div>
            <div className="mt-1 text-muted-foreground">Karimov A. (Hodim) · 26.12.2026 14:32</div>
          </>
        )}
      </div>
    </div>
  );
}

interface Props {
  sections: readonly ChangeCatalogSection[];
  value: ChangeRules;
  /** Ikkala kanali ham o'chirilgan bo'limlar */
  silentKinds: readonly string[];
  saving: boolean;
  onSave: (next: ChangeRules) => void;
}

/** Qaysi bo'limda qaysi ma'lumot o'zgarsa yoki qo'shilsa xabar kelishi */
export const ChangeRulesSettings = memo(function ChangeRulesSettings({
  sections,
  value,
  silentKinds,
  saving,
  onSave,
}: Props) {
  // Lokal qoralama: saqlash tugmasigacha serverga yuborilmaydi
  const [draft, setDraft] = useState<ChangeRules>(value);
  const [kind, setKind] = useState(sections[0]?.kind ?? '');
  const section = sections.find((s) => s.kind === kind) ?? sections[0];
  if (!section) return null;

  const rules = draft[section.kind] ?? NO_RULES;
  const dirty = signature(draft) !== signature(value);
  const update = (next: Record<string, boolean>) => setDraft({ ...draft, [section.kind]: next });
  const turnAllOn = () =>
    update(
      section.groups.reduce(
        (acc, g) =>
          setRules(
            acc,
            g,
            g.fields.map((f) => f.key),
            true,
          ),
        rules,
      ),
    );

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Bo‘limlar"
          className="flex flex-wrap gap-1 rounded-lg border border-border/60 bg-muted/70 p-0.5"
        >
          {sections.map((s) => (
            <button
              key={s.kind}
              type="button"
              role="tab"
              aria-selected={s.kind === section.kind}
              onClick={() => setKind(s.kind)}
              className={cn(
                'cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                s.kind === section.kind
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={turnAllOn}
            className="h-7 cursor-pointer text-xs"
          >
            Hammasini yoqish
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => update(NO_RULES)}
            className="h-7 cursor-pointer text-xs"
          >
            Standart
          </Button>
        </div>
      </div>

      {silentKinds.includes(section.kind) && (
        <p className="rounded-md border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-[11.5px] text-foreground">
          “{section.label}: o‘zgarishlar” yuqorida o‘chirilgan. Xabar kelishi uchun qo‘ng‘iroqcha
          yoki Telegramni yoqing.
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ul
          key={section.kind}
          className="divide-y divide-border/50 rounded-lg border border-border bg-background"
        >
          {section.groups.map((g) => (
            <GroupRow key={g.key} group={g} rules={rules} onChange={update} />
          ))}
        </ul>
        <Preview section={section} rules={rules} />
      </div>

      <div className="flex items-center justify-end gap-2">
        {dirty && (
          <span className="text-[11px] text-muted-foreground">Saqlanmagan o‘zgarish bor</span>
        )}
        <Button
          type="button"
          size="sm"
          disabled={!dirty}
          loading={saving}
          onClick={() => onSave(draft)}
          className="cursor-pointer gap-1.5 text-xs"
        >
          <Save className="h-3.5 w-3.5" />
          Saqlash
        </Button>
      </div>
    </div>
  );
});
