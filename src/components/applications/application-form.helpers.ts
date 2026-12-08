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
