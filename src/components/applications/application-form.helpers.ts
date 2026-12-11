import type {
  FinancialTransferEntry,
  NonCardDamageEntry,
} from '@/components/applications/application-form.types';
import {
  type CitizenEditorValue,
  citizenToEditorValue,
  hasAnyCitizenField,
} from '@/components/cards/citizen-inline-editor';
import type {
  ApplicationDamage,
  Card,
  CardPhoneLinkType,
  Transfer,
  TransferDestinationType,
} from '@/types/models';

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

export function hydrateTransfersFromApi(transfers?: Transfer[] | null): FinancialTransferEntry[] {
  if (!Array.isArray(transfers) || transfers.length === 0) {
    return [createDefaultTransferEntry()];
  }
  const transferIdToClientId = new Map<string, string>();
  const rawEntries: FinancialTransferEntry[] = transfers.map((t) => {
    const cid = nextTransferClientId();
    if (t.id) transferIdToClientId.set(t.id, cid);
    const sc = t.sender_card;
    const rc = t.receiver_card;
    const scMeta = extractCardHydrationMeta(sc);
    const rcMeta = extractCardHydrationMeta(rc);
    const destType: TransferDestinationType = t.destination_type || 'CARD';
    return {
      clientId: cid,
      victimCardId: sc?.id || null,
      victimCardNumber: sc?.card_number || '',
      victimCardFullName: sc?.full_name || '',
      victimBankName: sc?.bank?.name || '',
      victimCardOwner: scMeta.owner,
      victimCardPhone: scMeta.phone,
      victimCardPhoneLinkType: scMeta.phoneLinkType,
      victimCardPhoneOwner: scMeta.phoneOwner,
      transferId: t.id || null,
      transactionId: t.transaction_id || '',
      terminalId: t.terminal_id || '',
      merchantId: t.merchant_id || '',
      amount: t.amount != null ? String(t.amount) : '',
      currency: t.currency || 'UZS',
      providerId: t.payment_provider?.id || t.payment_provider_id || null,
      providerName: t.payment_provider?.name || '',
      transferDate: t.transfer_date || '',
      transferTime: t.transfer_time || '',
      destinationType: destType,
      destinationPlatform:
        destType === 'CARD'
          ? ''
          : t.receiver_identifier?.type_label ||
            (typeof t.destination_details?.platform === 'string'
              ? t.destination_details.platform
              : '') ||
            '',
      destinationValue:
        destType === 'CARD'
          ? ''
          : t.receiver_identifier?.raw_value ||
            (typeof t.destination_details?.value === 'string' ? t.destination_details.value : '') ||
            t.destination_label ||
            '',
      destinationLabel: t.destination_label || '',
      receiverCardId: rc?.id || null,
      receiverCardNumber: rc?.card_number || '',
      receiverCardFullName: rc?.full_name || '',
      receiverBankName: rc?.bank?.name || '',
      receiverCardOwner: rcMeta.owner,
      receiverCardPhone: rcMeta.phone,
      receiverCardPhoneLinkType: rcMeta.phoneLinkType,
      receiverCardPhoneOwner: rcMeta.phoneOwner,
      isTransit: Boolean(t.is_transit),
      parentTransferId: t.parent_transfer_id || null,
      parentClientId: null,
      senderManuallyEdited: false,
    };
  });

  const resolved = rawEntries.map((item) => ({
    ...item,
    parentClientId:
      item.isTransit && item.parentTransferId
        ? transferIdToClientId.get(item.parentTransferId) || null
        : null,
  }));
  return orderTransfersInTreeOrder(resolved);
}

export function serializeTransfersForApi(
  entries: FinancialTransferEntry[],
  hasFinancialLoss: boolean,
): Record<string, unknown>[] {
  if (!hasFinancialLoss) return [];
  const byClientId = new Map(entries.map((e) => [e.clientId, e]));
  const result: Record<string, unknown>[] = [];

  for (const entry of entries) {
    const destType: TransferDestinationType = entry.destinationType || 'CARD';
    const hasMeaningful =
      Boolean(entry.amount.trim()) ||
      Boolean(entry.victimCardNumber.replace(/\D/g, '')) ||
      Boolean(entry.receiverCardNumber.replace(/\D/g, '')) ||
      Boolean(entry.destinationValue?.trim()) ||
      Boolean(entry.transactionId?.trim());
    if (!hasMeaningful) continue;

    const cleanAmount = entry.amount.replace(/\s+/g, '').replace(/,/g, '');
    const senderDigits = entry.victimCardNumber.replace(/\D/g, '');
    const receiverDigits = entry.receiverCardNumber.replace(/\D/g, '');
    const parentEntry =
      entry.isTransit && entry.parentClientId ? byClientId.get(entry.parentClientId) : undefined;

    result.push({
      transfer_id: entry.transferId || undefined,
      client_key: entry.clientId,
      parent_client_key: entry.isTransit && entry.parentClientId ? entry.parentClientId : undefined,
      parent_transfer_id:
        entry.isTransit && (parentEntry?.transferId || entry.parentTransferId)
          ? parentEntry?.transferId || entry.parentTransferId
          : undefined,
      is_transit: Boolean(entry.isTransit),
      amount: cleanAmount || 0,
      currency: entry.currency || 'UZS',
      transaction_id: entry.transactionId?.trim() || undefined,
      terminal_id: entry.terminalId?.trim() || undefined,
      merchant_id: entry.merchantId?.trim() || undefined,
      payment_provider_id: entry.providerId || undefined,
      payment_provider_name: entry.providerName?.trim() || undefined,
      transfer_date: entry.transferDate || undefined,
      transfer_time: entry.transferTime || undefined,
      sender_card_id: entry.victimCardId || undefined,
      sender_card_number: senderDigits || undefined,
      sender_card_full_name: entry.victimCardFullName.trim() || undefined,
      sender_bank_name: entry.victimBankName.trim() || undefined,
      ...(() => {
        const meta = buildCardOwnerAndPhonePayload(
          entry.victimCardOwner,
          entry.victimCardPhone,
          entry.victimCardPhoneLinkType,
          entry.victimCardPhoneOwner,
        );
        return {
          sender_owner_citizen_id: meta.owner_citizen_id,
          sender_owner: meta.owner,
          sender_detach_owner: meta.detach_owner,
          sender_phone_number: meta.phone_number,
          sender_phone_link_type: meta.phone_link_type,
          sender_phone_owner_citizen_id: meta.phone_owner_citizen_id,
          sender_phone_owner: meta.phone_owner,
          sender_phone_detach_owner: meta.phone_detach_owner,
        };
      })(),
      destination_type: destType,
      ...(destType === 'CARD'
        ? {
            receiver_card_id: entry.receiverCardId || undefined,
            receiver_card_number: receiverDigits || undefined,
            receiver_card_full_name: entry.receiverCardFullName.trim() || undefined,
            receiver_bank_name: entry.receiverBankName.trim() || undefined,
            ...(() => {
              const meta = buildCardOwnerAndPhonePayload(
                entry.receiverCardOwner,
                entry.receiverCardPhone,
                entry.receiverCardPhoneLinkType,
                entry.receiverCardPhoneOwner,
              );
              return {
                receiver_owner_citizen_id: meta.owner_citizen_id,
                receiver_owner: meta.owner,
                receiver_detach_owner: meta.detach_owner,
                receiver_phone_number: meta.phone_number,
                receiver_phone_link_type: meta.phone_link_type,
                receiver_phone_owner_citizen_id: meta.phone_owner_citizen_id,
                receiver_phone_owner: meta.phone_owner,
                receiver_phone_detach_owner: meta.phone_detach_owner,
              };
            })(),
          }
        : {
            destination_platform: entry.destinationPlatform?.trim() || undefined,
            destination_value: entry.destinationValue?.trim() || undefined,
            destination_label:
              [entry.destinationPlatform?.trim(), entry.destinationValue?.trim()]
                .filter(Boolean)
                .join(': ') || undefined,
          }),
    });
  }
  return result;
}

export function hydrateDamagesFromApi(damages?: ApplicationDamage[] | null): NonCardDamageEntry[] {
  if (!Array.isArray(damages) || damages.length === 0) {
    return [createDefaultNonCardDamageEntry()];
  }
  return damages.map((d, idx) => ({
    clientId: nextDamageClientId(idx),
    damageType: d.damage_type || 'ONLINE_CREDIT',
    organizationName: d.organization_name || d.bank?.name || d.payment_provider?.name || '',
    amount: d.amount != null ? String(d.amount) : '',
    currency: d.currency || 'UZS',
    contractNumber: d.contract_number || '',
    damageDate: d.damage_date || '',
    description: d.description || '',
    recipientInfo: d.recipient_info || '',
  }));
}

export function serializeDamagesForApi(
  damages: NonCardDamageEntry[],
  hasNonCardDamage: boolean,
): Record<string, unknown>[] {
  if (!hasNonCardDamage) return [];
  return damages
    .filter((d) => Number(d.amount.replace(/\s+/g, '').replace(/,/g, '')) > 0)
    .map((d) => ({
      damage_type: d.damageType,
      organization_name: d.organizationName.trim() || undefined,
      amount: Number(d.amount.replace(/\s+/g, '').replace(/,/g, '')),
      currency: d.currency || 'UZS',
      contract_number: d.contractNumber.trim() || undefined,
      damage_date: d.damageDate || undefined,
      description: d.description.trim() || undefined,
      recipient_info: d.recipientInfo?.trim() || undefined,
    }));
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
