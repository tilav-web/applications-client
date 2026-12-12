import {
  AlertCircle,
  ArrowDownToLine,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CornerDownRight,
  CreditCard,
  GitBranch,
  Hash,
  Phone,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  type Dispatch,
  memo,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  type CitizenEditorValue,
  citizenToEditorValue,
} from '@/components/cards/citizen-inline-editor';
import { LiveRadarBadge } from '@/components/intelligence/live-radar-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { isMaskedCardInput, MASKED_CARD_HINT } from '@/lib/card-number';
import { formatAmountInput, formatAmountWords, formatCardNumberDisplay } from '@/lib/formatters';
import type {
  Bank,
  Card,
  District,
  PaymentProvider,
  TransferDestinationType,
} from '@/types/models';

import type { FinancialTransferEntry } from './application-form.types';
import { TerminalMerchantLookupHint } from './terminal-merchant-lookup-hint';
import {
  getOwnerSummaryLabel,
  isOwnerValueFilled,
  TransferPartyOwnerDialog,
} from './transfer-party-owner-dialog';
import {
  type CopyDownResult,
  copyReceiverDown,
  copyVictimDown,
  isReceiverSideEmpty,
  isVictimSideEmpty,
} from './use-transfer-list-handlers';

const EMPTY_CARDS: Card[] = [];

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

export type ActiveTransferPopover = {
  index: number;
  type: 'victimCard' | 'receiverCard';
} | null;

type OwnerDialogState = {
  index: number;
  side: 'victim' | 'receiver';
  mode: 'card-owner' | 'phone-owner';
} | null;

function CopyDownButton({
  title,
  disabled,
  onClick,
}: {
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className="inline-flex items-center gap-1 rounded-md border border-border bg-background/80 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
    >
      <ArrowDownToLine className="h-3 w-3" />
      Pastga tushirish
    </button>
  );
}

/** Kartaning oxirgi raqamlari (yoki yashirin ko'rinishi) — sarlavhada ixcham ko'rsatish uchun. */
function summarizeCard(value?: string | null): string {
  const raw = (value || '').trim();
  if (!raw) return '';
  if (raw.includes('*') || raw.includes('•')) return formatCardNumberDisplay(raw);
  const digits = cleanDigits(raw);
  return digits.length > 4 ? `•••• ${digits.slice(-4)}` : digits;
}

interface TransferBlockProps {
  entry: FinancialTransferEntry;
  index: number;
  stepLabel: string;
  parentStepLabel: string | null;
  depth: number;
  parentReceiverFilled: boolean;
  isCollapsed: boolean;
  canDelete: boolean;
  victimPopoverOpen: boolean;
  receiverPopoverOpen: boolean;
  filteredVictimCards: Card[];
  filteredReceiverCards: Card[];
  allBanks: Bank[];
  allProviders: PaymentProvider[];
  excludeAppId?: string;
  onToggle: (clientId: string) => void;
  onUpdateTransferEntry: (index: number, patch: Partial<FinancialTransferEntry>) => void;
  onAddTransitStep: (parentClientId: string) => void;
  onSyncTransitSenderFromParent: (index: number) => void;
  onRemoveTransferEntry: (index: number) => void;
  onFillApplicantName: (index: number) => void;
  onCopyVictimDown: (index: number) => void;
  onCopyReceiverDown: (index: number) => void;
  setActiveTransferPopover: (val: ActiveTransferPopover) => void;
  setOwnerDialogState: Dispatch<SetStateAction<OwnerDialogState>>;
}

/** Ochiq blokning tanasi: faqat blok ochilganda mount bo'ladi. */
function TransferBlockBody({
  entry,
  index,
  parentStepLabel,
  parentReceiverFilled,
  victimPopoverOpen,
  receiverPopoverOpen,
  filteredVictimCards,
  filteredReceiverCards,
  allBanks,
  allProviders,
  excludeAppId,
  onUpdateTransferEntry,
  onAddTransitStep,
  onSyncTransitSenderFromParent,
  onFillApplicantName,
  onCopyVictimDown,
  onCopyReceiverDown,
  setActiveTransferPopover,
  setOwnerDialogState,
}: TransferBlockProps) {
  const [techOpen, setTechOpen] = useState(false);
  const isTransit = Boolean(entry.isTransit);
  const activeDestType: TransferDestinationType = entry.destinationType || 'CARD';
  const activeChannel =
    DESTINATION_CHANNEL_OPTIONS.find((opt) => opt.type === activeDestType) ||
    DESTINATION_CHANNEL_OPTIONS[0];
  const senderDigits = cleanDigits(entry.victimCardNumber);
  const receiverDigits = cleanDigits(entry.receiverCardNumber);
  const isSameCardError =
    activeDestType === 'CARD' && senderDigits.length >= 8 && senderDigits === receiverDigits;

  const patchSender = (idx: number, patch: Partial<FinancialTransferEntry>) =>
    onUpdateTransferEntry(idx, patch);

  return (
    <div className="p-3 space-y-3 border-t border-border/40">
      {isSameCardError && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Jo‘natuvchi va qabul qiluvchi karta raqami bir xil bo‘lishi mumkin emas.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. JABRLANUVCHI KARTASI */}
        <div
          className={`p-4 rounded-xl border shadow-sm space-y-3 relative ${
            isTransit ? 'border-amber-500/30 bg-muted/10' : 'border-border bg-muted/10'
          }`}
        >
          <div className="flex items-center justify-between border-b border-border/40 pb-2 gap-1.5">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <CreditCard
                className={`h-4 w-4 shrink-0 ${isTransit ? 'text-amber-500' : 'text-primary'}`}
              />
              {isTransit ? 'Jo‘natuvchi (Firibgar / Tranzit)' : 'Jabrlanuvchi Bank Kartasi'}
            </span>
            <div className="flex items-center gap-1.5">
              <CopyDownButton
                title="Jabrlanuvchi ma‘lumotini pastdagi bo‘sh blokka (yoki yangi blokka) tushirish"
                disabled={isVictimSideEmpty(entry)}
                onClick={() => onCopyVictimDown(index)}
              />
              {entry.victimCardId ? (
                <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 gap-1 text-[10px]">
                  <CheckCircle2 className="h-3 w-3" />
                  Bazadagi karta
                  <button
                    type="button"
                    onClick={() =>
                      patchSender(index, {
                        victimCardId: null,
                        ...(isTransit ? { senderManuallyEdited: true } : {}),
                      })
                    }
                    className="ml-1 hover:text-foreground"
                    title="Bog‘lanishni bekor qilish"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ) : entry.victimCardNumber ? (
                <Badge variant="outline" className="text-[10px] text-muted-foreground">
                  Yangi karta
                </Badge>
              ) : null}
            </div>
          </div>

          {isTransit && parentStepLabel && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-amber-500/10 border border-amber-500/25 px-2.5 py-1.5 text-[10px] text-amber-800 dark:text-amber-300">
              <span>
                {entry.senderManuallyEdited
                  ? 'Jo‘natuvchi karta qo‘lda tahrirlangan'
                  : `${parentStepLabel}-o‘tkazmadagi qabul qiluvchi kartadan olindi`}
              </span>
              {entry.senderManuallyEdited && parentReceiverFilled && (
                <button
                  type="button"
                  onClick={() => onSyncTransitSenderFromParent(index)}
                  className="inline-flex items-center gap-1 font-semibold underline hover:text-amber-600 cursor-pointer"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  Qayta olish
                </button>
              )}
            </div>
          )}

          <div className="relative space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground">
              Karta raqami (16 talik yoki yashirin) *
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                placeholder={isTransit ? '9860 0000 0000 0000' : '8600 0000 0000 0000'}
                value={formatCardNumberDisplay(entry.victimCardNumber)}
                onFocus={() => setActiveTransferPopover({ index, type: 'victimCard' })}
                onChange={(e) => {
                  const val = formatCardNumberDisplay(e.target.value);
                  patchSender(index, {
                    victimCardNumber: val,
                    victimCardId: null,
                    ...(isTransit ? { senderManuallyEdited: true } : {}),
                  });
                  setActiveTransferPopover({ index, type: 'victimCard' });
                }}
                className="h-9 text-xs font-mono font-bold tracking-wider flex-1"
                maxLength={19}
              />
              <OwnerTriggerButton
                filled={isOwnerValueFilled(entry.victimCardOwner)}
                title={
                  isOwnerValueFilled(entry.victimCardOwner)
                    ? `Karta egasi: ${getOwnerSummaryLabel(entry.victimCardOwner)} (tahrirlash)`
                    : 'Karta raqami egasining ma‘lumotlarini kiritish'
                }
                onClick={() => setOwnerDialogState({ index, side: 'victim', mode: 'card-owner' })}
              />
            </div>
            {isMaskedCardInput(entry.victimCardNumber) && (
              <p className="text-[10.5px] font-medium text-amber-700 dark:text-amber-400">
                {MASKED_CARD_HINT}
              </p>
            )}
            {isOwnerValueFilled(entry.victimCardOwner) && (
              <button
                type="button"
                onClick={() => setOwnerDialogState({ index, side: 'victim', mode: 'card-owner' })}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer max-w-full truncate"
              >
                <User className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  Karta egasi: {getOwnerSummaryLabel(entry.victimCardOwner)}
                </span>
              </button>
            )}
            {entry.victimCardNumber && (
              <LiveRadarBadge
                type="card_number"
                value={entry.victimCardNumber}
                excludeAppId={excludeAppId}
              />
            )}
            {victimPopoverOpen && filteredVictimCards.length > 0 && (
              <div className="absolute z-50 left-0 right-0 top-[60px] bg-popover border border-border rounded-lg shadow-xl max-h-48 overflow-y-auto p-1 text-xs">
                {filteredVictimCards.map((c) => {
                  const primaryPhone = getPrimaryCardPhoneLink(c);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        patchSender(index, {
                          victimCardId: c.id,
                          victimCardNumber: formatCardNumberDisplay(
                            c.card_number || c.masked_number,
                          ),
                          victimCardFullName: c.full_name || '',
                          victimBankName: c.bank?.name || '',
                          victimCardOwner: c.citizen ? citizenToEditorValue(c.citizen) : null,
                          victimCardPhone: primaryPhone?.phone?.phone_number || '',
                          victimCardPhoneLinkType: primaryPhone?.link_type || 'SMS_INFORMING',
                          victimCardPhoneOwner: primaryPhone?.phone?.citizen
                            ? citizenToEditorValue(primaryPhone.phone.citizen)
                            : null,
                          ...(isTransit ? { senderManuallyEdited: true } : {}),
                        });
                        setActiveTransferPopover(null);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded hover:bg-muted flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-mono font-bold text-primary">
                        {formatCardNumberDisplay(c.card_number || c.masked_number)}
                      </span>
                      <span className="text-[11px] text-muted-foreground truncate ml-2">
                        {c.full_name} {c.bank ? `(${c.bank.name})` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <label className="text-[11px] font-semibold text-muted-foreground">
                Karta egasining F.I.SH.
              </label>
              {!isTransit && (
                <button
                  type="button"
                  onClick={() => onFillApplicantName(index)}
                  className="text-[10px] font-semibold text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <UserCheck className="h-3 w-3" /> Arizachining o‘zi
                </button>
              )}
            </div>
            <Input
              placeholder="ESHMATOV TOSHMAT..."
              value={entry.victimCardFullName}
              onChange={(e) =>
                patchSender(index, {
                  victimCardFullName: e.target.value.toUpperCase(),
                  ...(isTransit ? { senderManuallyEdited: true } : {}),
                })
              }
              className="h-9 text-xs font-medium uppercase"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground">
              Xizmat ko‘rsatuvchi bank
            </label>
            <select
              value={entry.victimBankName || ''}
              onChange={(e) =>
                patchSender(index, {
                  victimBankName: e.target.value,
                  ...(isTransit ? { senderManuallyEdited: true } : {}),
                })
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold uppercase shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="">-- BANKNI TANLANG --</option>
              {allBanks.map((b) => (
                <option key={b.id} value={b.name || ''}>
                  {b.name?.toUpperCase()}
                </option>
              ))}
              {entry.victimBankName &&
                !allBanks.some(
                  (b) =>
                    b.name?.trim().toUpperCase() === entry.victimBankName?.trim().toUpperCase(),
                ) && (
                  <option value={entry.victimBankName}>{entry.victimBankName.toUpperCase()}</option>
                )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
              <Phone className="h-3 w-3 text-primary" /> Kartaga bog‘langan telefon raqam
            </label>
            <div className="flex items-center gap-1.5">
              <PhoneInput
                value={entry.victimCardPhone || ''}
                onChange={(val) =>
                  patchSender(index, {
                    victimCardPhone: val,
                    ...(isTransit ? { senderManuallyEdited: true } : {}),
                  })
                }
                className="flex-1"
              />
              <OwnerTriggerButton
                filled={isOwnerValueFilled(entry.victimCardPhoneOwner)}
                title={
                  isOwnerValueFilled(entry.victimCardPhoneOwner)
                    ? `Telefon egasi: ${getOwnerSummaryLabel(entry.victimCardPhoneOwner)} (tahrirlash)`
                    : 'Telefon raqami egasining ma‘lumotlarini kiritish'
                }
                onClick={() => setOwnerDialogState({ index, side: 'victim', mode: 'phone-owner' })}
              />
            </div>
            {isOwnerValueFilled(entry.victimCardPhoneOwner) && (
              <button
                type="button"
                onClick={() => setOwnerDialogState({ index, side: 'victim', mode: 'phone-owner' })}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer max-w-full truncate"
              >
                <User className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  Telefon egasi: {getOwnerSummaryLabel(entry.victimCardPhoneOwner)}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* 2. O'TKAZMA MA'LUMOTI */}
        <div className="p-4 rounded-xl border border-primary/30 bg-primary/5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-primary/20 pb-2">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <ArrowLeftRight className="h-4 w-4 text-primary" />
              O‘tkazma Ma‘lumoti
            </span>
            {entry.transferDate && (
              <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">
                {entry.transferDate} {entry.transferTime ? `(${entry.transferTime})` : ''}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2 space-y-1">
              <label className="text-[11px] font-semibold text-foreground">
                O‘tkazma Summasi *
              </label>
              <Input
                type="text"
                inputMode="numeric"
                placeholder="1 000 000"
                value={formatAmountInput(entry.amount)}
                onChange={(e) =>
                  onUpdateTransferEntry(index, {
                    amount: formatAmountInput(e.target.value),
                  })
                }
                className="h-9 text-xs font-mono font-bold text-emerald-400 bg-background"
              />
              {entry.amount && (
                <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 pt-0.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{formatAmountWords(entry.amount, entry.currency)}</span>
                </div>
              )}
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-muted-foreground">Valyuta</label>
              <select
                value={entry.currency}
                onChange={(e) => onUpdateTransferEntry(index, { currency: e.target.value })}
                className="w-full h-9 rounded-md border border-input bg-background px-2 text-xs font-mono font-bold"
              >
                <option value="UZS">UZS</option>
                <option value="USD">USD</option>
                <option value="RUB">RUB</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground">
              To‘lov Provayderi / Ilova Nomi
            </label>
            <select
              value={entry.providerName || ''}
              onChange={(e) => {
                const pName = e.target.value;
                const found = allProviders.find(
                  (p) => p.name?.toUpperCase() === pName.toUpperCase(),
                );
                onUpdateTransferEntry(index, {
                  providerName: pName,
                  providerId: found?.id || null,
                });
              }}
              className="h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold uppercase shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="">-- PROVAYDERNI TANLANG --</option>
              {allProviders.map((p) => (
                <option key={p.id} value={p.name || ''}>
                  {p.name?.toUpperCase()}
                </option>
              ))}
              {entry.providerName &&
                !allProviders.some(
                  (p) => p.name?.trim().toUpperCase() === entry.providerName?.trim().toUpperCase(),
                ) && <option value={entry.providerName}>{entry.providerName.toUpperCase()}</option>}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3 text-primary" /> O‘tkazma Sanasi
              </label>
              <Input
                type="date"
                value={entry.transferDate}
                onChange={(e) => {
                  const newDate = e.target.value;
                  onUpdateTransferEntry(index, {
                    transferDate: newDate,
                    transferTime: newDate ? entry.transferTime : '',
                  });
                }}
                className="h-9 text-xs bg-background"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3 text-primary" /> O‘tkazma Vaqti
              </label>
              <Input
                type="time"
                value={entry.transferTime}
                disabled={!entry.transferDate}
                onChange={(e) => onUpdateTransferEntry(index, { transferTime: e.target.value })}
                className={`h-9 text-xs bg-background ${!entry.transferDate ? 'opacity-50 cursor-not-allowed bg-muted' : ''}`}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
              <Hash className="h-3 w-3 text-primary" /> Chek / Tranzaksiya ID (ixtiyoriy)
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                placeholder="Masalan: 184920194812"
                value={entry.transactionId || ''}
                onChange={(e) => onUpdateTransferEntry(index, { transactionId: e.target.value })}
                className="h-9 text-xs font-mono bg-background flex-1"
              />
              <OwnerTriggerButton
                filled={Boolean(entry.terminalId?.trim() || entry.merchantId?.trim())}
                title="Terminal ID va Merchant ID rekvizitlarini kiritish"
                onClick={() => setTechOpen((v) => !v)}
              />
            </div>
            {(techOpen || Boolean(entry.terminalId?.trim() || entry.merchantId?.trim())) && (
              <div className="grid grid-cols-2 gap-2 pt-1.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-semibold text-muted-foreground">
                    Terminal ID
                  </label>
                  <Input
                    placeholder="Masalan: 92902927"
                    value={entry.terminalId || ''}
                    onChange={(e) => onUpdateTransferEntry(index, { terminalId: e.target.value })}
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
                    onChange={(e) => onUpdateTransferEntry(index, { merchantId: e.target.value })}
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
          </div>
        </div>

        {/* 3. QABUL QILUVCHI */}
        <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 shadow-sm space-y-3 relative">
          <div className="flex items-center justify-between border-b border-rose-500/20 pb-2 gap-1.5">
            <span className="text-xs font-bold text-rose-500 flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              Qabul Qiluvchi (Firibgar)
            </span>
            <div className="flex items-center gap-1.5">
              <CopyDownButton
                title="Qabul qiluvchi ma‘lumotini pastdagi bo‘sh blokka (yoki yangi blokka) tushirish"
                disabled={isReceiverSideEmpty(entry)}
                onClick={() => onCopyReceiverDown(index)}
              />
              {activeDestType === 'CARD' &&
                (entry.receiverCardId ? (
                  <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/30 gap-1 text-[10px]">
                    <CheckCircle2 className="h-3 w-3" />
                    Bazadagi karta
                    <button
                      type="button"
                      onClick={() => onUpdateTransferEntry(index, { receiverCardId: null })}
                      className="ml-1 hover:text-foreground"
                      title="Bog‘lanishni bekor qilish"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ) : entry.receiverCardNumber ? (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">
                    Yangi firibgar kartasi
                  </Badge>
                ) : null)}
            </div>
          </div>

          {/* Kanal tanlovi */}
          <div className="flex flex-wrap gap-1">
            {DESTINATION_CHANNEL_OPTIONS.map((opt) => {
              const selected = activeDestType === opt.type;
              return (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() =>
                    onUpdateTransferEntry(index, {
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
              <div className="relative space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  Karta raqami (16 talik yoki yashirin) *
                </label>
                <div className="flex items-center gap-1.5">
                  <Input
                    placeholder="9860 0000 0000 0000"
                    value={formatCardNumberDisplay(entry.receiverCardNumber)}
                    onFocus={() => setActiveTransferPopover({ index, type: 'receiverCard' })}
                    onChange={(e) => {
                      const val = formatCardNumberDisplay(e.target.value);
                      onUpdateTransferEntry(index, {
                        receiverCardNumber: val,
                        receiverCardId: null,
                      });
                      setActiveTransferPopover({ index, type: 'receiverCard' });
                    }}
                    className="h-9 text-xs font-mono font-bold tracking-wider flex-1"
                    maxLength={19}
                  />
                  <OwnerTriggerButton
                    filled={isOwnerValueFilled(entry.receiverCardOwner)}
                    title={
                      isOwnerValueFilled(entry.receiverCardOwner)
                        ? `Karta egasi: ${getOwnerSummaryLabel(entry.receiverCardOwner)} (tahrirlash)`
                        : 'Firibgar karta egasining ma‘lumotlarini kiritish'
                    }
                    onClick={() =>
                      setOwnerDialogState({
                        index,
                        side: 'receiver',
                        mode: 'card-owner',
                      })
                    }
                  />
                </div>
                {isMaskedCardInput(entry.receiverCardNumber) && (
                  <p className="text-[10.5px] font-medium text-amber-700 dark:text-amber-400">
                    {MASKED_CARD_HINT}
                  </p>
                )}
                {isOwnerValueFilled(entry.receiverCardOwner) && (
                  <button
                    type="button"
                    onClick={() =>
                      setOwnerDialogState({
                        index,
                        side: 'receiver',
                        mode: 'card-owner',
                      })
                    }
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer max-w-full truncate"
                  >
                    <User className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      Karta egasi: {getOwnerSummaryLabel(entry.receiverCardOwner)}
                    </span>
                  </button>
                )}
                {entry.receiverCardNumber && (
                  <LiveRadarBadge
                    type="card_number"
                    value={entry.receiverCardNumber}
                    excludeAppId={excludeAppId}
                  />
                )}
                {receiverPopoverOpen && filteredReceiverCards.length > 0 && (
                  <div className="absolute z-50 left-0 right-0 top-[60px] bg-popover border border-border rounded-lg shadow-xl max-h-48 overflow-y-auto p-1 text-xs">
                    {filteredReceiverCards.map((c) => {
                      const primaryPhone = getPrimaryCardPhoneLink(c);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            onUpdateTransferEntry(index, {
                              receiverCardId: c.id,
                              receiverCardNumber: formatCardNumberDisplay(
                                c.card_number || c.masked_number,
                              ),
                              receiverCardFullName: c.full_name || '',
                              receiverBankName: c.bank?.name || '',
                              receiverCardOwner: c.citizen ? citizenToEditorValue(c.citizen) : null,
                              receiverCardPhone: primaryPhone?.phone?.phone_number || '',
                              receiverCardPhoneLinkType: primaryPhone?.link_type || 'SMS_INFORMING',
                              receiverCardPhoneOwner: primaryPhone?.phone?.citizen
                                ? citizenToEditorValue(primaryPhone.phone.citizen)
                                : null,
                            });
                            setActiveTransferPopover(null);
                          }}
                          className="w-full text-left px-2.5 py-2 rounded hover:bg-muted flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-mono font-bold text-rose-500">
                            {formatCardNumberDisplay(c.card_number || c.masked_number)}
                          </span>
                          <span className="text-[11px] text-muted-foreground truncate ml-2">
                            {c.full_name} {c.bank ? `(${c.bank.name})` : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  Karta egasining F.I.SH.
                </label>
                <Input
                  placeholder="FIRIBGAR / NOMA'LUM SHAXS F.I.SH."
                  value={entry.receiverCardFullName}
                  onChange={(e) =>
                    onUpdateTransferEntry(index, {
                      receiverCardFullName: e.target.value.toUpperCase(),
                    })
                  }
                  className="h-9 text-xs font-medium uppercase"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  Firibgar kartasi banki
                </label>
                <select
                  value={entry.receiverBankName || ''}
                  onChange={(e) =>
                    onUpdateTransferEntry(index, { receiverBankName: e.target.value })
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold uppercase shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value="">-- BANKNI TANLANG --</option>
                  {allBanks.map((b) => (
                    <option key={b.id} value={b.name || ''}>
                      {b.name?.toUpperCase()}
                    </option>
                  ))}
                  {entry.receiverBankName &&
                    !allBanks.some(
                      (b) =>
                        b.name?.trim().toUpperCase() ===
                        entry.receiverBankName?.trim().toUpperCase(),
                    ) && (
                      <option value={entry.receiverBankName}>
                        {entry.receiverBankName.toUpperCase()}
                      </option>
                    )}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                  <Phone className="h-3 w-3 text-rose-500" /> Kartaga bog‘langan telefon raqam
                </label>
                <div className="flex items-center gap-1.5">
                  <PhoneInput
                    value={entry.receiverCardPhone || ''}
                    onChange={(val) => onUpdateTransferEntry(index, { receiverCardPhone: val })}
                    className="flex-1"
                  />
                  <OwnerTriggerButton
                    filled={isOwnerValueFilled(entry.receiverCardPhoneOwner)}
                    title={
                      isOwnerValueFilled(entry.receiverCardPhoneOwner)
                        ? `Telefon egasi: ${getOwnerSummaryLabel(entry.receiverCardPhoneOwner)} (tahrirlash)`
                        : 'Firibgar telefon raqami egasining ma‘lumotlarini kiritish'
                    }
                    onClick={() =>
                      setOwnerDialogState({
                        index,
                        side: 'receiver',
                        mode: 'phone-owner',
                      })
                    }
                  />
                </div>
                {isOwnerValueFilled(entry.receiverCardPhoneOwner) && (
                  <button
                    type="button"
                    onClick={() =>
                      setOwnerDialogState({
                        index,
                        side: 'receiver',
                        mode: 'phone-owner',
                      })
                    }
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer max-w-full truncate"
                  >
                    <User className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      Telefon egasi: {getOwnerSummaryLabel(entry.receiverCardPhoneOwner)}
                    </span>
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-muted-foreground">
                  {activeChannel.platformLabel}
                </label>
                <Input
                  placeholder={activeChannel.platformPlaceholder}
                  value={entry.destinationPlatform || ''}
                  onChange={(e) =>
                    onUpdateTransferEntry(index, {
                      destinationPlatform: e.target.value,
                    })
                  }
                  className="h-9 text-xs"
                />
                {activeChannel.presets.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {activeChannel.presets.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => onUpdateTransferEntry(index, { destinationPlatform: p })}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-muted hover:bg-rose-500/15 hover:text-rose-600 text-muted-foreground cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label className="text-[11px] font-semibold text-muted-foreground">
                    {activeChannel.valueLabel}
                  </label>
                  {entry.destinationValue && activeDestType !== 'CASH' && (
                    <LiveRadarBadge
                      type={activeChannel.radarType}
                      value={entry.destinationValue}
                      excludeAppId={excludeAppId}
                    />
                  )}
                </div>
                <Input
                  placeholder={activeChannel.valuePlaceholder}
                  value={entry.destinationValue || ''}
                  onChange={(e) =>
                    onUpdateTransferEntry(index, {
                      destinationValue: e.target.value,
                    })
                  }
                  className="h-9 text-xs font-mono"
                />
              </div>
            </>
          )}
        </div>
      </div>

      {activeDestType === 'CARD' && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-border/40">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onAddTransitStep(entry.clientId)}
            title="Pul ushbu qabul qiluvchi kartadan keyingi kartaga o‘tgan bo‘lsa"
            className="h-7 text-[11px] font-semibold gap-1.5 px-2.5 border-amber-500/45 text-amber-700 dark:text-amber-300 bg-amber-500/5 hover:bg-amber-500/15 cursor-pointer"
          >
            <CornerDownRight className="h-3 w-3" />
            Oqim davomi
          </Button>
        </div>
      )}
    </div>
  );
}

const TransferBlock = memo(function TransferBlock(props: TransferBlockProps) {
  const {
    entry,
    index,
    stepLabel,
    parentStepLabel,
    depth,
    isCollapsed,
    canDelete,
    onToggle,
    onRemoveTransferEntry,
  } = props;
  const isTransit = Boolean(entry.isTransit);
  const activeDestType: TransferDestinationType = entry.destinationType || 'CARD';
  const victimSummary = summarizeCard(entry.victimCardNumber);
  const receiverSummary =
    activeDestType === 'CARD'
      ? entry.receiverCardNumber
        ? formatCardNumberDisplay(entry.receiverCardNumber)
        : ''
      : entry.destinationValue || entry.destinationPlatform || '';
  const amountSummary = entry.amount
    ? `${formatAmountInput(entry.amount)} ${entry.currency || 'UZS'}`
    : '';
  const indentClass =
    depth === 1
      ? 'ml-3 sm:ml-6 pl-3 sm:pl-4 border-l-2 border-amber-500/60'
      : depth === 2
        ? 'ml-6 sm:ml-12 pl-3 sm:pl-4 border-l-2 border-amber-500/60'
        : depth >= 3
          ? 'ml-8 sm:ml-16 pl-3 sm:pl-4 border-l-2 border-amber-500/60'
          : '';

  return (
    <div className={indentClass} data-transfer-id={entry.clientId}>
      <div
        className={`rounded-xl border shadow-2xs overflow-hidden ${
          isTransit
            ? 'border-amber-500/40 bg-amber-500/[0.04]'
            : 'border-border/80 bg-background/70'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-muted/20 hover:bg-muted/35 transition-colors">
          <button
            type="button"
            aria-expanded={!isCollapsed}
            onClick={() => onToggle(entry.clientId)}
            className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
          >
            {isCollapsed ? (
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-primary shrink-0" />
            )}
            <span
              className={`inline-flex h-5 min-w-5 px-1.5 items-center justify-center rounded-md text-[11px] font-mono font-bold shrink-0 ${
                isTransit
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-primary/10 text-primary'
              }`}
            >
              {stepLabel}
            </span>
            {isTransit && (
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35 text-[10px] gap-1 shrink-0">
                <GitBranch className="h-3 w-3" />
                Tranzit{parentStepLabel ? ` (${parentStepLabel}-o‘tkazmadan davomi)` : ''}
              </Badge>
            )}
            <span className="text-[11px] font-mono text-muted-foreground truncate">
              {victimSummary || '—'}
            </span>
            <span className="text-[11px] text-muted-foreground shrink-0">→</span>
            <span className="text-xs font-semibold text-foreground truncate">
              {amountSummary || 'Summa kiritilmagan'}
            </span>
            {receiverSummary && (
              <span className="text-[11px] font-mono text-muted-foreground truncate hidden sm:inline">
                → {receiverSummary}
              </span>
            )}
            {entry.transferDate && (
              <span className="text-[10.5px] font-mono text-muted-foreground/80 shrink-0 hidden md:inline">
                • {entry.transferDate}
                {entry.transferTime ? ` ${entry.transferTime}` : ''}
              </span>
            )}
          </button>

          {canDelete && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onRemoveTransferEntry(index)}
              title="O‘tkazmani o‘chirish"
              className="h-7 w-7 p-0 text-red-400 hover:text-red-300 hover:bg-red-500/10 shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        {!isCollapsed && <TransferBlockBody {...props} />}
      </div>
    </div>
  );
});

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
  onUpdateTransferEntry: (index: number, patch: Partial<FinancialTransferEntry>) => void;
  onAddTransferEntry: () => void;
  onAddTransitStep: (parentClientId: string) => void;
  onSyncTransitSenderFromParent: (index: number) => void;
  onRemoveTransferEntry: (index: number) => void;
  onFillApplicantName: (index: number) => void;
  /** Ro'yxatni to'liq almashtirish (pastga tushirish amallari uchun). */
  onMutateTransfers: (
    updater: (prev: FinancialTransferEntry[]) => FinancialTransferEntry[],
  ) => void;
}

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
  onAddTransferEntry,
  onAddTransitStep,
  onSyncTransitSenderFromParent,
  onRemoveTransferEntry,
  onFillApplicantName,
  onMutateTransfers,
}: FinancialTransfersSectionProps) {
  const [ownerDialogState, setOwnerDialogState] = useState<OwnerDialogState>(null);
  const [collapsedRowIds, setCollapsedRowIds] = useState<Set<string>>(() => new Set());
  const entriesRef = useRef(financialTransfers);
  useEffect(() => {
    entriesRef.current = financialTransfers;
  });

  const toggleRowCollapsed = useCallback((clientId: string) => {
    setCollapsedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(clientId)) next.delete(clientId);
      else next.add(clientId);
      return next;
    });
  }, []);

  const collapseAllExisting = useCallback(() => {
    setCollapsedRowIds(new Set(entriesRef.current.map((item) => item.clientId)));
  }, []);

  const handleAddBlock = useCallback(() => {
    collapseAllExisting();
    onAddTransferEntry();
  }, [collapseAllExisting, onAddTransferEntry]);

  const handleAddTransit = useCallback(
    (parentClientId: string) => {
      collapseAllExisting();
      onAddTransitStep(parentClientId);
    },
    [collapseAllExisting, onAddTransitStep],
  );

  const applyCopyDown = useCallback(
    (result: CopyDownResult) => {
      const target = result.targetClientId;
      if (!target) return;
      onMutateTransfers(() => result.entries);
      setCollapsedRowIds(
        new Set(result.entries.map((item) => item.clientId).filter((cid) => cid !== target)),
      );
      window.setTimeout(() => {
        transferContainerRef.current
          ?.querySelector(`[data-transfer-id="${target}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    },
    [onMutateTransfers, transferContainerRef],
  );

  const handleCopyVictimDown = useCallback(
    (index: number) => applyCopyDown(copyVictimDown(entriesRef.current, index)),
    [applyCopyDown],
  );
  const handleCopyReceiverDown = useCallback(
    (index: number) => applyCopyDown(copyReceiverDown(entriesRef.current, index)),
    [applyCopyDown],
  );

  const activeDialogEntry =
    ownerDialogState !== null ? financialTransfers[ownerDialogState.index] || null : null;

  const hierarchyMeta = useMemo(() => {
    const byId = new Map(financialTransfers.map((item) => [item.clientId, item]));
    const childCounters = new Map<string, number>();
    const meta = new Map<
      string,
      { stepLabel: string; depth: number; parentStepLabel: string | null }
    >();
    let rootSeq = 0;

    for (const item of financialTransfers) {
      const parentId = item.isTransit ? item.parentClientId || null : null;
      const parentEntry = parentId && parentId !== item.clientId ? byId.get(parentId) : undefined;
      if (!parentEntry) {
        rootSeq += 1;
        meta.set(item.clientId, { stepLabel: String(rootSeq), depth: 0, parentStepLabel: null });
      } else {
        const parentMeta = meta.get(parentEntry.clientId);
        const nextChildIdx = (childCounters.get(parentEntry.clientId) ?? 0) + 1;
        childCounters.set(parentEntry.clientId, nextChildIdx);
        const parentLabel = parentMeta?.stepLabel || String(rootSeq || 1);
        meta.set(item.clientId, {
          stepLabel: `${parentLabel}.${nextChildIdx}`,
          depth: Math.min((parentMeta?.depth ?? 0) + 1, 3),
          parentStepLabel: parentLabel,
        });
      }
    }

    return { meta, byId };
  }, [financialTransfers]);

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

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-2.5 bg-card border border-border px-3 py-1.5 rounded-xl shadow-sm">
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
        <div ref={transferContainerRef} className="space-y-3 animate-in fade-in-50 duration-200">
          {financialTransfers.map((entry, index) => {
            const nodeMeta = hierarchyMeta.meta.get(entry.clientId) || {
              stepLabel: String(index + 1),
              depth: 0,
              parentStepLabel: null,
            };
            const parentEntry = entry.parentClientId
              ? hierarchyMeta.byId.get(entry.parentClientId)
              : undefined;
            const victimPopoverOpen =
              activeTransferPopover?.index === index && activeTransferPopover.type === 'victimCard';
            const receiverPopoverOpen =
              activeTransferPopover?.index === index &&
              activeTransferPopover.type === 'receiverCard';
            return (
              <TransferBlock
                key={entry.clientId}
                entry={entry}
                index={index}
                stepLabel={nodeMeta.stepLabel}
                parentStepLabel={nodeMeta.parentStepLabel}
                depth={nodeMeta.depth}
                parentReceiverFilled={Boolean(parentEntry?.receiverCardNumber)}
                isCollapsed={collapsedRowIds.has(entry.clientId)}
                canDelete={index > 0 || Boolean(entry.isTransit)}
                victimPopoverOpen={victimPopoverOpen}
                receiverPopoverOpen={receiverPopoverOpen}
                filteredVictimCards={victimPopoverOpen ? filteredVictimCards : EMPTY_CARDS}
                filteredReceiverCards={receiverPopoverOpen ? filteredReceiverCards : EMPTY_CARDS}
                allBanks={allBanks}
                allProviders={allProviders}
                excludeAppId={excludeAppId}
                onToggle={toggleRowCollapsed}
                onUpdateTransferEntry={onUpdateTransferEntry}
                onAddTransitStep={handleAddTransit}
                onSyncTransitSenderFromParent={onSyncTransitSenderFromParent}
                onRemoveTransferEntry={onRemoveTransferEntry}
                onFillApplicantName={onFillApplicantName}
                onCopyVictimDown={handleCopyVictimDown}
                onCopyReceiverDown={handleCopyReceiverDown}
                setActiveTransferPopover={setActiveTransferPopover}
                setOwnerDialogState={setOwnerDialogState}
              />
            );
          })}

          <Button
            type="button"
            variant="outline"
            onClick={handleAddBlock}
            className="w-full border-dashed py-4 text-xs font-semibold gap-1.5 border-primary/40 hover:border-primary text-primary hover:bg-primary/5 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Yangi o‘tkazma qo‘shish
          </Button>
        </div>
      )}

      {/* Karta egasi va Kartaga bog'langan telefon egasi dialogi */}
      <TransferPartyOwnerDialog
        open={Boolean(ownerDialogState && activeDialogEntry)}
        onOpenChange={(open) => {
          if (!open) setOwnerDialogState(null);
        }}
        mode={ownerDialogState?.mode || 'card-owner'}
        roleLabel={
          ownerDialogState?.side === 'receiver'
            ? activeDialogEntry?.isTransit
              ? 'Keyingi qabul qiluvchi (Tranzit)'
              : 'Qabul qiluvchi (Firibgar)'
            : activeDialogEntry?.isTransit
              ? 'Jo‘natuvchi (Tranzit)'
              : 'Jabrlanuvchi kartasi'
        }
        cardNumber={
          ownerDialogState?.side === 'receiver'
            ? activeDialogEntry?.receiverCardNumber
            : activeDialogEntry?.victimCardNumber
        }
        cardFullNameHint={
          ownerDialogState?.side === 'receiver'
            ? activeDialogEntry?.receiverCardFullName
            : activeDialogEntry?.victimCardFullName
        }
        phoneNumber={
          ownerDialogState?.side === 'receiver'
            ? activeDialogEntry?.receiverCardPhone
            : activeDialogEntry?.victimCardPhone
        }
        phoneLinkType={
          ownerDialogState?.side === 'receiver'
            ? activeDialogEntry?.receiverCardPhoneLinkType
            : activeDialogEntry?.victimCardPhoneLinkType
        }
        initialOwner={
          ownerDialogState?.side === 'receiver'
            ? ownerDialogState.mode === 'phone-owner'
              ? activeDialogEntry?.receiverCardPhoneOwner
              : activeDialogEntry?.receiverCardOwner
            : ownerDialogState?.mode === 'phone-owner'
              ? activeDialogEntry?.victimCardPhoneOwner
              : activeDialogEntry?.victimCardOwner
        }
        cardOwnerPreset={
          ownerDialogState?.side === 'receiver'
            ? activeDialogEntry?.receiverCardOwner
            : activeDialogEntry?.victimCardOwner
        }
        applicantPreset={
          ownerDialogState?.side === 'victim' && !activeDialogEntry?.isTransit
            ? applicantOwnerPreset
            : null
        }
        districts={allDistricts}
        onSave={({ owner, phoneNumber, phoneLinkType }) => {
          if (!ownerDialogState || !activeDialogEntry) return;
          const { index, side, mode } = ownerDialogState;
          const isTransitEntry = Boolean(activeDialogEntry.isTransit);
          const ownerFullName = owner.fields.full_name?.trim() || '';
          if (side === 'victim') {
            if (mode === 'card-owner') {
              onUpdateTransferEntry(index, {
                victimCardOwner: owner,
                ...(!activeDialogEntry.victimCardFullName.trim() && ownerFullName
                  ? { victimCardFullName: ownerFullName.toUpperCase() }
                  : {}),
                ...(isTransitEntry ? { senderManuallyEdited: true } : {}),
              });
            } else {
              onUpdateTransferEntry(index, {
                victimCardPhoneOwner: owner,
                ...(phoneNumber !== undefined ? { victimCardPhone: phoneNumber } : {}),
                ...(phoneLinkType !== undefined ? { victimCardPhoneLinkType: phoneLinkType } : {}),
                ...(isTransitEntry ? { senderManuallyEdited: true } : {}),
              });
            }
          } else {
            if (mode === 'card-owner') {
              onUpdateTransferEntry(index, {
                receiverCardOwner: owner,
                ...(!activeDialogEntry.receiverCardFullName.trim() && ownerFullName
                  ? { receiverCardFullName: ownerFullName.toUpperCase() }
                  : {}),
              });
            } else {
              onUpdateTransferEntry(index, {
                receiverCardPhoneOwner: owner,
                ...(phoneNumber !== undefined ? { receiverCardPhone: phoneNumber } : {}),
                ...(phoneLinkType !== undefined
                  ? { receiverCardPhoneLinkType: phoneLinkType }
                  : {}),
              });
            }
          }
        }}
      />
    </div>
  );
});
