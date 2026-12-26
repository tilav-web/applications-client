import { useQuery } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { LiveRadarBadge } from '@/components/intelligence/live-radar-badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/use-debounce';
import type { SaveWatchNotePayload, WatchRole } from '@/lib/api';
import { watchNotesApi } from '@/lib/api';
import { formatAmountInput } from '@/lib/formatters';
import { queryKeys } from '@/lib/query-keys';
import { regionsSelectQueryOptions } from '@/lib/reference-queries';
import { cn } from '@/lib/utils';
import { useWatchNotesStore } from '@/store/use-watch-notes-store';

import {
  amountFromInput,
  buildPayload,
  type DraftItem,
  newItem,
  type NoteDraft,
  removeBranch,
  toTreeRows,
} from './note-draft';
import {
  canTransfer,
  detectTraceType,
  relationLabel,
  ROLE_META,
  ROLE_ORDER,
  TRACE_TYPES,
  traceMeta,
} from './trace-types';

const FIELD = 'h-10 bg-background';
const SELECT =
  'h-10 rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring';
const fieldId = (key: string) => `watch-item-${key}`;

interface Props {
  initial: NoteDraft;
  /** Ro'yxat yonidagi yangi eslatma: bitta karta, qo'shimcha maydonlar yig'ilgan */
  isNew: boolean;
  /** Admin qo'shgan qo'shimcha iz turlari: kalit -> nom */
  labels: ReadonlyMap<string, string>;
  saving: boolean;
  onDirty: () => void;
  onCancel?: () => void;
  onSave: (payload: SaveWatchNotePayload) => void;
}

function AddMenu({
  parent,
  labels,
  onAdd: addItem,
  children,
}: {
  parent: DraftItem;
  labels: ReadonlyMap<string, string>;
  onAdd: (item: DraftItem) => void;
  children: React.ReactNode;
}) {
  const addedKey = useRef<string | null>(null);
  const onAdd = (item: DraftItem) => {
    addedKey.current = item.key;
    addItem(item);
  };
  const extra = [...labels].filter(([key]) => !TRACE_TYPES.some((t) => t.type === key));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-80 w-56 overflow-y-auto"
        onCloseAutoFocus={(e) => {
          // Menyu fokusni tugmaga qaytarmasin: hodim darhol yangi qatorga yozadi
          const input = addedKey.current && document.getElementById(fieldId(addedKey.current));
          addedKey.current = null;
          if (!input) return;
          e.preventDefault();
          input.focus();
        }}
      >
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Nima ulanadi?
        </DropdownMenuLabel>
        {canTransfer(parent.type) && (
          <>
            <DropdownMenuItem onClick={() => onAdd(transferItem(parent, 'TRANSFER_OUT'))}>
              <ArrowUpRight /> Pul o‘tgan
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onAdd(transferItem(parent, 'TRANSFER_IN'))}>
              <ArrowDownLeft /> Pul kelgan
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {TRACE_TYPES.map(({ type, icon: Icon }) => (
          <DropdownMenuItem key={type} onClick={() => onAdd(newItem(parent.key, type))}>
            <Icon /> {relationLabel({ type, relation: 'LINK' }, parent.type)}
          </DropdownMenuItem>
        ))}
        {extra.map(([type, label]) => (
          <DropdownMenuItem key={type} onClick={() => onAdd(newItem(parent.key, type))}>
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function transferItem(parent: DraftItem, relation: 'TRANSFER_OUT' | 'TRANSFER_IN'): DraftItem {
  return newItem(parent.key, parent.type === 'phone_number' ? 'card_number' : parent.type, {
    relation,
  });
}

function RoleMenu({
  role,
  onChange,
}: {
  role: WatchRole | null;
  onChange: (role: WatchRole | null) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            'cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
            role ? ROLE_META[role].className : 'border-dashed border-border text-muted-foreground',
          )}
        >
          {role ? ROLE_META[role].label : 'Kimligi?'}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {ROLE_ORDER.map((r) => (
          <DropdownMenuItem key={r} onClick={() => onChange(r)}>
            {ROLE_META[r].label}
          </DropdownMenuItem>
        ))}
        {role && <DropdownMenuItem onClick={() => onChange(null)}>Noma’lum</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Shu iz boshqa eslatmada bo'lsa, ikkinchisini yozishdan oldin ko'rsatiladi */
function AlreadyNoted({ value }: { value: string }) {
  const open = useWatchNotesStore((s) => s.open);
  const search = useDebounce(value.trim(), 400);
  const params = { search, limit: 1 };
  const { data } = useQuery({
    queryKey: queryKeys.watchNotes.list(params),
    queryFn: () => watchNotesApi.list(params),
    enabled: search.length >= 5,
    staleTime: 30_000,
  });
  const note = data?.items[0];
  if (!note || search.length < 5) return null;
  return (
    <p className="text-xs text-warning">
      Bu iz eslatmada bor: “{note.reason.slice(0, 80)}”{' '}
      <button
        type="button"
        className="cursor-pointer font-semibold underline underline-offset-2"
        onClick={() => open(note.id)}
      >
        Ochish
      </button>
    </p>
  );
}

function Section({
  title,
  hint,
  plain,
  children,
}: {
  title: string;
  hint?: string;
  plain: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        plain ? 'space-y-2 px-4' : 'space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5',
      )}
    >
      <div>
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export function WatchNoteEditor({
  initial,
  isNew,
  labels,
  saving,
  onDirty,
  onCancel,
  onSave,
}: Props) {
  const [draft, setDraft] = useState(initial);
  // Tur qo'lda tanlangach, keyingi yozishda o'zicha almashmaydi
  const [typeLocked, setTypeLocked] = useState(!isNew);
  const [added, setAdded] = useState<string | null>(null);
  const [more, setMore] = useState(!isNew);
  const { data: regions } = useQuery(regionsSelectQueryOptions());

  const change = (patch: Partial<NoteDraft>) => {
    onDirty();
    setDraft((d) => ({ ...d, ...patch }));
  };
  const patchItem = (key: string, patch: Partial<DraftItem>) => {
    onDirty();
    setDraft((d) => ({
      ...d,
      items: d.items.map((i) => (i.key === key ? { ...i, ...patch } : i)),
    }));
  };
  const add = (item: DraftItem) => {
    onDirty();
    setAdded(item.key);
    setDraft((d) => ({ ...d, items: [...d.items, item] }));
  };

  const root = draft.items[0];
  const rows = toTreeRows(
    draft.items,
    (i) => i.key,
    (i) => i.parent,
  ).slice(1);

  const submit = () => {
    const res = buildPayload(draft);
    if ('error' in res) toast.error(res.error);
    else onSave(res.payload);
  };

  return (
    <form
      aria-label={isNew ? 'Yangi eslatma' : 'Eslatmani tahrirlash'}
      className={
        isNew
          ? 'space-y-4 overflow-y-auto rounded-xl border border-border bg-card pt-4 lg:max-h-[calc(100dvh-6.5rem)]'
          : 'space-y-4'
      }
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {isNew && <h2 className="px-4 text-base font-bold text-foreground">Yangi eslatma</h2>}
      <Section
        plain={isNew}
        title="Iz"
        hint={isNew ? undefined : 'Karta, telefon, Telegram, sayt yoki boshqa ma’lumot'}
      >
        <div className="space-y-1.5">
          <div className={cn('flex gap-2', isNew && 'flex-col')}>
            <select
              aria-label="Iz turi"
              value={root.type}
              onChange={(e) => {
                setTypeLocked(true);
                patchItem(root.key, { type: e.target.value });
              }}
              className={cn(SELECT, !isNew && 'w-32 shrink-0 sm:w-48')}
            >
              {TRACE_TYPES.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
              {[...labels]
                .filter(([key]) => !TRACE_TYPES.some((t) => t.type === key))
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
            <Input
              autoFocus={!root.value}
              value={root.value}
              aria-label="Iz qiymati"
              placeholder="Karta, telefon, @nik, ism..."
              className={cn(FIELD, 'font-semibold')}
              onChange={(e) => {
                const value = e.target.value;
                patchItem(root.key, {
                  value,
                  ...(!typeLocked && value.trim() ? { type: detectTraceType(value) } : {}),
                });
              }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            <LiveRadarBadge type={root.type} value={root.value} watch={false} />
            {isNew && <AlreadyNoted value={root.value} />}
          </div>
        </div>

        <p className={cn('text-xs font-medium text-foreground', isNew && 'pt-2')}>
          Kimga tegishli?
        </p>
        <div
          role="radiogroup"
          aria-label="Kimga tegishli"
          className={isNew ? 'grid grid-cols-2 gap-1.5' : 'flex flex-wrap gap-1.5'}
        >
          {ROLE_ORDER.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={root.role === r}
              onClick={() => patchItem(root.key, { role: r })}
              className={cn(
                'cursor-pointer rounded-lg border px-3 py-2 text-sm font-medium transition-colors',
                root.role === r
                  ? ROLE_META[r].className
                  : 'border-border text-muted-foreground hover:text-foreground',
              )}
            >
              {ROLE_META[r].label}
            </button>
          ))}
        </div>
      </Section>

      <Section
        plain={isNew}
        title="Nega saqlayapsiz?"
        hint="Keyin ariza kelganda shu matn ko‘rsatiladi"
      >
        <textarea
          autoFocus={Boolean(root.value)}
          rows={isNew ? 3 : 5}
          aria-label="Nega saqlayapsiz?"
          maxLength={4000}
          value={draft.reason}
          onChange={(e) => change({ reason: e.target.value })}
          placeholder="Masalan: avto savdosi e’lonida oldindan pul so‘radi"
          className="w-full resize-y rounded-lg border border-input bg-background px-2.5 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
      </Section>

      {!more && (
        <div className="px-4">
          <Button type="button" variant="outline" className="w-full" onClick={() => setMore(true)}>
            <Plus /> Egasi, telefoni, viloyat va boshqalar
          </Button>
        </div>
      )}
      {more && (
        <>
          <Section
            plain={isNew}
            title="Unga ulangan ma’lumotlar"
            hint="Egasi, telefoni, Telegrami, pul o‘tgan kartalar. Bittasi mos kelsa ham ogohlantiradi."
          >
            {rows.length > 0 && (
              <ul className="space-y-3">
                {rows.map(({ item, depth, parentType }) => {
                  const meta = traceMeta(item.type, labels.get(item.type));
                  const label = relationLabel(item, parentType, labels.get(item.type));
                  return (
                    <li
                      key={item.key}
                      className="space-y-1"
                      style={{ paddingLeft: Math.min(depth - 1, 4) * 20 }}
                    >
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <meta.icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>{label}</span>
                        <LiveRadarBadge type={item.type} value={item.value} watch={false} />
                        <span className="ml-auto flex items-center gap-1">
                          <RoleMenu
                            role={item.role}
                            onChange={(role) => patchItem(item.key, { role })}
                          />
                          <AddMenu parent={item} labels={labels} onAdd={add}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              aria-label={`${label}: iz ulash`}
                              title="Shunga iz ulash"
                            >
                              <Plus />
                            </Button>
                          </AddMenu>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`${label}: olib tashlash`}
                            title="Olib tashlash"
                            onClick={() => change({ items: removeBranch(draft.items, item.key) })}
                          >
                            <X />
                          </Button>
                        </span>
                      </div>
                      <Input
                        id={fieldId(item.key)}
                        autoFocus={added === item.key}
                        value={item.value}
                        aria-label={label}
                        placeholder={meta.placeholder}
                        className={FIELD}
                        onChange={(e) => patchItem(item.key, { value: e.target.value })}
                      />
                      {item.relation !== 'LINK' && (
                        <div
                          className={cn(
                            'grid grid-cols-[1fr_auto] gap-2',
                            !isNew && 'sm:grid-cols-[1fr_auto_auto]',
                          )}
                        >
                          <Input
                            value={formatAmountInput(item.amount)}
                            inputMode="decimal"
                            aria-label="Summa"
                            placeholder="Summa"
                            className={FIELD}
                            onChange={(e) =>
                              patchItem(item.key, { amount: amountFromInput(e.target.value) })
                            }
                          />
                          <select
                            aria-label="Valyuta"
                            value={item.currency}
                            onChange={(e) => patchItem(item.key, { currency: e.target.value })}
                            className={SELECT}
                          >
                            {['UZS', 'USD', 'EUR', 'RUB', 'USDT'].map((c) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                          <Input
                            type="date"
                            value={item.date}
                            aria-label="O‘tkazma sanasi"
                            className={cn(FIELD, 'col-span-2', !isNew && 'sm:col-span-1')}
                            onChange={(e) => patchItem(item.key, { date: e.target.value })}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex flex-wrap gap-1.5">
              {['person', 'phone_number', 'telegram_username']
                .filter((t) => t !== root.type)
                .map((t) => (
                  <Button
                    key={t}
                    type="button"
                    variant="outline"
                    onClick={() => add(newItem(root.key, t))}
                  >
                    <Plus /> {relationLabel({ type: t, relation: 'LINK' }, root.type)}
                  </Button>
                ))}
              {canTransfer(root.type) && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => add(transferItem(root, 'TRANSFER_OUT'))}
                >
                  <Plus /> O‘tkazma
                </Button>
              )}
              <AddMenu parent={root} labels={labels} onAdd={add}>
                <Button type="button" variant="outline">
                  <Plus /> Boshqa
                </Button>
              </AddMenu>
            </div>
          </Section>

          <Section
            plain={isNew}
            title="Qayerda ro‘yxatga olingan?"
            hint="Bilmasangiz, bo‘sh qoldiring"
          >
            <div className={cn('grid grid-cols-1 gap-3', !isNew && 'sm:grid-cols-2')}>
              <select
                aria-label="Qayerda ro‘yxatga olingan"
                value={draft.region_id ?? ''}
                onChange={(e) => change({ region_id: e.target.value || null })}
                className={SELECT}
              >
                <option value="">Viloyat tanlanmagan</option>
                {regions?.items.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <Input
                value={draft.case_number}
                maxLength={100}
                aria-label="Ish raqami"
                placeholder="Ish raqami"
                className={FIELD}
                onChange={(e) => change({ case_number: e.target.value })}
              />
            </div>
          </Section>
        </>
      )}

      <div
        className={cn(
          'sticky bottom-0 z-10 flex justify-end gap-2 border-border bg-card',
          isNew ? 'border-t px-4 py-3' : 'rounded-xl border p-3 pr-20 shadow-lg',
        )}
      >
        {!isNew && (
          <Button type="button" variant="ghost" size="lg" onClick={onCancel}>
            Bekor qilish
          </Button>
        )}
        <Button type="submit" size="lg" className={cn(isNew && 'w-full')} loading={saving}>
          Saqlash
        </Button>
      </div>
    </form>
  );
}
