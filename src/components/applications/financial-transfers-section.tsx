import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CornerDownRight,
  CreditCard,
  GitBranch,
  MoreHorizontal,
  Phone,
  Plus,
  ShieldAlert,
  Trash2,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { memo, type RefObject, useCallback, useMemo, useState } from 'react';

import {
  type CitizenEditorValue,
  citizenToEditorValue,
} from '@/components/cards/citizen-inline-editor';
import { LiveRadarBadge } from '@/components/intelligence/live-radar-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { isMaskedCardInput, MASKED_CARD_HINT } from '@/lib/card-number';
import { formatAmountInput, formatAmountWords, formatCardNumberDisplay } from '@/lib/formatters';
import type {
  Bank,
  Card,
  CardPhoneLinkType,
  District,
  PaymentProvider,
  TransferDestinationType,
} from '@/types/models';

import { sumTransferAmountsByCurrency } from './application-form.helpers';
import type { FinancialTransferEntry } from './application-form.types';
import { TerminalMerchantLookupHint } from './terminal-merchant-lookup-hint';
import {
  appendReceiverParty,
  appendTransactionLikeLast,
  appendTransitFromReceiver,
  appendVictimParty,
  buildTransferParties,
  collectPartyRemovalIds,
  countRowsAffectedByRemoval,
  NEW_RECEIVER_OPTION,
  NEW_VICTIM_OPTION,
  patchReceiverParty,
  patchVictimParty,
  removeTransfersWithReparent,
  setTransferReceiver,
  setTransferSender,
  type TransferParty,
  type TransferPartySide,
} from './transfer-parties';
import {
  getOwnerSummaryLabel,
  isOwnerValueFilled,
  TransferPartyOwnerDialog,
} from './transfer-party-owner-dialog';

function cleanDigits(val?: string | null): string {
  return (val || '').replace(/\D/g, '');
}

function getPrimaryCardPhoneLink(card?: Card | null) {
  const phones = card?.card_phones;
  if (!phones || phones.length === 0) return null;
  return phones.find((cp) => cp.is_active) || phones[0] || null;
}

function OwnerTriggerButton({
  filled,
  title,
  onClick,
}: {
  filled: boolean;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`relative h-9 w-9 shrink-0 rounded-md border flex items-center justify-center font-extrabold text-sm transition-all cursor-pointer shadow-2xs ${
        filled
          ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
          : 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 hover:border-amber-500'
      }`}
    >
      <span className="leading-none font-mono font-black text-base">!</span>
      {filled && (
        <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-background" />
      )}
    </button>
  );
}

const DESTINATION_CHANNEL_OPTIONS: Array<{
  type: TransferDestinationType;
  label: string;
  platformLabel: string;
  platformPlaceholder: string;
  valueLabel: string;
  valuePlaceholder: string;
  radarType: string;
  presets: string[];
}> = [
  {
    type: 'CARD',
    label: 'Plastik karta',
    platformLabel: '',
    platformPlaceholder: '',
    valueLabel: 'Karta raqami (16 talik yoki yashirin) *',
    valuePlaceholder: '9860 0000 0000 0000',
    radarType: 'card_number',
    presets: [],
  },
  {
    type: 'CRYPTO',
    label: 'Kripto / Birja',
    platformLabel: 'Birja / Tarmoq',
    platformPlaceholder: 'Binance, Bybit, OKX, USDT TRC-20...',
    valueLabel: 'Birja UID yoki Kripto-hamyon *',
    valuePlaceholder: 'UID 48291034 yoki TR7NHq...',
    radarType: 'crypto_wallet',
    presets: ['Binance', 'Bybit', 'OKX', 'USDT TRC-20', 'TON'],
  },
  {
    type: 'PLATFORM',
    label: 'Onlayn Servis',
    platformLabel: 'Platforma / Servis',
    platformPlaceholder: 'TikTok, Telegram, 1xBet, Steam...',
    valueLabel: 'Profil / Akkaunt ID yoki @username *',
    valuePlaceholder: '@user_profile yoki ID 9912045',
    radarType: 'online_platform',
    presets: ['1xBet', 'TikTok', 'Telegram', 'Steam', 'OLX'],
  },
  {
    type: 'BANK_ACCOUNT',
    label: 'Hisob raqam',
    platformLabel: 'Bank nomi / MFO',
    platformPlaceholder: 'Kapitalbank, Ipak Yo‘li, NBU...',
    valueLabel: '20 xonali bank hisob raqami *',
    valuePlaceholder: '20208000...',
    radarType: 'bank_account',
    presets: ['Kapitalbank', 'Ipak Yo‘li', 'Hamkorbank', 'NBU'],
  },
  {
    type: 'CASH',
    label: 'Naqd / ATM',
    platformLabel: 'Naqdlashtirish joyi',
    platformPlaceholder: 'Bankomat (ATM), Bank kassasi...',
    valueLabel: 'ATM ID yoki manzil',
    valuePlaceholder: 'ATM #402, Qarshi sh...',
    radarType: 'other_info',
    presets: ['Bankomat (ATM)', 'Bank kassasi', 'Valyuta ayirboshlash'],
  },
];

const CARD_SIDE_FIELDS = {
  victim: {
    id: 'victimCardId',
    number: 'victimCardNumber',
    fullName: 'victimCardFullName',
    bank: 'victimBankName',
    owner: 'victimCardOwner',
    phone: 'victimCardPhone',
    phoneLinkType: 'victimCardPhoneLinkType',
    phoneOwner: 'victimCardPhoneOwner',
  },
  receiver: {
    id: 'receiverCardId',
    number: 'receiverCardNumber',
    fullName: 'receiverCardFullName',
    bank: 'receiverBankName',
    owner: 'receiverCardOwner',
    phone: 'receiverCardPhone',
    phoneLinkType: 'receiverCardPhoneLinkType',
    phoneOwner: 'receiverCardPhoneOwner',
  },
} as const satisfies Record<TransferPartySide, Record<string, keyof FinancialTransferEntry>>;

function readCardSide(entry: FinancialTransferEntry, side: TransferPartySide) {
  const f = CARD_SIDE_FIELDS[side];
  return {
    id: (entry[f.id] as string | null) || null,
    number: (entry[f.number] as string) || '',
    fullName: (entry[f.fullName] as string) || '',
    bank: (entry[f.bank] as string) || '',
    owner: (entry[f.owner] as CitizenEditorValue | null | undefined) ?? null,
    phone: (entry[f.phone] as string | undefined) || '',
    phoneLinkType: (entry[f.phoneLinkType] as CardPhoneLinkType | undefined) || 'SMS_INFORMING',
    phoneOwner: (entry[f.phoneOwner] as CitizenEditorValue | null | undefined) ?? null,
  };
}

function cardSidePatch(
  side: TransferPartySide,
  values: Partial<Record<keyof (typeof CARD_SIDE_FIELDS)['victim'], unknown>>,
): Partial<FinancialTransferEntry> {
  const f = CARD_SIDE_FIELDS[side];
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    patch[f[k as keyof typeof f]] = v;
  }
  return patch as Partial<FinancialTransferEntry>;
}

function cardPatchFromDbCard(side: TransferPartySide, c: Card): Partial<FinancialTransferEntry> {
  const primaryPhone = getPrimaryCardPhoneLink(c);
  return cardSidePatch(side, {
    id: c.id,
    number: formatCardNumberDisplay(c.card_number || c.masked_number),
    fullName: c.full_name || '',
    bank: c.bank?.name || '',
    owner: c.citizen ? citizenToEditorValue(c.citizen) : null,
    phone: primaryPhone?.phone?.phone_number || '',
    phoneLinkType: primaryPhone?.link_type || 'SMS_INFORMING',
    phoneOwner: primaryPhone?.phone?.citizen
      ? citizenToEditorValue(primaryPhone.phone.citizen)
      : null,
  });
}

function formatTotals(
  entries: ReadonlyArray<Pick<FinancialTransferEntry, 'amount' | 'currency'>>,
  fallbackCurrency = 'UZS',
): string {
  const totals = sumTransferAmountsByCurrency(entries);
  if (totals.length === 0) return `0 ${fallbackCurrency}`;
  return totals.map((t) => `${formatAmountInput(String(t.total))} ${t.currency}`).join(' + ');
}

function shortCardLabel(cardNumber: string): string {
  const digits = cleanDigits(cardNumber);
  if (!digits) return 'karta kiritilmagan';
  if (digits.length < 16) return `${formatCardNumberDisplay(digits)}… (to‘liq emas)`;
  return `•••• ${digits.slice(-4)}`;
}

function shortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  return parts.length > 1 ? `${parts[0]} ${parts[1].charAt(0)}.` : parts[0];
}

/** Ro'yxat (select) va panel sarlavhasi uchun tomonning qisqa tavsifi. */
function partyCaption(party: TransferParty): string {
  const e = party.leadEntry;
  if (party.side === 'victim') {
    const name = shortName(e.victimCardFullName);
    return `${party.label} · ${shortCardLabel(e.victimCardNumber)}${name ? ` · ${name}` : ''}`;
  }
  const type = e.destinationType || 'CARD';
  if (type === 'CARD') {
    const name = shortName(e.receiverCardFullName);
    return `${party.label} · ${shortCardLabel(e.receiverCardNumber)}${name ? ` · ${name}` : ''}`;
  }
  const channel = DESTINATION_CHANNEL_OPTIONS.find((o) => o.type === type);
  const value = (e.destinationValue || '').trim() || (e.destinationPlatform || '').trim();
  return `${party.label} · ${channel?.label || type}${value ? `: ${value}` : ' (kiritilmagan)'}`;
}

export type ActiveTransferPopover = {
  index: number;
  type: 'victimCard' | 'receiverCard';
} | null;

interface PartyOption {
  value: string;
  label: string;
  group: 'victim' | 'transit' | 'receiver';
}

const EMPTY_PARTY_OPTIONS: PartyOption[] = [];

type OwnerDialogState = {
  index: number;
  side: TransferPartySide;
  mode: 'card-owner' | 'phone-owner';
  clientIds: string[];
} | null;

type PendingRemoval = {
  clientIds: string[];
  title: string;
  description: string;
} | null;

interface FinancialTransfersSectionProps {
  excludeAppId?: string;
  hasFinancialLoss: boolean;
  setHasFinancialLoss: (val: boolean) => void;
  transferContainerRef: RefObject<HTMLDivElement | null>;
  financialTransfers: FinancialTransferEntry[];
  activeTransferPopover: ActiveTransferPopover;
  setActiveTransferPopover: (val: ActiveTransferPopover) => void;
  filteredVictimCards: Card[];
  filteredReceiverCards: Card[];
  allBanks: Bank[];
  allProviders: PaymentProvider[];
  allDistricts?: District[];
  applicantOwnerPreset?: CitizenEditorValue | null;
  /** Bitta qatorning o'tkazma maydonlarini (summa, sana, ID…) yangilaydi. */
  onUpdateTransferEntry: (index: number, patch: Partial<FinancialTransferEntry>) => void;
  /** Butun ro'yxat ustida sof (pure) amal bajaradi. */
  onMutateTransfers: (
    updater: (prev: FinancialTransferEntry[]) => FinancialTransferEntry[],
  ) => void;
  /** Arizachining F.I.SH. sini berilgan qatorlardagi jabrlanuvchi kartasiga nusxalaydi. */
  onFillApplicantName: (indices: number[]) => void;
}

/* ------------------------------------------------------------------ */
/* Tranzaksiyalar jadvali qatori                                       */
/* ------------------------------------------------------------------ */

interface TransactionRowProps {
  entry: FinancialTransferEntry;
  index: number;
  fromKey: string;
  toKey: string;
  fromOptions: PartyOption[];
  toOptions: PartyOption[];
  expanded: boolean;
  canDelete: boolean;
  removeCount: number;
  allProviders: PaymentProvider[];
  excludeAppId?: string;
  onUpdate: (index: number, patch: Partial<FinancialTransferEntry>) => void;
  onSetSender: (clientId: string, key: string) => void;
  onSetReceiver: (clientId: string, key: string) => void;
  onToggleExpand: (clientId: string) => void;
  onRemove: (clientId: string, removeCount: number) => void;
}

const selectClass =
  'h-8 w-full rounded-md border border-input bg-background px-2 text-[11.5px] font-semibold shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer';

const TransactionRow = memo(function TransactionRow({
  entry,
  index,
  fromKey,
  toKey,
  fromOptions,
  toOptions,
  expanded,
  canDelete,
  removeCount,
  allProviders,
  excludeAppId,
  onUpdate,
  onSetSender,
  onSetReceiver,
  onToggleExpand,
  onRemove,
}: TransactionRowProps) {
  const isTransit = Boolean(entry.isTransit);
  const senderDigits = cleanDigits(entry.victimCardNumber);
  const receiverDigits = cleanDigits(entry.receiverCardNumber);
  const isSameCardError =
    (entry.destinationType || 'CARD') === 'CARD' &&
    senderDigits.length >= 8 &&
    senderDigits === receiverDigits;
  const hasDetails = Boolean(
    entry.providerName?.trim() || entry.terminalId?.trim() || entry.merchantId?.trim(),
  );

  // Pul o'zidan o'ziga o'tolmaydi: "Kimdan" ro'yxatidan shu qatorning qabul qiluvchisini olib tashlaymiz.
  const rowFromOptions = fromOptions.filter((o) => o.value !== toKey);
  const fromKnown = rowFromOptions.some((o) => o.value === fromKey);
  const victimOpts = rowFromOptions.filter((o) => o.group === 'victim');
  const transitOpts = rowFromOptions.filter((o) => o.group === 'transit');

  return (
    <>
      <tr
        className={`border-t border-border/50 align-top ${
          isSameCardError
            ? 'bg-red-500/[0.06]'
            : isTransit
              ? 'bg-amber-500/[0.05]'
              : 'hover:bg-muted/20'
        }`}
      >
        <td className="px-2 py-1.5 text-center">
          <span
            title={isTransit ? 'Tranzit: zararga qo‘shilmaydi' : 'Birlamchi zarar'}
            className={`inline-flex h-6 min-w-6 px-1 items-center justify-center gap-0.5 rounded-md text-[11px] font-mono font-bold ${
              isTransit
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                : 'bg-primary/10 text-primary'
            }`}
          >
            {isTransit && <GitBranch className="h-3 w-3" />}
            {index + 1}
          </span>
        </td>
        <td className="px-1.5 py-1.5">
          <select
            aria-label="Kimdan"
            value={fromKnown ? fromKey : ''}
            onChange={(e) => onSetSender(entry.clientId, e.target.value)}
            className={`${selectClass} ${isTransit ? 'text-amber-700 dark:text-amber-300' : 'text-primary'}`}
          >
            {!fromKnown && (
              <option value="" disabled>
                {isTransit
                  ? `Bog‘lanmagan tranzit: ${shortCardLabel(entry.victimCardNumber)}`
                  : '— tanlang —'}
              </option>
            )}
            <optgroup label="Jabrlanuvchi kartalari">
              {victimOpts.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
              <option value={NEW_VICTIM_OPTION}>+ Yangi jabrlanuvchi kartasi</option>
            </optgroup>
            {transitOpts.length > 0 && (
              <optgroup label="Tranzit (firibgar kartasidan)">
                {transitOpts.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </td>
        <td className="px-0.5 py-1.5 text-center">
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground mt-2 mx-auto" />
        </td>
        <td className="px-1.5 py-1.5">
          <select
            aria-label="Kimga"
            value={toKey}
            onChange={(e) => onSetReceiver(entry.clientId, e.target.value)}
            className={`${selectClass} text-rose-600 dark:text-rose-400`}
          >
            {toOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
            <option value={NEW_RECEIVER_OPTION}>+ Yangi qabul qiluvchi</option>
          </select>
        </td>
        <td className="px-1.5 py-1.5">
          <div className="flex items-center gap-1">
            <Input
              type="text"
              inputMode="numeric"
              placeholder="1 000 000"
              aria-label="Summa"
              value={formatAmountInput(entry.amount)}
              onChange={(e) => onUpdate(index, { amount: formatAmountInput(e.target.value) })}
              className="h-8 min-w-0 flex-1 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-background"
            />
            <select
              aria-label="Valyuta"
              value={entry.currency}
              onChange={(e) => onUpdate(index, { currency: e.target.value })}
              className="h-8 w-[62px] shrink-0 rounded-md border border-input bg-background px-1 text-[11px] font-mono font-bold"
            >
              <option value="UZS">UZS</option>
              <option value="USD">USD</option>
              <option value="RUB">RUB</option>
            </select>
          </div>
        </td>
        <td className="px-1.5 py-1.5">
          <Input
            type="date"
            aria-label="Sana"
            value={entry.transferDate}
            onChange={(e) => {
              const newDate = e.target.value;
              onUpdate(index, {
                transferDate: newDate,
                transferTime: newDate ? entry.transferTime : '',
              });
            }}
            className="h-8 text-xs bg-background"
          />
        </td>
        <td className="px-1.5 py-1.5">
          <Input
            type="time"
            aria-label="Vaqt"
            value={entry.transferTime}
            disabled={!entry.transferDate}
            title={!entry.transferDate ? 'Avval sanani kiriting' : undefined}
            onChange={(e) => onUpdate(index, { transferTime: e.target.value })}
            className="h-8 text-xs bg-background disabled:opacity-50"
          />
        </td>
        <td className="px-1.5 py-1.5">
          <Input
            placeholder="Chek / ID"
            aria-label="Tranzaksiya ID"
            value={entry.transactionId || ''}
            onChange={(e) => onUpdate(index, { transactionId: e.target.value })}
            className="h-8 text-xs font-mono bg-background"
          />
        </td>
        <td className="px-1 py-1.5 text-center">
          <button
            type="button"
            onClick={() => onToggleExpand(entry.clientId)}
            aria-expanded={expanded}
            title="Provayder, Terminal ID va Merchant ID"
            className={`relative inline-flex h-8 w-8 items-center justify-center rounded-md border cursor-pointer transition-colors ${
              expanded
                ? 'border-primary/50 bg-primary/10 text-primary'
                : 'border-border text-muted-foreground hover:text-foreground hover:bg-muted/40'
            }`}
          >
            <MoreHorizontal className="h-4 w-4" />
            {hasDetails && (
              <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-background" />
            )}
          </button>
        </td>
        <td className="px-1 py-1.5 text-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!canDelete}
            onClick={() => onRemove(entry.clientId, removeCount)}
            title={
              removeCount > 1
                ? `O‘chirish (bu o‘tkazmadan keyingi ${removeCount - 1} ta tranzit qator ham o‘chadi)`
                : 'Tranzaksiyani o‘chirish'
            }
            className="h-8 w-8 p-0 text-red-400 hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </td>
      </tr>
      {(expanded || isSameCardError || entry.amount) && (
        <tr className={isTransit ? 'bg-amber-500/[0.05]' : undefined}>
          <td />
          <td colSpan={9} className="px-1.5 pb-2 pt-0">
            {isSameCardError && (
              <div className="mb-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-600 dark:text-red-400 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Jo‘natuvchi va qabul qiluvchi karta raqami bir xil bo‘lishi mumkin emas.
              </div>
            )}
            {entry.amount && !expanded && (
              <div className="text-[10.5px] font-medium text-emerald-700/80 dark:text-emerald-400/80 pl-0.5">
                {formatAmountWords(entry.amount, entry.currency)}
              </div>
            )}
            {expanded && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-semibold text-muted-foreground">
                    To‘lov provayderi / ilova
                  </label>
                  <select
                    value={entry.providerName || ''}
                    onChange={(e) => {
                      const pName = e.target.value;
                      const found = allProviders.find(
                        (p) => p.name?.toUpperCase() === pName.toUpperCase(),
                      );
                      onUpdate(index, { providerName: pName, providerId: found?.id || null });
                    }}
                    className={`${selectClass} uppercase`}
                  >
                    <option value="">-- PROVAYDERNI TANLANG --</option>
                    {allProviders.map((p) => (
                      <option key={p.id} value={p.name || ''}>
                        {p.name?.toUpperCase()}
                      </option>
                    ))}
                    {entry.providerName &&
                      !allProviders.some(
                        (p) =>
                          p.name?.trim().toUpperCase() === entry.providerName?.trim().toUpperCase(),
                      ) && (
                        <option value={entry.providerName}>
                          {entry.providerName.toUpperCase()}
                        </option>
                      )}
                  </select>
                  {entry.amount && (
                    <div className="text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 pt-0.5">
                      {formatAmountWords(entry.amount, entry.currency)}
                    </div>
                  )}
                </div>
                <div className="space-y-1">
                  <label className="text-[10.5px] font-semibold text-muted-foreground">
                    Terminal ID
                  </label>
                  <Input
                    placeholder="Masalan: 92902927"
                    value={entry.terminalId || ''}
                    onChange={(e) => onUpdate(index, { terminalId: e.target.value })}
                    className="h-8 text-xs font-mono bg-background"
                  />
                  <TerminalMerchantLookupHint
                    kind="terminal"
                    value={entry.terminalId || ''}
                    excludeAppId={excludeAppId}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10.5px] font-semibold text-muted-foreground">
                    Merchant ID
                  </label>
                  <Input
                    placeholder="Masalan: 90510021914"
                    value={entry.merchantId || ''}
                    onChange={(e) => onUpdate(index, { merchantId: e.target.value })}
                    className="h-8 text-xs font-mono bg-background"
                  />
                  <TerminalMerchantLookupHint
                    kind="merchant"
                    value={entry.merchantId || ''}
                    excludeAppId={excludeAppId}
                  />
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
});

/* ------------------------------------------------------------------ */
/* Asosiy bo'lim                                                       */
/* ------------------------------------------------------------------ */

export const FinancialTransfersSection = memo(function FinancialTransfersSection({
  excludeAppId,
  hasFinancialLoss,
  setHasFinancialLoss,
  transferContainerRef,
  financialTransfers,
  activeTransferPopover,
  setActiveTransferPopover,
  filteredVictimCards,
  filteredReceiverCards,
  allBanks,
  allProviders,
  allDistricts,
  applicantOwnerPreset,
  onUpdateTransferEntry,
  onMutateTransfers,
  onFillApplicantName,
}: FinancialTransfersSectionProps) {
  const [ownerDialogState, setOwnerDialogState] = useState<OwnerDialogState>(null);
  const [expandedRowIds, setExpandedRowIds] = useState<Set<string>>(() => new Set());
  const [pendingRemoval, setPendingRemoval] = useState<PendingRemoval>(null);

  const model = useMemo(() => buildTransferParties(financialTransfers), [financialTransfers]);

  const activeDialogEntry =
    ownerDialogState !== null ? financialTransfers[ownerDialogState.index] || null : null;

  /* --- Jadval ro'yxatlari: matni o'zgarmasa, massiv referensi ham o'zgarmaydi (memo qatorlar uchun) --- */
  const fromOptionsSig = JSON.stringify([
    ...model.victims.map((p) => ({ value: p.key, label: partyCaption(p), group: 'victim' })),
    ...model.receivers
      .filter((p) => (p.leadEntry.destinationType || 'CARD') === 'CARD')
      .map((p) => ({ value: p.key, label: partyCaption(p), group: 'transit' })),
  ]);
  const toOptionsSig = JSON.stringify(
    model.receivers.map((p) => ({ value: p.key, label: partyCaption(p), group: 'receiver' })),
  );
  const fromOptions = useMemo<PartyOption[]>(
    () => (fromOptionsSig ? JSON.parse(fromOptionsSig) : EMPTY_PARTY_OPTIONS),
    [fromOptionsSig],
  );
  const toOptions = useMemo<PartyOption[]>(
    () => (toOptionsSig ? JSON.parse(toOptionsSig) : EMPTY_PARTY_OPTIONS),
    [toOptionsSig],
  );

  /* Faqat tranzit bolasi bor qatorlar uchun o'chirish ta'sirini oldindan sanaymiz. */
  const removeCounts = useMemo(() => {
    const parents = new Set(
      financialTransfers
        .filter((e) => e.isTransit && e.parentClientId)
        .map((e) => e.parentClientId),
    );
    const counts = new Map<string, number>();
    for (const entry of financialTransfers) {
      if (parents.has(entry.clientId)) {
        counts.set(
          entry.clientId,
          countRowsAffectedByRemoval(financialTransfers, [entry.clientId]),
        );
      }
    }
    return counts;
  }, [financialTransfers]);

  const primaryRows = useMemo(
    () => financialTransfers.filter((e) => !e.isTransit),
    [financialTransfers],
  );
  const transitRows = useMemo(
    () => financialTransfers.filter((e) => e.isTransit),
    [financialTransfers],
  );

  /* --- Barqaror handlerlar --- */
  const handleSetSender = useCallback(
    (clientId: string, key: string) =>
      onMutateTransfers((prev) => setTransferSender(prev, clientId, key)),
    [onMutateTransfers],
  );
  const handleSetReceiver = useCallback(
    (clientId: string, key: string) =>
      onMutateTransfers((prev) => setTransferReceiver(prev, clientId, key)),
    [onMutateTransfers],
  );
  const handleToggleExpand = useCallback((clientId: string) => {
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(clientId)) next.delete(clientId);
      else next.add(clientId);
      return next;
    });
  }, []);
  const handleRemoveRow = useCallback(
    (clientId: string, removeCount: number) => {
      if (removeCount > 1) {
        setPendingRemoval({
          clientIds: [clientId],
          title: 'Tranzaksiyani o‘chirish',
          description: `Bu o‘tkazmadan keyingi tranzit qatorlarni bog‘laydigan boshqa o‘tkazma yo‘q. Jami ${removeCount} ta qator o‘chiriladi.`,
        });
        return;
      }
      onMutateTransfers((prev) => removeTransfersWithReparent(prev, [clientId]));
    },
    [onMutateTransfers],
  );

  const patchParty = (party: TransferParty, patch: Partial<FinancialTransferEntry>) => {
    onMutateTransfers((prev) =>
      party.side === 'victim'
        ? patchVictimParty(prev, party.clientIds, patch)
        : patchReceiverParty(prev, party.clientIds, patch),
    );
  };

  const requestPartyRemoval = (party: TransferParty) => {
    const ids = collectPartyRemovalIds(financialTransfers, party);
    const count = countRowsAffectedByRemoval(financialTransfers, ids);
    setPendingRemoval({
      clientIds: ids,
      title: `${party.label} ni o‘chirish`,
      description: `${partyCaption(party)} va unga tegishli ${count} ta tranzaksiya o‘chiriladi.`,
    });
  };

  /* --- Karta maydonlari (jabrlanuvchi va qabul qiluvchi uchun umumiy) --- */
  const renderCardFields = (party: TransferParty) => {
    const side = party.side;
    const index = party.leadIndex;
    const card = readCardSide(party.leadEntry, side);
    const popoverType = side === 'victim' ? 'victimCard' : 'receiverCard';
    const suggestions = side === 'victim' ? filteredVictimCards : filteredReceiverCards;
    const accent = side === 'victim' ? 'text-primary' : 'text-rose-500';
    const openOwner = (mode: 'card-owner' | 'phone-owner') =>
      setOwnerDialogState({ index, side, mode, clientIds: party.clientIds });

    return (
      <>
        <div className="relative space-y-1">
          <label className="text-[11px] font-semibold text-muted-foreground">
            Karta raqami (16 talik yoki yashirin) *
          </label>
          <div className="flex items-center gap-1.5">
            <Input
              placeholder={side === 'victim' ? '8600 0000 0000 0000' : '9860 0000 0000 0000'}
              value={formatCardNumberDisplay(card.number)}
              onFocus={() => setActiveTransferPopover({ index, type: popoverType })}
              onChange={(e) => {
                patchParty(
                  party,
                  cardSidePatch(side, {
                    number: formatCardNumberDisplay(e.target.value),
                    id: null,
                  }),
                );
                setActiveTransferPopover({ index, type: popoverType });
              }}
              className="h-9 text-xs font-mono font-bold tracking-wider flex-1"
              maxLength={19}
            />
            <OwnerTriggerButton
              filled={isOwnerValueFilled(card.owner)}
              title={
                isOwnerValueFilled(card.owner)
                  ? `Karta egasi: ${getOwnerSummaryLabel(card.owner)} (tahrirlash)`
                  : 'Karta egasining ma‘lumotlarini kiritish'
              }
              onClick={() => openOwner('card-owner')}
            />
          </div>
          {isMaskedCardInput(card.number) && (
            <p className="text-[10.5px] font-medium text-amber-700 dark:text-amber-400">
              {MASKED_CARD_HINT}
            </p>
          )}
          {isOwnerValueFilled(card.owner) && (
            <button
              type="button"
              onClick={() => openOwner('card-owner')}
              className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer max-w-full truncate"
            >
              <User className="h-3 w-3 shrink-0" />
              <span className="truncate">Karta egasi: {getOwnerSummaryLabel(card.owner)}</span>
            </button>
          )}
          {card.number && (
            <LiveRadarBadge type="card_number" value={card.number} excludeAppId={excludeAppId} />
          )}
          {activeTransferPopover?.index === index &&
            activeTransferPopover.type === popoverType &&
            suggestions.length > 0 && (
              <div className="absolute z-50 left-0 right-0 top-[60px] bg-popover border border-border rounded-lg shadow-xl max-h-48 overflow-y-auto p-1 text-xs">
                {suggestions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      patchParty(party, cardPatchFromDbCard(side, c));
                      setActiveTransferPopover(null);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded hover:bg-muted flex items-center justify-between cursor-pointer"
                  >
                    <span className={`font-mono font-bold ${accent}`}>
                      {formatCardNumberDisplay(c.card_number || c.masked_number)}
                    </span>
                    <span className="text-[11px] text-muted-foreground truncate ml-2">
                      {c.full_name} {c.bank ? `(${c.bank.name})` : ''}
                    </span>
                  </button>
                ))}
              </div>
            )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <label className="text-[11px] font-semibold text-muted-foreground">
                Karta egasining F.I.SH.
              </label>
              {side === 'victim' && (
                <button
                  type="button"
                  onClick={() => onFillApplicantName(party.indices)}
                  className="text-[10px] font-semibold text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <UserCheck className="h-3 w-3" /> Arizachining o‘zi
                </button>
              )}
            </div>
            <Input
              placeholder={side === 'victim' ? 'ESHMATOV TOSHMAT...' : 'FIRIBGAR / NOMA‘LUM SHAXS'}
              value={card.fullName}
              onChange={(e) =>
                patchParty(party, cardSidePatch(side, { fullName: e.target.value.toUpperCase() }))
              }
              className="h-9 text-xs font-medium uppercase"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground">
              Xizmat ko‘rsatuvchi bank
            </label>
            <select
              value={card.bank}
              onChange={(e) => patchParty(party, cardSidePatch(side, { bank: e.target.value }))}
              className="h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold uppercase shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="">-- BANKNI TANLANG --</option>
              {allBanks.map((b) => (
                <option key={b.id} value={b.name || ''}>
                  {b.name?.toUpperCase()}
                </option>
              ))}
              {card.bank &&
                !allBanks.some(
                  (b) => b.name?.trim().toUpperCase() === card.bank.trim().toUpperCase(),
                ) && <option value={card.bank}>{card.bank.toUpperCase()}</option>}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
            <Phone className={`h-3 w-3 ${accent}`} /> Kartaga bog‘langan telefon raqam
          </label>
          <div className="flex items-center gap-1.5">
            <PhoneInput
              value={card.phone}
              onChange={(val) => patchParty(party, cardSidePatch(side, { phone: val }))}
              className="flex-1"
            />
            <OwnerTriggerButton
              filled={isOwnerValueFilled(card.phoneOwner)}
              title={
                isOwnerValueFilled(card.phoneOwner)
                  ? `Telefon egasi: ${getOwnerSummaryLabel(card.phoneOwner)} (tahrirlash)`
                  : 'Telefon raqami egasining ma‘lumotlarini kiritish'
              }
              onClick={() => openOwner('phone-owner')}
            />
          </div>
          {isOwnerValueFilled(card.phoneOwner) && (
            <button
              type="button"
              onClick={() => openOwner('phone-owner')}
              className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer max-w-full truncate"
            >
              <User className="h-3 w-3 shrink-0" />
              <span className="truncate">
                Telefon egasi: {getOwnerSummaryLabel(card.phoneOwner)}
              </span>
            </button>
          )}
        </div>
      </>
    );
  };

  const renderPartyHeader = (party: TransferParty, canRemove: boolean) => {
    const isVictim = party.side === 'victim';
    const card = readCardSide(party.leadEntry, party.side);
    const isCard = isVictim || (party.leadEntry.destinationType || 'CARD') === 'CARD';
    const rows = party.indices.map((i) => financialTransfers[i]).filter(Boolean);
    return (
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-border/40 pb-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span
            className={`inline-flex h-6 min-w-7 px-1.5 items-center justify-center rounded-md text-[11px] font-mono font-black ${
              isVictim
                ? 'bg-primary/15 text-primary'
                : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
            }`}
          >
            {party.label}
          </span>
          {isCard &&
            (card.id ? (
              <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 gap-1 text-[10px]">
                <CheckCircle2 className="h-3 w-3" />
                Bazadagi karta
                <button
                  type="button"
                  onClick={() => patchParty(party, cardSidePatch(party.side, { id: null }))}
                  className="ml-0.5 hover:text-foreground cursor-pointer"
                  title="Bog‘lanishni bekor qilish"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ) : card.number ? (
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                Yangi karta
              </Badge>
            ) : null)}
          {!isVictim && party.outgoingTransitIndices.length > 0 && (
            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35 text-[10px] gap-1">
              <GitBranch className="h-3 w-3" />
              Tranzit: {party.outgoingTransitIndices.length} ta chiqim
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1">
          <span
            className="text-[10.5px] font-mono font-semibold text-muted-foreground"
            title={
              isVictim
                ? 'Shu kartadan chiqqan o‘tkazmalar'
                : 'Shu qabul qiluvchiga tushgan o‘tkazmalar'
            }
          >
            {isVictim ? '→' : '←'} {rows.length} ta · {formatTotals(rows)}
          </span>
          {canRemove && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => requestPartyRemoval(party)}
              title={`${party.label} va unga tegishli tranzaksiyalarni o‘chirish`}
              className="h-7 w-7 p-0 text-red-400 hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    );
  };

  const renderVictimParty = (party: TransferParty) => (
    <div
      key={party.stableKey}
      className="p-3.5 rounded-xl border border-primary/25 bg-card/80 shadow-sm space-y-2.5"
    >
      {renderPartyHeader(party, model.victims.length > 1)}
      {renderCardFields(party)}
    </div>
  );

  const renderReceiverParty = (party: TransferParty) => {
    const entry = party.leadEntry;
    const activeDestType: TransferDestinationType = entry.destinationType || 'CARD';
    const activeChannel =
      DESTINATION_CHANNEL_OPTIONS.find((opt) => opt.type === activeDestType) ||
      DESTINATION_CHANNEL_OPTIONS[0];
    return (
      <div
        key={party.stableKey}
        className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.04] shadow-sm space-y-2.5"
      >
        {renderPartyHeader(party, model.receivers.length > 1)}

        <div className="flex flex-wrap gap-1">
          {DESTINATION_CHANNEL_OPTIONS.map((opt) => {
            const selected = activeDestType === opt.type;
            return (
              <button
                key={opt.type}
                type="button"
                onClick={() =>
                  patchParty(party, {
                    destinationType: opt.type,
                    ...(opt.type !== 'CARD'
                      ? {
                          receiverCardId: null,
                          receiverCardNumber: '',
                          receiverCardFullName: '',
                          receiverBankName: '',
                          receiverCardOwner: null,
                          receiverCardPhone: '',
                          receiverCardPhoneOwner: null,
                        }
                      : {}),
                  })
                }
                className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border transition-all cursor-pointer ${
                  selected
                    ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                    : 'bg-background/80 text-muted-foreground border-border hover:text-foreground hover:border-rose-400/50'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {activeDestType === 'CARD' ? (
          <>
            {renderCardFields(party)}
            <button
              type="button"
              onClick={() =>
                onMutateTransfers((prev) => appendTransitFromReceiver(prev, party.key))
              }
              title="Pul shu kartadan keyingi kartaga o‘tkazilgan bo‘lsa (tranzit)"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
            >
              <CornerDownRight className="h-3 w-3" />
              Bu kartadan keyingi kartaga o‘tkazilgan (tranzit)
            </button>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-muted-foreground">
                {activeChannel.platformLabel}
              </label>
              <Input
                placeholder={activeChannel.platformPlaceholder}
                value={entry.destinationPlatform || ''}
                onChange={(e) => patchParty(party, { destinationPlatform: e.target.value })}
                className="h-9 text-xs"
              />
              {activeChannel.presets.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {activeChannel.presets.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => patchParty(party, { destinationPlatform: p })}
                      className="text-[10px] px-1.5 py-0.5 rounded bg-muted hover:bg-rose-500/15 hover:text-rose-600 text-muted-foreground cursor-pointer"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-muted-foreground">
                {activeChannel.valueLabel}
              </label>
              <Input
                placeholder={activeChannel.valuePlaceholder}
                value={entry.destinationValue || ''}
                onChange={(e) => patchParty(party, { destinationValue: e.target.value })}
                className="h-9 text-xs font-mono"
              />
              {entry.destinationValue && activeDestType !== 'CASH' && (
                <LiveRadarBadge
                  type={activeChannel.radarType}
                  value={entry.destinationValue}
                  excludeAppId={excludeAppId}
                />
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-5 sm:p-6 space-y-5 bg-emerald-50 dark:bg-emerald-950/20 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-200/70 dark:border-emerald-800/40 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            <CreditCard className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
              3. Bank Plastik Kartasi & Noqonuniy Pul O‘tkazmasi
            </h2>
            <p className="text-[11px] text-muted-foreground">
              Mazkur holatda bank kartalari orqali moliyaviy zarar yetkazilgan bo‘lsa yoqing
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto bg-card border border-border px-3 py-1.5 rounded-xl shadow-sm">
          <span className="text-xs font-semibold text-foreground select-none">
            Pul o‘tkazmasi bormi?
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={hasFinancialLoss}
            onClick={() => setHasFinancialLoss(!hasFinancialLoss)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${
              hasFinancialLoss ? 'bg-primary' : 'bg-muted-foreground/30'
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                hasFinancialLoss ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {!hasFinancialLoss ? (
        <div className="p-4 rounded-xl border border-dashed border-border/80 bg-background/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 text-muted-foreground shrink-0" />
            <span>
              Ushbu ariza bo‘yicha bank kartasi yoki pul o‘tkazmasi kiritilmagan. Agar karta orqali
              mablag‘ yechilgan bo‘lsa, yuqoridagi tugmani yoqing.
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setHasFinancialLoss(true)}
            className="h-8 text-xs shrink-0 gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Karta va o‘tkazmani kiritish
          </Button>
        </div>
      ) : (
        <div ref={transferContainerRef} className="space-y-4 animate-in fade-in-50 duration-200">
          {/* 1. TOMONLAR: har bir karta / qabul qiluvchi bir marta kiritiladi */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4" />
                  Jabrlanuvchi kartalari ({model.victims.length})
                </h3>
              </div>
              {model.victims.length === 0 && (
                <div className="rounded-xl border border-dashed border-primary/30 p-3 text-[11px] text-muted-foreground">
                  Hozircha barcha o‘tkazmalar tranzit. Jabrlanuvchi kartasini qo‘shing.
                </div>
              )}
              {model.victims.map(renderVictimParty)}
              <Button
                type="button"
                variant="outline"
                onClick={() => onMutateTransfers(appendVictimParty)}
                className="w-full border-dashed h-9 text-xs font-semibold gap-1.5 border-primary/40 text-primary hover:bg-primary/5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Yana jabrlanuvchi kartasi
              </Button>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4" />
                Qabul qiluvchilar — firibgar ({model.receivers.length})
              </h3>
              {model.receivers.map(renderReceiverParty)}
              <Button
                type="button"
                variant="outline"
                onClick={() => onMutateTransfers(appendReceiverParty)}
                className="w-full border-dashed h-9 text-xs font-semibold gap-1.5 border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Yana qabul qiluvchi (karta / kripto / hisob / naqd)
              </Button>
            </div>
          </div>

          {/* 2. TRANZAKSIYALAR JADVALI */}
          <div className="rounded-xl border border-border bg-card/80 shadow-sm overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border/60 bg-muted/20">
              <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                Tranzaksiyalar ({financialTransfers.length})
              </h3>
              <span className="text-[10.5px] text-muted-foreground">
                “Kimdan”da firibgar kartasi tanlansa — tranzit (zararga qo‘shilmaydi)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-xs">
                <colgroup>
                  <col className="w-[46px]" />
                  <col className="w-[19%]" />
                  <col className="w-[22px]" />
                  <col className="w-[19%]" />
                  <col className="w-[17%]" />
                  <col className="w-[12%]" />
                  <col className="w-[8%]" />
                  <col />
                  <col className="w-[40px]" />
                  <col className="w-[40px]" />
                </colgroup>
                <thead>
                  <tr className="text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground bg-muted/10">
                    <th className="px-2 py-1.5 text-center">#</th>
                    <th className="px-1.5 py-1.5 text-left">Kimdan</th>
                    <th />
                    <th className="px-1.5 py-1.5 text-left">Kimga</th>
                    <th className="px-1.5 py-1.5 text-left">Summa *</th>
                    <th className="px-1.5 py-1.5 text-left">Sana</th>
                    <th className="px-1.5 py-1.5 text-left">Vaqt</th>
                    <th className="px-1.5 py-1.5 text-left">Tranzaksiya ID</th>
                    <th className="px-1 py-1.5" title="Qo‘shimcha rekvizitlar">
                      ⋯
                    </th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {financialTransfers.map((entry, index) => {
                    const parties = model.rowParties.get(entry.clientId);
                    return (
                      <TransactionRow
                        key={entry.clientId}
                        entry={entry}
                        index={index}
                        fromKey={parties?.fromKey ?? ''}
                        toKey={parties?.toKey ?? ''}
                        fromOptions={fromOptions}
                        toOptions={toOptions}
                        expanded={expandedRowIds.has(entry.clientId)}
                        canDelete={financialTransfers.length > 1}
                        removeCount={removeCounts.get(entry.clientId) ?? 1}
                        allProviders={allProviders}
                        excludeAppId={excludeAppId}
                        onUpdate={onUpdateTransferEntry}
                        onSetSender={handleSetSender}
                        onSetReceiver={handleSetReceiver}
                        onToggleExpand={handleToggleExpand}
                        onRemove={handleRemoveRow}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 border-t border-border/60 bg-muted/10">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onMutateTransfers(appendTransactionLikeLast)}
                title="Oxirgi qatordagi “Kimdan / Kimga” bilan yangi tranzaksiya"
                className="h-8 text-xs font-semibold gap-1.5 border-emerald-500/45 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 cursor-pointer self-start"
              >
                <Plus className="h-3.5 w-3.5" />
                Tranzaksiya qo‘shish
              </Button>
              <div className="flex flex-col items-start sm:items-end gap-0.5 text-[11px]">
                <span className="font-semibold text-foreground">
                  Jami zarar: {primaryRows.length} ta ·{' '}
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatTotals(primaryRows)}
                  </span>
                </span>
                {transitRows.length > 0 && (
                  <span className="text-amber-700 dark:text-amber-300">
                    Tranzit: {transitRows.length} ta · {formatTotals(transitRows)} (zararga
                    qo‘shilmaydi)
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={pendingRemoval !== null}
        onOpenChange={(open) => {
          if (!open) setPendingRemoval(null);
        }}
        title={pendingRemoval?.title || ''}
        description={pendingRemoval?.description || ''}
        confirmText="O‘chirish"
        variant="destructive"
        onConfirm={() => {
          if (!pendingRemoval) return;
          const ids = pendingRemoval.clientIds;
          onMutateTransfers((prev) => removeTransfersWithReparent(prev, ids));
          setPendingRemoval(null);
        }}
      />

      {/* Karta egasi va kartaga bog'langan telefon egasi dialogi */}
      <TransferPartyOwnerDialog
        open={Boolean(ownerDialogState && activeDialogEntry)}
        onOpenChange={(open) => {
          if (!open) setOwnerDialogState(null);
        }}
        mode={ownerDialogState?.mode || 'card-owner'}
        roleLabel={
          ownerDialogState?.side === 'receiver'
            ? 'Qabul qiluvchi (Firibgar)'
            : 'Jabrlanuvchi kartasi'
        }
        cardNumber={
          activeDialogEntry && ownerDialogState
            ? readCardSide(activeDialogEntry, ownerDialogState.side).number
            : undefined
        }
        cardFullNameHint={
          activeDialogEntry && ownerDialogState
            ? readCardSide(activeDialogEntry, ownerDialogState.side).fullName
            : undefined
        }
        phoneNumber={
          activeDialogEntry && ownerDialogState
            ? readCardSide(activeDialogEntry, ownerDialogState.side).phone
            : undefined
        }
        phoneLinkType={
          activeDialogEntry && ownerDialogState
            ? readCardSide(activeDialogEntry, ownerDialogState.side).phoneLinkType
            : undefined
        }
        initialOwner={
          activeDialogEntry && ownerDialogState
            ? ownerDialogState.mode === 'phone-owner'
              ? readCardSide(activeDialogEntry, ownerDialogState.side).phoneOwner
              : readCardSide(activeDialogEntry, ownerDialogState.side).owner
            : null
        }
        cardOwnerPreset={
          activeDialogEntry && ownerDialogState
            ? readCardSide(activeDialogEntry, ownerDialogState.side).owner
            : null
        }
        applicantPreset={ownerDialogState?.side === 'victim' ? applicantOwnerPreset : null}
        districts={allDistricts}
        onSave={({ owner, phoneNumber, phoneLinkType }) => {
          if (!ownerDialogState || !activeDialogEntry) return;
          const { side, mode, clientIds } = ownerDialogState;
          const current = readCardSide(activeDialogEntry, side);
          const ownerFullName = owner.fields.full_name?.trim() || '';
          const patch =
            mode === 'card-owner'
              ? cardSidePatch(side, {
                  owner,
                  ...(!current.fullName.trim() && ownerFullName
                    ? { fullName: ownerFullName.toUpperCase() }
                    : {}),
                })
              : cardSidePatch(side, {
                  phoneOwner: owner,
                  ...(phoneNumber !== undefined ? { phone: phoneNumber } : {}),
                  ...(phoneLinkType !== undefined ? { phoneLinkType } : {}),
                });
          onMutateTransfers((prev) =>
            side === 'victim'
              ? patchVictimParty(prev, clientIds, patch)
              : patchReceiverParty(prev, clientIds, patch),
          );
        }}
      />
    </div>
  );
});
