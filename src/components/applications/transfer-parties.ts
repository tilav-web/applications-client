import {
  collectDescendantClientIds,
  createDefaultTransferEntry,
  nextTransferClientId,
} from './application-form.helpers';
import type { FinancialTransferEntry } from './application-form.types';

/*
 * "Kartalar + jadval" ko'rinishi uchun tomonlar (party) modeli.
 *
 * Ma'lumot hamon bitta tekis ro'yxatda (har bir o'tkazma — bitta qator, ichida jo'natuvchi va
 * qabul qiluvchining to'liq maydonlari) saqlanadi, API serializatsiyasi o'zgarmaydi.
 * Tomonlar shu qatorlardan hosil qilinadi:
 *  - Jabrlanuvchi kartasi (J1, J2…) — tranzit bo'lmagan qatorlarning jo'natuvchisi;
 *  - Qabul qiluvchi (F1, F2…) — barcha qatorlarning qabul qiluvchisi (karta/kripto/hisob/naqd).
 * Tranzit qator — jo'natuvchisi qabul qiluvchilardan biri bo'lgan qator (pul firibgar
 * kartasidan keyingisiga o'tgan). Panelda tomon tahrirlansa, o'sha tomonni ishlatayotgan barcha
 * qatorlar birdaniga yangilanadi.
 */

export type TransferPartySide = 'victim' | 'receiver';

export interface TransferParty {
  key: string;
  side: TransferPartySide;
  /** J1, J2… yoki F1, F2… */
  label: string;
  /** Panel uchun barqaror React kaliti (birinchi qatorning clientId si). */
  stableKey: string;
  leadIndex: number;
  leadEntry: FinancialTransferEntry;
  /** Shu tomon (o'z tomonida) ishtirok etgan qatorlar. */
  clientIds: string[];
  indices: number[];
  /** Faqat qabul qiluvchi uchun: shu tomondan keyingi kartaga o'tgan tranzit qatorlar. */
  outgoingTransitIndices: number[];
}

export interface TransferPartiesModel {
  victims: TransferParty[];
  receivers: TransferParty[];
  byKey: Map<string, TransferParty>;
  /** Har bir qator uchun: kimdan (party key) va kimga (party key). */
  rowParties: Map<string, { fromKey: string; toKey: string }>;
}

export const NEW_VICTIM_OPTION = '__new_victim__';
export const NEW_RECEIVER_OPTION = '__new_receiver__';

const VICTIM_FIELDS = [
  'victimCardId',
  'victimCardNumber',
  'victimCardFullName',
  'victimBankName',
  'victimCardOwner',
  'victimCardPhone',
  'victimCardPhoneLinkType',
  'victimCardPhoneOwner',
] as const satisfies ReadonlyArray<keyof FinancialTransferEntry>;

const RECEIVER_FIELDS = [
  'destinationType',
  'destinationPlatform',
  'destinationValue',
  'destinationLabel',
  'receiverCardId',
  'receiverCardNumber',
  'receiverCardFullName',
  'receiverBankName',
  'receiverCardOwner',
  'receiverCardPhone',
  'receiverCardPhoneLinkType',
  'receiverCardPhoneOwner',
] as const satisfies ReadonlyArray<keyof FinancialTransferEntry>;

/** Qabul qiluvchi karta maydoni → tranzit qatordagi jo'natuvchi maydoni. */
const RECEIVER_TO_SENDER_FIELD: Partial<
  Record<keyof FinancialTransferEntry, keyof FinancialTransferEntry>
> = {
  receiverCardId: 'victimCardId',
  receiverCardNumber: 'victimCardNumber',
  receiverCardFullName: 'victimCardFullName',
  receiverBankName: 'victimBankName',
  receiverCardOwner: 'victimCardOwner',
  receiverCardPhone: 'victimCardPhone',
  receiverCardPhoneLinkType: 'victimCardPhoneLinkType',
  receiverCardPhoneOwner: 'victimCardPhoneOwner',
};

const digitsOf = (val?: string | null) => (val || '').replace(/\D/g, '');

export function victimPartyKey(entry: FinancialTransferEntry): string {
  const digits = digitsOf(entry.victimCardNumber);
  if (digits.length === 16) return `v:card:${digits}`;
  return `v:g:${entry.senderGroupKey || entry.clientId}`;
}

export function receiverPartyKey(entry: FinancialTransferEntry): string {
  const type = entry.destinationType || 'CARD';
  if (type === 'CARD') {
    const digits = digitsOf(entry.receiverCardNumber);
    if (digits.length === 16) return `r:card:${digits}`;
  } else {
    const value = (entry.destinationValue || '').trim().toLowerCase();
    if (value) {
      const platform = (entry.destinationPlatform || '').trim().toLowerCase();
      return `r:${type}:${platform}:${value}`;
    }
  }
  return `r:g:${entry.receiverGroupKey || entry.clientId}`;
}

/**
 * Tranzit qatorning jo'natuvchisi qaysi qabul qiluvchi tomon ekanini aniqlaydi:
 * to'liq karta raqami bo'lsa — shu karta, aks holda ota qatorning qabul qiluvchisi.
 */
export function transitSenderKey(
  entry: FinancialTransferEntry,
  byClientId: Map<string, FinancialTransferEntry>,
): string {
  const digits = digitsOf(entry.victimCardNumber);
  if (digits.length === 16) return `r:card:${digits}`;
  const parent =
    entry.parentClientId && entry.parentClientId !== entry.clientId
      ? byClientId.get(entry.parentClientId)
      : undefined;
  if (parent) return receiverPartyKey(parent);
  return `r:orphan:${entry.clientId}`;
}

function rowFromKey(
  entry: FinancialTransferEntry,
  byClientId: Map<string, FinancialTransferEntry>,
): string {
  return entry.isTransit ? transitSenderKey(entry, byClientId) : victimPartyKey(entry);
}

export function buildTransferParties(entries: FinancialTransferEntry[]): TransferPartiesModel {
  const byClientId = new Map(entries.map((e) => [e.clientId, e]));
  const victims: TransferParty[] = [];
  const receivers: TransferParty[] = [];
  const byKey = new Map<string, TransferParty>();
  const rowParties = new Map<string, { fromKey: string; toKey: string }>();

  const ensure = (
    side: TransferPartySide,
    key: string,
    entry: FinancialTransferEntry,
    index: number,
  ) => {
    let party = byKey.get(key);
    if (!party) {
      const list = side === 'victim' ? victims : receivers;
      party = {
        key,
        side,
        label: `${side === 'victim' ? 'J' : 'F'}${list.length + 1}`,
        stableKey: entry.clientId,
        leadIndex: index,
        leadEntry: entry,
        clientIds: [],
        indices: [],
        outgoingTransitIndices: [],
      };
      list.push(party);
      byKey.set(key, party);
    }
    return party;
  };

  entries.forEach((entry, index) => {
    const toKey = receiverPartyKey(entry);
    const fromKey = rowFromKey(entry, byClientId);
    rowParties.set(entry.clientId, { fromKey, toKey });

    if (!entry.isTransit) {
      const victim = ensure('victim', fromKey, entry, index);
      victim.clientIds.push(entry.clientId);
      victim.indices.push(index);
    }
    const receiver = ensure('receiver', toKey, entry, index);
    receiver.clientIds.push(entry.clientId);
    receiver.indices.push(index);
  });

  // Tranzit jo'natuvchilarni qabul qiluvchilarga bog'lash (qabul qiluvchilar to'liq yig'ilgach).
  entries.forEach((entry, index) => {
    if (!entry.isTransit) return;
    const fromKey = rowParties.get(entry.clientId)?.fromKey;
    const receiver = fromKey ? byKey.get(fromKey) : undefined;
    if (receiver?.side === 'receiver') receiver.outgoingTransitIndices.push(index);
  });

  return { victims, receivers, byKey, rowParties };
}

function pickFields<K extends keyof FinancialTransferEntry>(
  source: FinancialTransferEntry,
  fields: readonly K[],
): Pick<FinancialTransferEntry, K> {
  const out = {} as Pick<FinancialTransferEntry, K>;
  for (const field of fields) out[field] = source[field];
  return out;
}

function victimFieldsOf(source: FinancialTransferEntry): Partial<FinancialTransferEntry> {
  return {
    ...pickFields(source, VICTIM_FIELDS),
    senderGroupKey: source.senderGroupKey || source.clientId,
  };
}

function receiverFieldsOf(source: FinancialTransferEntry): Partial<FinancialTransferEntry> {
  return {
    ...pickFields(source, RECEIVER_FIELDS),
    receiverGroupKey: source.receiverGroupKey || source.clientId,
  };
}

function senderFieldsFromReceiver(source: FinancialTransferEntry): Partial<FinancialTransferEntry> {
  return {
    victimCardId: source.receiverCardId || null,
    victimCardNumber: source.receiverCardNumber || '',
    victimCardFullName: source.receiverCardFullName || '',
    victimBankName: source.receiverBankName || '',
    victimCardOwner: source.receiverCardOwner ?? null,
    victimCardPhone: source.receiverCardPhone || '',
    victimCardPhoneLinkType: source.receiverCardPhoneLinkType || 'SMS_INFORMING',
    victimCardPhoneOwner: source.receiverCardPhoneOwner ?? null,
  };
}

const EMPTY_VICTIM: Partial<FinancialTransferEntry> = {
  victimCardId: null,
  victimCardNumber: '',
  victimCardFullName: '',
  victimBankName: '',
  victimCardOwner: null,
  victimCardPhone: '',
  victimCardPhoneLinkType: 'SMS_INFORMING',
  victimCardPhoneOwner: null,
};

const EMPTY_RECEIVER: Partial<FinancialTransferEntry> = {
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
};

/** `rowClientId` ga ota bo'la oladigan (o'zi yoki o'z avlodi bo'lmagan) qatorni topadi. */
function findParentCandidate(
  list: FinancialTransferEntry[],
  receiverKey: string,
  rowClientId: string,
  excluded?: Set<string>,
): FinancialTransferEntry | undefined {
  const ownSubtree = collectDescendantClientIds(list, rowClientId);
  return list.find(
    (item) =>
      !ownSubtree.has(item.clientId) &&
      !excluded?.has(item.clientId) &&
      receiverPartyKey(item) === receiverKey,
  );
}

/** Jabrlanuvchi tomoni maydonlarini berilgan qatorlarda birdaniga yangilaydi. */
export function patchVictimParty(
  prev: FinancialTransferEntry[],
  clientIds: string[],
  patch: Partial<FinancialTransferEntry>,
): FinancialTransferEntry[] {
  if (clientIds.length === 0) return prev;
  const ids = new Set(clientIds);
  const lead = prev.find((item) => ids.has(item.clientId));
  if (!lead) return prev;
  // Karta raqami vaqtincha to'liq bo'lmay qolsa ham qatorlar bitta tomonda qolishi uchun.
  const senderGroupKey = lead.senderGroupKey || lead.clientId;
  return prev.map((item) =>
    ids.has(item.clientId) ? { ...item, ...patch, senderGroupKey } : item,
  );
}

/**
 * Qabul qiluvchi tomonini berilgan qatorlarda yangilaydi va shu tomondan chiqqan tranzit
 * qatorlarning jo'natuvchi maydonlarini ham sinxronlaydi.
 */
export function patchReceiverParty(
  prev: FinancialTransferEntry[],
  clientIds: string[],
  patch: Partial<FinancialTransferEntry>,
): FinancialTransferEntry[] {
  if (clientIds.length === 0) return prev;
  const ids = new Set(clientIds);
  const lead = prev.find((item) => ids.has(item.clientId));
  if (!lead) return prev;
  const byClientId = new Map(prev.map((e) => [e.clientId, e]));
  const keyBefore = receiverPartyKey(lead);
  const receiverGroupKey = lead.receiverGroupKey || lead.clientId;

  const senderPatch: Partial<FinancialTransferEntry> = {};
  for (const [field, value] of Object.entries(patch) as Array<
    [keyof FinancialTransferEntry, unknown]
  >) {
    const target = RECEIVER_TO_SENDER_FIELD[field];
    if (target) (senderPatch as Record<string, unknown>)[target] = value;
  }
  const syncTransit = Object.keys(senderPatch).length > 0;

  return prev.map((item) => {
    if (ids.has(item.clientId)) return { ...item, ...patch, receiverGroupKey };
    if (syncTransit && item.isTransit && transitSenderKey(item, byClientId) === keyBefore) {
      return { ...item, ...senderPatch, senderManuallyEdited: false };
    }
    return item;
  });
}

/** Qatorning "Kimdan" tomonini o'zgartiradi (jabrlanuvchi kartasi yoki tranzit qabul qiluvchi). */
export function setTransferSender(
  prev: FinancialTransferEntry[],
  rowClientId: string,
  fromKey: string,
): FinancialTransferEntry[] {
  const rowIdx = prev.findIndex((item) => item.clientId === rowClientId);
  if (rowIdx === -1) return prev;

  if (fromKey === NEW_VICTIM_OPTION) {
    return prev.map((item, idx) =>
      idx === rowIdx
        ? {
            ...item,
            ...EMPTY_VICTIM,
            senderGroupKey: nextTransferClientId(),
            isTransit: false,
            parentClientId: null,
            parentTransferId: null,
            senderManuallyEdited: false,
          }
        : item,
    );
  }

  const model = buildTransferParties(prev);
  const party = model.byKey.get(fromKey);
  if (!party) return prev;

  if (party.side === 'victim') {
    return prev.map((item, idx) =>
      idx === rowIdx
        ? {
            ...item,
            ...victimFieldsOf(party.leadEntry),
            isTransit: false,
            parentClientId: null,
            parentTransferId: null,
            senderManuallyEdited: false,
          }
        : item,
    );
  }

  const parent = findParentCandidate(prev, fromKey, rowClientId);
  if (!parent) return prev;
  return prev.map((item, idx) =>
    idx === rowIdx
      ? {
          ...item,
          ...senderFieldsFromReceiver(parent),
          senderGroupKey: undefined,
          isTransit: true,
          parentClientId: parent.clientId,
          parentTransferId: parent.transferId || null,
          senderManuallyEdited: false,
        }
      : item,
  );
}

/**
 * Qatorning "Kimga" tomonini o'zgartiradi. Shu qatordan chiqqan tranzit qatorlar imkon qadar
 * eski qabul qiluvchiga pul tushgan boshqa qatorga qayta bog'lanadi.
 */
export function setTransferReceiver(
  prev: FinancialTransferEntry[],
  rowClientId: string,
  toKey: string,
): FinancialTransferEntry[] {
  const rowIdx = prev.findIndex((item) => item.clientId === rowClientId);
  if (rowIdx === -1) return prev;
  const row = prev[rowIdx];

  let receiverPatch: Partial<FinancialTransferEntry>;
  if (toKey === NEW_RECEIVER_OPTION) {
    receiverPatch = { ...EMPTY_RECEIVER, receiverGroupKey: nextTransferClientId() };
  } else {
    const party = buildTransferParties(prev).byKey.get(toKey);
    if (!party || party.side !== 'receiver') return prev;
    receiverPatch = receiverFieldsOf(party.leadEntry);
  }

  const oldKey = receiverPartyKey(row);
  const next = prev.map((item, idx) => (idx === rowIdx ? { ...item, ...receiverPatch } : item));
  if (receiverPartyKey(next[rowIdx]) === oldKey) return next;

  return next.map((item) => {
    if (!item.isTransit || item.parentClientId !== rowClientId) return item;
    const alt = findParentCandidate(next, oldKey, item.clientId, new Set([rowClientId]));
    return alt
      ? { ...item, parentClientId: alt.clientId, parentTransferId: alt.transferId || null }
      : item;
  });
}

/** Oxirgi qatorning ikkala tomoni (va sanasi) bilan yangi tranzaksiya qo'shadi. */
export function appendTransactionLikeLast(
  prev: FinancialTransferEntry[],
): FinancialTransferEntry[] {
  const last = prev[prev.length - 1];
  if (!last) return [createDefaultTransferEntry()];
  return [
    ...prev,
    createDefaultTransferEntry({
      ...victimFieldsOf(last),
      ...receiverFieldsOf(last),
      senderGroupKey: last.isTransit ? undefined : last.senderGroupKey || last.clientId,
      currency: last.currency || 'UZS',
      providerId: last.providerId,
      providerName: last.providerName,
      transferDate: last.transferDate,
      isTransit: Boolean(last.isTransit),
      parentClientId: last.isTransit ? (last.parentClientId ?? null) : null,
      parentTransferId: last.isTransit ? (last.parentTransferId ?? null) : null,
      senderManuallyEdited: false,
    }),
  ];
}

/** Yangi (bo'sh) jabrlanuvchi kartasi bilan qator qo'shadi; qabul qiluvchi oxirgi qatordan olinadi. */
export function appendVictimParty(prev: FinancialTransferEntry[]): FinancialTransferEntry[] {
  const last = prev[prev.length - 1];
  return [
    ...prev,
    createDefaultTransferEntry({
      senderGroupKey: nextTransferClientId(),
      ...(last ? receiverFieldsOf(last) : {}),
      currency: last?.currency || 'UZS',
    }),
  ];
}

/** Yangi (bo'sh) qabul qiluvchi bilan qator qo'shadi; jo'natuvchi oxirgi jabrlanuvchi kartasi. */
export function appendReceiverParty(prev: FinancialTransferEntry[]): FinancialTransferEntry[] {
  const lastVictimRow = [...prev].reverse().find((item) => !item.isTransit);
  return [
    ...prev,
    createDefaultTransferEntry({
      ...(lastVictimRow ? victimFieldsOf(lastVictimRow) : {}),
      receiverGroupKey: nextTransferClientId(),
      currency: lastVictimRow?.currency || prev[prev.length - 1]?.currency || 'UZS',
    }),
  ];
}

/**
 * Qatorlarni o'chiradi. O'chgan qatordan chiqqan tranzit qatorlar shu qabul qiluvchiga pul
 * tushgan boshqa qatorga qayta bog'lanadi; bog'lanadigan joy qolmasa, ular ham o'chadi.
 */
export function removeTransfersWithReparent(
  prev: FinancialTransferEntry[],
  clientIdsToRemove: string[],
): FinancialTransferEntry[] {
  const byClientIdBefore = new Map(prev.map((e) => [e.clientId, e]));
  const removed = new Set(clientIdsToRemove);
  let list = prev;

  for (let guard = 0; guard <= prev.length; guard += 1) {
    const remaining = list.filter((item) => !removed.has(item.clientId));
    let changed = false;
    list = remaining.map((item) => {
      if (!item.isTransit || !item.parentClientId || !removed.has(item.parentClientId)) return item;
      const senderKey = transitSenderKey(item, byClientIdBefore);
      const alt = findParentCandidate(remaining, senderKey, item.clientId, removed);
      if (alt) {
        return { ...item, parentClientId: alt.clientId, parentTransferId: alt.transferId || null };
      }
      removed.add(item.clientId);
      changed = true;
      return item;
    });
    if (!changed) break;
  }

  const result = list.filter((item) => !removed.has(item.clientId));
  return result.length > 0 ? result : [createDefaultTransferEntry()];
}

/** Tomonni butunlay o'chirish uchun o'chiriladigan qatorlar (va ularning soni). */
export function collectPartyRemovalIds(
  entries: FinancialTransferEntry[],
  party: TransferParty,
): string[] {
  const ids = new Set(party.clientIds);
  if (party.side === 'receiver') {
    for (const idx of party.outgoingTransitIndices) {
      const row = entries[idx];
      if (row) ids.add(row.clientId);
    }
  }
  return Array.from(ids);
}

/** O'chirishda nechta qator ketishini sanaydi (qayta bog'lanmagan tranzit avlodlar ham kiradi). */
export function countRowsAffectedByRemoval(
  entries: FinancialTransferEntry[],
  clientIds: string[],
): number {
  const originalIds = new Set(entries.map((e) => e.clientId));
  const kept = removeTransfersWithReparent(entries, clientIds).filter((e) =>
    originalIds.has(e.clientId),
  ).length;
  return entries.length - kept;
}

/** Qabul qiluvchi kartadan keyingi (yangi) qabul qiluvchiga tranzit tranzaksiya qo'shadi. */
export function appendTransitFromReceiver(
  prev: FinancialTransferEntry[],
  receiverKey: string,
): FinancialTransferEntry[] {
  const parent = prev.find((item) => receiverPartyKey(item) === receiverKey);
  if (!parent) return prev;
  return [
    ...prev,
    createDefaultTransferEntry({
      ...senderFieldsFromReceiver(parent),
      receiverGroupKey: nextTransferClientId(),
      currency: parent.currency || 'UZS',
      transferDate: parent.transferDate,
      isTransit: true,
      parentClientId: parent.clientId,
      parentTransferId: parent.transferId || null,
      senderManuallyEdited: false,
    }),
  ];
}
