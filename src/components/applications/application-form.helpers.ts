import type {
  FinancialTransferEntry,
  NonCardDamageEntry,
} from '@/components/applications/application-form.types';
import {
  type CitizenEditorValue,
  citizenToEditorValue,
  hasAnyCitizenField,
} from '@/components/cards/citizen-inline-editor';
import type { Card, CardPhoneLinkType } from '@/types/models';

let transferClientIdCounter = 0;

export const nextTransferClientId = (): string =>
  `ft_${Date.now().toString(36)}_${(++transferClientIdCounter).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

export const createDefaultTransferEntry = (
  overrides?: Partial<FinancialTransferEntry>,
): FinancialTransferEntry => ({
  clientId: nextTransferClientId(),
  victimCardId: null,
  victimCardNumber: '',
  victimCardFullName: '',
  victimBankName: '',
  victimCardOwner: null,
  victimCardPhone: '',
  victimCardPhoneLinkType: 'SMS_INFORMING',
  victimCardPhoneOwner: null,
  transferId: null,
  transactionId: '',
  terminalId: '',
  merchantId: '',
  amount: '',
  currency: 'UZS',
  providerId: null,
  providerName: '',
  transferDate: '',
  transferTime: '',
  destinationType: 'CARD',
  destinationPlatform: '',
  destinationValue: '',
  destinationLabel: '',
  receiverCardId: null,
  receiverCardNumber: '',
  receiverCardFullName: '',
  receiverBankName: '',
  receiverCardOwner: null,
  receiverCardPhone: '',
  receiverCardPhoneLinkType: 'SMS_INFORMING',
  receiverCardPhoneOwner: null,
  isTransit: false,
  parentClientId: null,
  parentTransferId: null,
  senderManuallyEdited: false,
  ...overrides,
});

export function buildCardOwnerAndPhonePayload(
  owner?: CitizenEditorValue | null,
  phoneNumber?: string,
  phoneLinkType?: CardPhoneLinkType,
  phoneOwner?: CitizenEditorValue | null,
) {
  const cleanPhone = (phoneNumber || '').replace(/\D/g, '');
  const hasOwnerFields = Boolean(owner && !owner.detach && hasAnyCitizenField(owner.fields));
  const hasPhoneOwnerFields = Boolean(
    phoneOwner && !phoneOwner.detach && hasAnyCitizenField(phoneOwner.fields),
  );
  return {
    owner_citizen_id: owner?.detach ? null : owner?.citizenId || undefined,
    owner: hasOwnerFields ? owner!.fields : undefined,
    detach_owner: owner?.detach ? true : undefined,
    phone_number: cleanPhone.length >= 7 ? cleanPhone : undefined,
    phone_link_type: cleanPhone.length >= 7 ? phoneLinkType || 'SMS_INFORMING' : undefined,
    phone_owner_citizen_id:
      cleanPhone.length >= 7
        ? phoneOwner?.detach
          ? null
          : phoneOwner?.citizenId || undefined
        : undefined,
    phone_owner: cleanPhone.length >= 7 && hasPhoneOwnerFields ? phoneOwner!.fields : undefined,
    phone_detach_owner: cleanPhone.length >= 7 && phoneOwner?.detach ? true : undefined,
  };
}

export function extractCardHydrationMeta(card?: Card | null) {
  const primaryPhone =
    card?.card_phones?.find((cp) => cp.is_active) || card?.card_phones?.[0] || null;
  return {
    owner: card?.citizen ? citizenToEditorValue(card.citizen) : null,
    phone: primaryPhone?.phone?.phone_number || '',
    phoneLinkType: (primaryPhone?.link_type || 'SMS_INFORMING') as CardPhoneLinkType,
    phoneOwner: primaryPhone?.phone?.citizen
      ? citizenToEditorValue(primaryPhone.phone.citizen)
      : null,
  };
}

export function sanitizeRestoredTransfers(
  rawList: FinancialTransferEntry[],
): FinancialTransferEntry[] {
  const seenIds = new Set<string>();
  let firstSanitizedId: string | null = null;
  return rawList.map((item, idx) => {
    let cid = item.clientId;
    if (!cid || seenIds.has(cid)) {
      cid = nextTransferClientId();
    }
    seenIds.add(cid);
    if (idx === 0) {
      firstSanitizedId = cid;
    }
    const parentCid =
      item.isTransit && item.parentClientId && item.parentClientId !== cid
        ? item.parentClientId
        : item.isTransit && idx > 0
          ? firstSanitizedId && firstSanitizedId !== cid
            ? firstSanitizedId
            : null
          : null;
    return {
      ...item,
      clientId: cid,
      parentClientId: parentCid,
    };
  });
}

export function collectDescendantClientIds(
  list: FinancialTransferEntry[],
  rootClientId: string,
): Set<string> {
  const toRemove = new Set<string>([rootClientId]);
  let added = true;
  while (added) {
    added = false;
    for (const item of list) {
      if (
        item.parentClientId &&
        toRemove.has(item.parentClientId) &&
        !toRemove.has(item.clientId)
      ) {
        toRemove.add(item.clientId);
        added = true;
      }
    }
  }
  return toRemove;
}

export function findSubtreeEndIndex(list: FinancialTransferEntry[], parentIdx: number): number {
  const parent = list[parentIdx];
  if (!parent) return parentIdx;
  const subtreeIds = new Set<string>([parent.clientId]);
  let endIdx = parentIdx;
  for (let i = parentIdx + 1; i < list.length; i++) {
    const item = list[i];
    if (item.parentClientId && subtreeIds.has(item.parentClientId)) {
      subtreeIds.add(item.clientId);
      endIdx = i;
    } else {
      break;
    }
  }
  return endIdx;
}

export function orderTransfersInTreeOrder(
  list: FinancialTransferEntry[],
): FinancialTransferEntry[] {
  if (list.length <= 1) return list;
  const byId = new Map(list.map((item) => [item.clientId, item]));
  const childrenMap = new Map<string, FinancialTransferEntry[]>();
  const roots: FinancialTransferEntry[] = [];

  for (const item of list) {
    const parentId = item.isTransit ? item.parentClientId : null;
    if (parentId && byId.has(parentId) && parentId !== item.clientId) {
      const arr = childrenMap.get(parentId) || [];
      arr.push(item);
      childrenMap.set(parentId, arr);
    } else {
      roots.push(item);
    }
  }

  const ordered: FinancialTransferEntry[] = [];
  const visited = new Set<string>();
  const visit = (node: FinancialTransferEntry) => {
    if (visited.has(node.clientId)) return;
    visited.add(node.clientId);
    ordered.push(node);
    for (const child of childrenMap.get(node.clientId) || []) {
      visit(child);
    }
  };
  for (const r of roots) visit(r);
  for (const item of list) visit(item);
  return ordered;
}

export const SENDER_SYNC_FIELDS: ReadonlyArray<keyof FinancialTransferEntry> = [
  'victimCardId',
  'victimCardNumber',
  'victimCardFullName',
  'victimBankName',
  'victimCardOwner',
  'victimCardPhone',
  'victimCardPhoneLinkType',
  'victimCardPhoneOwner',
  'senderGroupKey',
];

export function cloneTransferWithSameSender(
  source: FinancialTransferEntry,
): FinancialTransferEntry {
  const groupKey = source.senderGroupKey || source.clientId;
  return createDefaultTransferEntry({
    senderGroupKey: groupKey,
    victimCardId: source.victimCardId,
    victimCardNumber: source.victimCardNumber,
    victimCardFullName: source.victimCardFullName,
    victimBankName: source.victimBankName,
    victimCardOwner: source.victimCardOwner ?? null,
    victimCardPhone: source.victimCardPhone || '',
    victimCardPhoneLinkType: source.victimCardPhoneLinkType || 'SMS_INFORMING',
    victimCardPhoneOwner: source.victimCardPhoneOwner ?? null,
    currency: source.currency || 'UZS',
    isTransit: Boolean(source.isTransit),
    parentClientId: source.parentClientId ?? null,
    parentTransferId: source.parentTransferId ?? null,
    senderManuallyEdited: Boolean(source.senderManuallyEdited),
  });
}

export function cloneTransferWithSameParties(
  source: FinancialTransferEntry,
): FinancialTransferEntry {
  const groupKey = source.senderGroupKey || source.clientId;
  return createDefaultTransferEntry({
    senderGroupKey: groupKey,
    victimCardId: source.victimCardId,
    victimCardNumber: source.victimCardNumber,
    victimCardFullName: source.victimCardFullName,
    victimBankName: source.victimBankName,
    victimCardOwner: source.victimCardOwner ?? null,
    victimCardPhone: source.victimCardPhone || '',
    victimCardPhoneLinkType: source.victimCardPhoneLinkType || 'SMS_INFORMING',
    victimCardPhoneOwner: source.victimCardPhoneOwner ?? null,
    currency: source.currency || 'UZS',
    providerId: source.providerId,
    providerName: source.providerName,
    destinationType: source.destinationType || 'CARD',
    destinationPlatform: source.destinationPlatform || '',
    destinationValue: source.destinationValue || '',
    destinationLabel: source.destinationLabel || '',
    receiverCardId: source.receiverCardId,
    receiverCardNumber: source.receiverCardNumber,
    receiverCardFullName: source.receiverCardFullName,
    receiverBankName: source.receiverBankName,
    receiverCardOwner: source.receiverCardOwner ?? null,
    receiverCardPhone: source.receiverCardPhone || '',
    receiverCardPhoneLinkType: source.receiverCardPhoneLinkType || 'SMS_INFORMING',
    receiverCardPhoneOwner: source.receiverCardPhoneOwner ?? null,
    isTransit: Boolean(source.isTransit),
    parentClientId: source.parentClientId ?? null,
    parentTransferId: source.parentTransferId ?? null,
    senderManuallyEdited: Boolean(source.senderManuallyEdited),
  });
}

export interface ParsedExcelTransferRow {
  senderCardNumber?: string;
  receiverCardNumber: string;
  amount: string;
  transferDate: string;
  transferTime: string;
  transactionId: string;
  terminalId?: string;
  merchantId?: string;
}

function formatCardDigits16(digits: string): string {
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
}

export function parseExcelTransferRows(rawText: string): ParsedExcelTransferRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const results: ParsedExcelTransferRow[] = [];

  for (const line of lines) {
    const cells = line.includes('\t')
      ? line
          .split('\t')
          .map((c) => c.trim())
          .filter(Boolean)
      : line
          .split(/\s{2,}/)
          .map((c) => c.trim())
          .filter(Boolean);

    if (cells.length === 0) continue;

    const cards: string[] = [];
    let amount = '';
    let transferDate = '';
    let transferTime = '';
    const extraIds: string[] = [];

    for (const cell of cells) {
      const digitsOnly = cell.replace(/\D/g, '');
      // 16-digit card number
      if (/^\d{16}$/.test(digitsOnly) && !cell.includes(',') && !cell.includes('.')) {
        cards.push(formatCardDigits16(digitsOnly));
        continue;
      }

      // DateTime: YYYY-MM-DD HH:MM(:SS) or DD.MM.YYYY HH:MM(:SS)
      const isoMatch = cell.match(/(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{2}):(\d{2}))?/);
      if (isoMatch) {
        transferDate = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
        if (isoMatch[4] && isoMatch[5]) {
          transferTime = `${isoMatch[4]}:${isoMatch[5]}`;
        }
        continue;
      }
      const dotMatch = cell.match(/(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2}))?/);
      if (dotMatch) {
        transferDate = `${dotMatch[3]}-${dotMatch[2]}-${dotMatch[1]}`;
        if (dotMatch[4] && dotMatch[5]) {
          transferTime = `${dotMatch[4]}:${dotMatch[5]}`;
        }
        continue;
      }

      // Amount: e.g. "2 758 000,00" or "2758000" or "12,237,400.00"
      if (
        !amount &&
        /^[\d\s.,]+$/.test(cell) &&
        (cell.includes(' ') || cell.includes(',') || cell.includes('.') || digitsOnly.length <= 7)
      ) {
        const cleaned = cell
          .replace(/\s+/g, '')
          .replace(/,(\d{2})$/, '.$1')
          .replace(/,/g, '');
        const num = Number(cleaned);
        if (Number.isFinite(num) && num > 0) {
          amount = String(Math.round(num));
          continue;
        }
      }

      // Transaction / Terminal / Merchant IDs (6-16 chars alphanumeric or digits)
      if (/^[A-Za-z0-9]{6,16}$/.test(cell) && /\d/.test(cell) && !/^\d{16}$/.test(digitsOnly)) {
        extraIds.push(cell);
      }
    }

    const terminalId = extraIds.length >= 2 ? extraIds[0] : '';
    const merchantId = extraIds.length >= 2 ? extraIds[1] : '';
    const transactionId = extraIds.length === 1 ? extraIds[0] : extraIds[2] || '';

    if (cards.length > 0 || amount || transferDate || extraIds.length > 0) {
      results.push({
        senderCardNumber: cards.length >= 2 ? cards[0] : undefined,
        receiverCardNumber: cards.length >= 2 ? cards[cards.length - 1] : cards[0] || '',
        amount,
        transferDate,
        transferTime,
        transactionId,
        ...(terminalId ? { terminalId } : {}),
        ...(merchantId ? { merchantId } : {}),
      });
    }
  }

  return results;
}

export interface TransferRowItem {
  entry: FinancialTransferEntry;
  index: number;
  stepLabel: string;
  depth: number;
  parentStepLabel: string | null;
}

export interface TransferSenderGroup {
  groupId: string;
  isTransit: boolean;
  parentClientId: string | null;
  depth: number;
  parentStepLabel: string | null;
  leadEntry: FinancialTransferEntry;
  leadIndex: number;
  rows: TransferRowItem[];
}

export function groupTransfersIntoSenderGroups(
  transfers: FinancialTransferEntry[],
  hierarchyMeta: Map<string, { stepLabel: string; depth: number; parentStepLabel: string | null }>,
): TransferSenderGroup[] {
  const groups: TransferSenderGroup[] = [];
  const groupLookup = new Map<string, TransferSenderGroup>();

  transfers.forEach((entry, index) => {
    const meta = hierarchyMeta.get(entry.clientId) || {
      stepLabel: String(index + 1),
      depth: 0,
      parentStepLabel: null,
    };
    const isTransit = Boolean(entry.isTransit);
    const parentClientId = isTransit ? entry.parentClientId || null : null;
    const senderDigits = (entry.victimCardNumber || '').replace(/\D/g, '');

    let groupKey: string;
    if (isTransit && parentClientId) {
      groupKey = `transit:${parentClientId}:${senderDigits || entry.senderGroupKey || 'default'}`;
    } else if (senderDigits.length >= 4) {
      groupKey = `root:card:${senderDigits}`;
    } else if (entry.senderGroupKey) {
      groupKey = `root:group:${entry.senderGroupKey}`;
    } else {
      groupKey = `root:single:${entry.clientId}`;
    }

    let existing = groupLookup.get(groupKey);
    if (!existing) {
      existing = {
        groupId: groupKey,
        isTransit,
        parentClientId,
        depth: meta.depth,
        parentStepLabel: meta.parentStepLabel,
        leadEntry: entry,
        leadIndex: index,
        rows: [],
      };
      groupLookup.set(groupKey, existing);
      groups.push(existing);
    }

    existing.rows.push({
      entry,
      index,
      stepLabel: meta.stepLabel,
      depth: meta.depth,
      parentStepLabel: meta.parentStepLabel,
    });
  });

  return groups;
}

let damageClientIdCounter = 0;

export const nextDamageClientId = (suffix?: string | number): string =>
  suffix !== undefined
    ? `ncd_${++damageClientIdCounter}_${suffix}`
    : `ncd_${Date.now().toString(36)}_${(++damageClientIdCounter).toString(36)}`;

export const createDefaultNonCardDamageEntry = (): NonCardDamageEntry => ({
  clientId: nextDamageClientId(),
  damageType: 'ONLINE_CREDIT',
  organizationName: '',
  amount: '',
  currency: 'UZS',
  contractNumber: '',
  damageDate: '',
  description: '',
  recipientInfo: '',
});
