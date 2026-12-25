import { useQuery } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type {
  ResponsibilityCriterion,
  ResponsibilityEntityType,
  ResponsibilityItem,
} from '@/lib/api';
import { cleanAmount, formatAmountInput } from '@/lib/formatters';
import { crimeMethodsActiveQueryOptions, crimesSelectQueryOptions } from '@/lib/reference-queries';
import {
  copyToOtherEntities,
  RESPONSIBILITY_ENTITIES,
  responsibilityKey,
  sameResponsibilities,
} from '@/lib/responsibilities';
import { cn } from '@/lib/utils';

import {
  AdminMark,
  type ChecklistOption,
  ResponsibilityChecklist,
} from './responsibility-checklist';

const QUICK_AMOUNTS = [10, 50, 100] as const;
const EMPTY_KEYS: ReadonlySet<string> = new Set();
const EMPTY_OPTIONS: ChecklistOption[] = [];
const MAX_AMOUNT = 1_000_000_000_000_000;

interface Props {
  value: readonly ResponsibilityItem[];
  onChange: (next: ResponsibilityItem[]) => void;
  /** Admin belgilagan qatorlar kaliti (hodim o'zinikini tahrirlaganda) */
  adminKeys?: ReadonlySet<string>;
}

/** Tanlangan, lekin ro'yxatda yo'q (nofaol) qiymatlar ham ko'rinib tursin */
function withMissing(
  options: readonly ChecklistOption[],
  items: readonly ResponsibilityItem[],
  field: 'crime_method_id' | 'crime_id',
): ChecklistOption[] {
  const known = new Set(options.map((o) => o.id));
  const missing = new Map<string, ChecklistOption>();
  for (const r of items) {
    const id = r[field];
    if (id && !known.has(id)) {
      missing.set(id, { id, label: r.label ?? '—', group: 'Nofaol' });
    }
  }
  return missing.size ? [...options, ...missing.values()] : [...options];
}

/** Mas'uliyat tahrirlagichi: profil, hodim oynasi va ommaviy biriktirishda bitta */
export const ResponsibilityEditor = memo(function ResponsibilityEditor({
  value,
  onChange,
  adminKeys = EMPTY_KEYS,
}: Props) {
  const [tab, setTab] = useState<ResponsibilityEntityType>('APPLICATION');
  const { data: methods, isLoading: methodsLoading } = useQuery(crimeMethodsActiveQueryOptions());
  const { data: crimes, isLoading: crimesLoading } = useQuery(crimesSelectQueryOptions());

  const methodOptions = useMemo(
    () =>
      methods?.map((m) => ({ id: m.id, label: m.name, group: m.group_name || 'Boshqa' })) ??
      EMPTY_OPTIONS,
    [methods],
  );
  const crimeOptions = useMemo(
    () =>
      crimes?.items.map((c) => ({
        id: c.id,
        label: [c.article, c.title].filter(Boolean).join(' — '),
        group: 'Moddalar',
      })) ?? EMPTY_OPTIONS,
    [crimes],
  );

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as ResponsibilityEntityType)}>
      <TabsList className="h-auto! w-full flex-wrap justify-start">
        {RESPONSIBILITY_ENTITIES.map((e) => {
          const count = value.filter((r) => r.entity_type === e.value).length;
          return (
            <TabsTrigger key={e.value} value={e.value} className="h-7 px-2.5 text-xs">
              {e.label}
              <span
                className={cn(
                  'rounded-full px-1.5 text-[10.5px] tabular-nums',
                  count ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                )}
              >
                {count}
              </span>
            </TabsTrigger>
          );
        })}
      </TabsList>
      {RESPONSIBILITY_ENTITIES.map((e) => (
        <TabsContent key={e.value} value={e.value}>
          <EntityPanel
            entity={e.value}
            value={value}
            onChange={onChange}
            adminKeys={adminKeys}
            methodOptions={methodOptions}
            crimeOptions={crimeOptions}
            loading={methodsLoading || crimesLoading}
          />
        </TabsContent>
      ))}
    </Tabs>
  );
});

function EntityPanel({
  entity,
  value,
  onChange,
  adminKeys,
  methodOptions,
  crimeOptions,
  loading,
}: Required<Props> & {
  entity: ResponsibilityEntityType;
  methodOptions: ChecklistOption[];
  crimeOptions: ChecklistOption[];
  loading: boolean;
}) {
  const own = useMemo(() => value.filter((r) => r.entity_type === entity), [value, entity]);
  const parts = useMemo(() => {
    const ids = (field: 'crime_method_id' | 'crime_id') =>
      new Set(own.map((r) => r[field]).filter((x): x is string => Boolean(x)));
    const locked = (criterion: ResponsibilityCriterion) => {
      const prefix = `${entity}|${criterion}|`;
      return new Set(
        [...adminKeys].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)),
      );
    };
    return {
      methodIds: ids('crime_method_id'),
      crimeIds: ids('crime_id'),
      lockedMethods: locked('CRIME_METHOD'),
      lockedCrimes: locked('CRIME'),
      lockedAmounts: locked('MIN_AMOUNT'),
      lockedRepeat: locked('REPEAT').size > 0,
      methods: withMissing(methodOptions, own, 'crime_method_id'),
      crimes: withMissing(crimeOptions, own, 'crime_id'),
    };
  }, [own, entity, adminKeys, methodOptions, crimeOptions]);

  const amountRow = own.find((r) => r.criterion === 'MIN_AMOUNT');
  const amount = amountRow ? Number(amountRow.min_amount) : null;
  const repeat = own.some((r) => r.criterion === 'REPEAT');

  const setIds = useCallback(
    (criterion: 'CRIME_METHOD' | 'CRIME', ids: string[], checked: boolean) => {
      const rows = ids.map((id): ResponsibilityItem => ({
        entity_type: entity,
        criterion,
        ...(criterion === 'CRIME' ? { crime_id: id } : { crime_method_id: id }),
      }));
      const keys = new Set(rows.map(responsibilityKey));
      if (!checked) return onChange(value.filter((r) => !keys.has(responsibilityKey(r))));
      const have = new Set(value.map(responsibilityKey));
      onChange([...value, ...rows.filter((r) => !have.has(responsibilityKey(r)))]);
    },
    [entity, onChange, value],
  );
  const setMethods = useCallback(
    (ids: string[], on: boolean) => setIds('CRIME_METHOD', ids, on),
    [setIds],
  );
  const setCrimes = useCallback((ids: string[], on: boolean) => setIds('CRIME', ids, on), [setIds]);

  const setSingle = (criterion: 'MIN_AMOUNT' | 'REPEAT', row: ResponsibilityItem | null) => {
    const rest = value.filter((r) => !(r.entity_type === entity && r.criterion === criterion));
    onChange(row ? [...rest, row] : rest);
  };
  const setAmount = (next: number | null) =>
    setSingle(
      'MIN_AMOUNT',
      next && next >= 1
        ? { entity_type: entity, criterion: 'MIN_AMOUNT', min_amount: Math.min(next, MAX_AMOUNT) }
        : null,
    );

  const copied = copyToOtherEntities(value, entity);
  const canCopy = own.length > 0 && !sameResponsibilities(copied, value);

  return (
    <div className="space-y-3 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11.5px] text-muted-foreground">
          Bittasi mos kelsa kifoya. Faqat biriktirilgan tumanlar ichida ishlaydi.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canCopy}
          onClick={() => onChange(copied)}
          title="Shu bo‘limdagi sozlama qolgan ikki bo‘limga ham qo‘yiladi (ulardagisi almashadi)"
          className="h-7 cursor-pointer gap-1.5 text-xs"
        >
          <Copy className="h-3 w-3" />
          Boshqa turlarga nusxalash
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <ResponsibilityChecklist
          title="Jinoyat usuli"
          options={parts.methods}
          selected={parts.methodIds}
          locked={parts.lockedMethods}
          loading={loading}
          onChange={setMethods}
        />
        <ResponsibilityChecklist
          title="Moddasi"
          options={parts.crimes}
          selected={parts.crimeIds}
          locked={parts.lockedCrimes}
          loading={loading}
          onChange={setCrimes}
        />

        <div className="space-y-2 rounded-lg border border-border/70 bg-background/60 p-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <label htmlFor={`min-amount-${entity}`}>Zarar shu summadan yuqori (so‘m)</label>
            {amount !== null && parts.lockedAmounts.has(String(amount)) && <AdminMark />}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Input
              id={`min-amount-${entity}`}
              inputMode="numeric"
              placeholder="Belgilanmagan"
              value={formatAmountInput(amount)}
              onChange={(e) => {
                const n = cleanAmount(e.target.value);
                setAmount(n === '' ? null : Math.trunc(n));
              }}
              className="h-8 w-40 text-xs tabular-nums"
            />
            {QUICK_AMOUNTS.map((mln) => {
              const on = amount === mln * 1_000_000;
              return (
                <Button
                  key={mln}
                  type="button"
                  size="sm"
                  variant={on ? 'default' : 'outline'}
                  aria-pressed={on}
                  onClick={() => setAmount(on ? null : mln * 1_000_000)}
                  className="h-8 cursor-pointer px-2 text-xs"
                >
                  {mln} mln
                </Button>
              );
            })}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border/70 bg-background/60 p-2.5">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-xs font-semibold text-foreground">
              Takroriy murojaat yoki karta
              {parts.lockedRepeat && <AdminMark />}
            </span>
            <span className="block text-[11.5px] text-muted-foreground">
              Fuqaro qayta murojaat qilgan yoki qabul qiluvchi karta boshqa yozuvda ham uchragan
            </span>
          </span>
          <Switch
            checked={repeat}
            aria-label="Takroriy murojaat yoki karta"
            onCheckedChange={(on) =>
              setSingle('REPEAT', on ? { entity_type: entity, criterion: 'REPEAT' } : null)
            }
          />
        </label>
      </div>
    </div>
  );
}
