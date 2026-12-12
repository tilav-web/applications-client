import { type Dispatch, type SetStateAction, useMemo } from 'react';

import {
  cloneTransferWithSameParties,
  cloneTransferWithSameSender,
  collectDescendantClientIds,
  createDefaultTransferEntry,
  findSubtreeEndIndex,
  nextTransferClientId,
} from './application-form.helpers';
import type { FinancialTransferEntry } from './application-form.types';

/*
 * O'tkazmalar ro'yxati ustidagi sof (pure) amallar.
 * Ariza, jinoyat ishi va aniqlangan jinoyat formalari bir xil mantiqdan foydalanishi uchun
 * shu yerda yagona joyda saqlanadi.
 */

const RECEIVER_FIELDS: ReadonlyArray<keyof FinancialTransferEntry> = [
  'receiverCardId',
  'receiverCardNumber',
  'receiverCardFullName',
  'receiverBankName',
  'receiverCardOwner',
  'receiverCardPhone',
  'receiverCardPhoneLinkType',
  'receiverCardPhoneOwner',
];

function senderFieldsFromParentReceiver(
  parent: FinancialTransferEntry,
): Partial<FinancialTransferEntry> {
  return {
    victimCardId: parent.receiverCardId || null,
    victimCardNumber: parent.receiverCardNumber || '',
    victimCardFullName: parent.receiverCardFullName || '',
    victimBankName: parent.receiverBankName || '',
    victimCardOwner: parent.receiverCardOwner ?? null,
    victimCardPhone: parent.receiverCardPhone || '',
    victimCardPhoneLinkType: parent.receiverCardPhoneLinkType || 'SMS_INFORMING',
    victimCardPhoneOwner: parent.receiverCardPhoneOwner ?? null,
  };
}

/** Qatorni yangilaydi; qabul qiluvchi o'zgarsa, qo'lda tahrirlanmagan tranzit bolalariga ham uzatadi. */
export function updateTransferEntryAt(
  prev: FinancialTransferEntry[],
  index: number,
  patch: Partial<FinancialTransferEntry>,
): FinancialTransferEntry[] {
  const target = prev[index];
  if (!target) return prev;
  const updatedTarget: FinancialTransferEntry = { ...target, ...patch };
  const receiverChanged = RECEIVER_FIELDS.some((field) => field in patch);

  return prev.map((item, idx) => {
    if (idx === index) return updatedTarget;
    if (
      receiverChanged &&
      item.isTransit &&
      item.parentClientId === updatedTarget.clientId &&
      !item.senderManuallyEdited
    ) {
      return { ...item, ...senderFieldsFromParentReceiver(updatedTarget) };
    }
    return item;
  });
}

export function updateTransferRowsAt(
  prev: FinancialTransferEntry[],
  indices: number[],
  patch: Partial<FinancialTransferEntry>,
): FinancialTransferEntry[] {
  if (indices.length === 0) return prev;
  const indexSet = new Set(indices);
  return prev.map((item, idx) => (indexSet.has(idx) ? { ...item, ...patch } : item));
}

/** Manba qatorning jo'natuvchisi (va ixtiyoriy qabul qiluvchisi) bilan yangi qator qo'shadi. */
export function insertTransferWithSender(
  prev: FinancialTransferEntry[],
  sourceIndex: number,
  copyReceiver: boolean,
): FinancialTransferEntry[] {
  const source = prev[sourceIndex];
  if (!source) return prev;
  const groupKey = source.senderGroupKey || source.clientId;
  const cloned = copyReceiver
    ? cloneTransferWithSameParties(source)
    : cloneTransferWithSameSender(source);
  const insertAt = findSubtreeEndIndex(prev, sourceIndex) + 1;
  const next = prev.map((item, idx) =>
    idx === sourceIndex && !item.senderGroupKey ? { ...item, senderGroupKey: groupKey } : item,
  );
  next.splice(insertAt, 0, cloned);
  return next;
}

/** Qabul qiluvchi kartadan keyingi kartaga o'tgan pul uchun tranzit bosqich qo'shadi. */
export function insertTransitStep(
  prev: FinancialTransferEntry[],
  parentClientId: string,
): FinancialTransferEntry[] {
  const parentIdx = prev.findIndex((item) => item.clientId === parentClientId);
  if (parentIdx === -1) return prev;
  const parent = prev[parentIdx];
  const newTransit = createDefaultTransferEntry({
    isTransit: true,
    parentClientId: parent.clientId,
    parentTransferId: parent.transferId || null,
    senderManuallyEdited: false,
    ...senderFieldsFromParentReceiver(parent),
    currency: parent.currency || 'UZS',
  });
  const insertAt = findSubtreeEndIndex(prev, parentIdx) + 1;
  const next = [...prev];
  next.splice(insertAt, 0, newTransit);
  return next;
}

export function syncTransitSenderFromParent(
  prev: FinancialTransferEntry[],
  index: number,
): FinancialTransferEntry[] {
  const target = prev[index];
  if (!target?.parentClientId) return prev;
  const parent = prev.find((item) => item.clientId === target.parentClientId);
  if (!parent) return prev;
  return prev.map((item, idx) =>
    idx === index
      ? { ...item, ...senderFieldsFromParentReceiver(parent), senderManuallyEdited: false }
      : item,
  );
}

/** Qatorni va uning barcha tranzit avlodlarini o'chiradi; ro'yxat bo'sh qolmaydi. */
export function removeTransferWithDescendants(
  prev: FinancialTransferEntry[],
  index: number,
): FinancialTransferEntry[] {
  const target = prev[index];
  if (!target) return prev;
  const removeIds = collectDescendantClientIds(prev, target.clientId);
  const next = prev.filter((item) => !removeIds.has(item.clientId));
  return next.length > 0 ? next : [createDefaultTransferEntry()];
}

function pickVictimSide(source: FinancialTransferEntry): Partial<FinancialTransferEntry> {
  return {
    victimCardId: source.victimCardId || null,
    victimCardNumber: source.victimCardNumber || '',
    victimCardFullName: source.victimCardFullName || '',
    victimBankName: source.victimBankName || '',
    victimCardOwner: source.victimCardOwner ?? null,
    victimCardPhone: source.victimCardPhone || '',
    victimCardPhoneLinkType: source.victimCardPhoneLinkType || 'SMS_INFORMING',
    victimCardPhoneOwner: source.victimCardPhoneOwner ?? null,
  };
}

function pickReceiverSide(source: FinancialTransferEntry): Partial<FinancialTransferEntry> {
  return {
    receiverCardId: source.receiverCardId || null,
    receiverCardNumber: source.receiverCardNumber || '',
    receiverCardFullName: source.receiverCardFullName || '',
    receiverBankName: source.receiverBankName || '',
    receiverCardOwner: source.receiverCardOwner ?? null,
    receiverCardPhone: source.receiverCardPhone || '',
    receiverCardPhoneLinkType: source.receiverCardPhoneLinkType || 'SMS_INFORMING',
    receiverCardPhoneOwner: source.receiverCardPhoneOwner ?? null,
    destinationType: source.destinationType || 'CARD',
    destinationPlatform: source.destinationPlatform || '',
    destinationValue: source.destinationValue || '',
    destinationLabel: source.destinationLabel || '',
  };
}

/** Jabrlanuvchi tomoni bo'sh: karta raqami ham, bazadagi karta ID si ham yo'q. */
export function isVictimSideEmpty(entry: FinancialTransferEntry): boolean {
  return !entry.victimCardNumber?.trim() && !entry.victimCardId;
}

/** Qabul qiluvchi tomoni bo'sh: tanlangan kanal uchun qiymat yo'q. */
export function isReceiverSideEmpty(entry: FinancialTransferEntry): boolean {
  if ((entry.destinationType || 'CARD') === 'CARD') {
    return !entry.receiverCardNumber?.trim() && !entry.receiverCardId;
  }
  return !entry.destinationValue?.trim();
}

export interface CopyDownResult {
  entries: FinancialTransferEntry[];
  /** Ma'lumot tushgan blok (bo'sh oxirgi blok yoki yangi blok); o'zgarish bo'lmasa `null`. */
  targetClientId: string | null;
}

/**
 * Jabrlanuvchi ma'lumotini pastga tushiradi: oxirgi blokning jabrlanuvchisi bo'sh bo'lsa shunga
 * yoziladi, aks holda jabrlanuvchisi bilan yangi blok qo'shiladi. Nusxa bog'lanmaydi: yangi
 * `senderGroupKey` beriladi.
 */
export function copyVictimDown(
  entries: FinancialTransferEntry[],
  sourceIndex: number,
): CopyDownResult {
  const source = entries[sourceIndex];
  if (!source || isVictimSideEmpty(source)) return { entries, targetClientId: null };
  const patch: Partial<FinancialTransferEntry> = {
    ...pickVictimSide(source),
    senderGroupKey: nextTransferClientId(),
  };
  const lastIndex = entries.length - 1;
  const last = entries[lastIndex];
  if (lastIndex !== sourceIndex && isVictimSideEmpty(last)) {
    const filled: FinancialTransferEntry = {
      ...last,
      ...patch,
      ...(last.isTransit ? { senderManuallyEdited: true } : {}),
    };
    return {
      entries: entries.map((item, idx) => (idx === lastIndex ? filled : item)),
      targetClientId: last.clientId,
    };
  }
  const created = createDefaultTransferEntry(patch);
  return { entries: [...entries, created], targetClientId: created.clientId };
}

/** Qabul qiluvchi ma'lumotini pastga tushiradi (qoidalar `copyVictimDown` bilan bir xil). */
export function copyReceiverDown(
  entries: FinancialTransferEntry[],
  sourceIndex: number,
): CopyDownResult {
  const source = entries[sourceIndex];
  if (!source || isReceiverSideEmpty(source)) return { entries, targetClientId: null };
  const patch: Partial<FinancialTransferEntry> = {
    ...pickReceiverSide(source),
    receiverGroupKey: nextTransferClientId(),
  };
  const lastIndex = entries.length - 1;
  const last = entries[lastIndex];
  if (lastIndex !== sourceIndex && isReceiverSideEmpty(last)) {
    const filled: FinancialTransferEntry = { ...last, ...patch };
    return {
      entries: entries.map((item, idx) => (idx === lastIndex ? filled : item)),
      targetClientId: last.clientId,
    };
  }
  const created = createDefaultTransferEntry(patch);
  return { entries: [...entries, created], targetClientId: created.clientId };
}

/** `setFinancialTransfers` ustidan barqaror (memo) handlerlar to'plami. */
export function useTransferListHandlers(
  setFinancialTransfers: Dispatch<SetStateAction<FinancialTransferEntry[]>>,
) {
  return useMemo(
    () => ({
      handleUpdateTransferEntry: (index: number, patch: Partial<FinancialTransferEntry>) =>
        setFinancialTransfers((prev) => updateTransferEntryAt(prev, index, patch)),
      handleUpdateSenderGroup: (indices: number[], patch: Partial<FinancialTransferEntry>) =>
        setFinancialTransfers((prev) => updateTransferRowsAt(prev, indices, patch)),
      handleAddTransferEntry: () =>
        setFinancialTransfers((prev) => [...prev, createDefaultTransferEntry()]),
      handleAddTransferWithSender: (sourceIndex: number, copyReceiver: boolean) =>
        setFinancialTransfers((prev) => insertTransferWithSender(prev, sourceIndex, copyReceiver)),
      handleAddTransitStep: (parentClientId: string) =>
        setFinancialTransfers((prev) => insertTransitStep(prev, parentClientId)),
      handleSyncTransitSenderFromParent: (index: number) =>
        setFinancialTransfers((prev) => syncTransitSenderFromParent(prev, index)),
      handleRemoveTransferEntry: (index: number) =>
        setFinancialTransfers((prev) => removeTransferWithDescendants(prev, index)),
      handleMutateTransfers: (
        updater: (prev: FinancialTransferEntry[]) => FinancialTransferEntry[],
      ) => setFinancialTransfers(updater),
    }),
    [setFinancialTransfers],
  );
}
