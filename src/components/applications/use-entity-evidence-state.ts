import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  cloneTransferWithSameParties,
  cloneTransferWithSameSender,
  collectDescendantClientIds,
  createDefaultNonCardDamageEntry,
  createDefaultTransferEntry,
  findSubtreeEndIndex,
  hydrateDamagesFromApi,
  hydrateTransfersFromApi,
  serializeDamagesForApi,
  serializeTransfersForApi,
} from '@/components/applications/application-form.helpers';
import type {
  FinancialTransferEntry,
  NonCardDamageEntry,
} from '@/components/applications/application-form.types';
import type { ActiveTransferPopover } from '@/components/applications/financial-transfers-section';
import { sanitizeSuspectTree } from '@/components/applications/suspect-tree.utils';
import { banksApi, cardsApi, districtsApi, paymentProvidersApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import type {
  ApplicationDamage,
  Bank,
  Card,
  District,
  PaymentProvider,
  SuspectFieldItem,
  SuspectTreeNode,
  Transfer,
} from '@/types/models';

const EMPTY_CARDS: Card[] = [];
const EMPTY_BANKS: Bank[] = [];
const EMPTY_PROVIDERS: PaymentProvider[] = [];
const EMPTY_DISTRICTS: District[] = [];

export function useEntityEvidenceState() {
  const transferContainerRef = useRef<HTMLDivElement | null>(null);
  const [hasFinancialLoss, setHasFinancialLoss] = useState(false);
  const [financialTransfers, setFinancialTransfers] = useState<FinancialTransferEntry[]>(() => [
    createDefaultTransferEntry(),
  ]);
  const [activeTransferPopover, setActiveTransferPopover] = useState<ActiveTransferPopover>(null);

  const [hasNonCardDamage, setHasNonCardDamage] = useState(false);
  const [nonCardDamages, setNonCardDamages] = useState<NonCardDamageEntry[]>(() => [
    createDefaultNonCardDamageEntry(),
  ]);

  const [suspectTree, setSuspectTree] = useState<SuspectFieldItem[]>([]);

  useEffect(() => {
    if (!activeTransferPopover) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        transferContainerRef.current &&
        !transferContainerRef.current.contains(e.target as Node)
      ) {
        setActiveTransferPopover(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [activeTransferPopover]);

  const activeTransferEntry =
    activeTransferPopover !== null ? financialTransfers[activeTransferPopover.index] || null : null;

  const activeCardQuery =
    activeTransferPopover?.type === 'victimCard'
      ? activeTransferEntry?.victimCardNumber || ''
      : activeTransferPopover?.type === 'receiverCard'
        ? activeTransferEntry?.receiverCardNumber || ''
        : '';

  const cleanCardDigits = activeCardQuery.replace(/\D/g, '');
  const { data: cardSearchRes } = useQuery({
    queryKey: ['cards-autocomplete', cleanCardDigits],
    queryFn: () => cardsApi.getAll({ search: cleanCardDigits, limit: 15 }),
    enabled: activeTransferPopover !== null && cleanCardDigits.length >= 2,
    staleTime: 30_000,
  });

  const { data: banksRes } = useQuery({
    queryKey: [...queryKeys.references.banks, 'select'],
    queryFn: () => banksApi.getAll({ limit: 300 }),
    staleTime: 5 * 60_000,
  });

  const { data: providersRes } = useQuery({
    queryKey: [...queryKeys.references.providers, 'select'],
    queryFn: () => paymentProvidersApi.getAll({ limit: 300 }),
    staleTime: 5 * 60_000,
  });

  const { data: districtsRes } = useQuery({
    queryKey: queryKeys.references.districts,
    queryFn: () => districtsApi.getAll({ limit: 500 }),
    staleTime: 5 * 60_000,
  });

  const searchedCards = cardSearchRes?.items ?? EMPTY_CARDS;
  const allBanks = banksRes?.items ?? EMPTY_BANKS;
  const allProviders = providersRes?.items ?? EMPTY_PROVIDERS;
  const allDistricts = districtsRes?.items ?? EMPTY_DISTRICTS;

  const filteredVictimCards = useMemo(
    () => (activeTransferPopover?.type === 'victimCard' ? searchedCards : EMPTY_CARDS),
    [activeTransferPopover?.type, searchedCards],
  );
  const filteredReceiverCards = useMemo(
    () => (activeTransferPopover?.type === 'receiverCard' ? searchedCards : EMPTY_CARDS),
    [activeTransferPopover?.type, searchedCards],
  );

  const handleUpdateTransferEntry = useCallback(
    (index: number, patch: Partial<FinancialTransferEntry>) => {
      setFinancialTransfers((prev) => {
        const target = prev[index];
        if (!target) return prev;
        const updatedTarget: FinancialTransferEntry = { ...target, ...patch };
        const receiverChanged =
          'receiverCardId' in patch ||
          'receiverCardNumber' in patch ||
          'receiverCardFullName' in patch ||
          'receiverBankName' in patch ||
          'receiverCardOwner' in patch ||
          'receiverCardPhone' in patch ||
          'receiverCardPhoneLinkType' in patch ||
          'receiverCardPhoneOwner' in patch;

        return prev.map((item, idx) => {
          if (idx === index) return updatedTarget;
          if (
            receiverChanged &&
            item.isTransit &&
            item.parentClientId === updatedTarget.clientId &&
            !item.senderManuallyEdited
          ) {
            return {
              ...item,
              victimCardId: updatedTarget.receiverCardId,
              victimCardNumber: updatedTarget.receiverCardNumber,
              victimCardFullName: updatedTarget.receiverCardFullName,
              victimBankName: updatedTarget.receiverBankName,
              victimCardOwner: updatedTarget.receiverCardOwner ?? null,
              victimCardPhone: updatedTarget.receiverCardPhone || '',
              victimCardPhoneLinkType: updatedTarget.receiverCardPhoneLinkType || 'SMS_INFORMING',
              victimCardPhoneOwner: updatedTarget.receiverCardPhoneOwner ?? null,
            };
          }
          return item;
        });
      });
    },
    [],
  );

  const handleUpdateSenderGroup = useCallback(
    (indices: number[], patch: Partial<FinancialTransferEntry>) => {
      if (indices.length === 0) return;
      const indexSet = new Set(indices);
      setFinancialTransfers((prev) =>
        prev.map((item, idx) => (indexSet.has(idx) ? { ...item, ...patch } : item)),
      );
    },
    [],
  );

  const handleAddTransferEntry = useCallback(() => {
    setFinancialTransfers((prev) => [...prev, createDefaultTransferEntry()]);
  }, []);

  const handleAddTransferWithSender = useCallback((sourceIndex: number, copyReceiver: boolean) => {
    setFinancialTransfers((prev) => {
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
    });
  }, []);

  const handleAddTransitStep = useCallback((parentClientId: string) => {
    setFinancialTransfers((prev) => {
      const parentIdx = prev.findIndex((item) => item.clientId === parentClientId);
      if (parentIdx === -1) return prev;
      const parent = prev[parentIdx];
      const newTransit = createDefaultTransferEntry({
        isTransit: true,
        parentClientId: parent.clientId,
        parentTransferId: parent.transferId || null,
        senderManuallyEdited: false,
        victimCardId: parent.receiverCardId || null,
        victimCardNumber: parent.receiverCardNumber || '',
        victimCardFullName: parent.receiverCardFullName || '',
        victimBankName: parent.receiverBankName || '',
        victimCardOwner: parent.receiverCardOwner ?? null,
        victimCardPhone: parent.receiverCardPhone || '',
        victimCardPhoneLinkType: parent.receiverCardPhoneLinkType || 'SMS_INFORMING',
        victimCardPhoneOwner: parent.receiverCardPhoneOwner ?? null,
        currency: parent.currency || 'UZS',
      });
      const insertAt = findSubtreeEndIndex(prev, parentIdx) + 1;
      const next = [...prev];
      next.splice(insertAt, 0, newTransit);
      return next;
    });
  }, []);

  const handleSyncTransitSenderFromParent = useCallback((index: number) => {
    setFinancialTransfers((prev) => {
      const target = prev[index];
      if (!target?.parentClientId) return prev;
      const parent = prev.find((item) => item.clientId === target.parentClientId);
      if (!parent) return prev;
      return prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              victimCardId: parent.receiverCardId || null,
              victimCardNumber: parent.receiverCardNumber || '',
              victimCardFullName: parent.receiverCardFullName || '',
              victimBankName: parent.receiverBankName || '',
              victimCardOwner: parent.receiverCardOwner ?? null,
              victimCardPhone: parent.receiverCardPhone || '',
              victimCardPhoneLinkType: parent.receiverCardPhoneLinkType || 'SMS_INFORMING',
              victimCardPhoneOwner: parent.receiverCardPhoneOwner ?? null,
              senderManuallyEdited: false,
            }
          : item,
      );
    });
  }, []);

  const handleRemoveTransferEntry = useCallback((index: number) => {
    setFinancialTransfers((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const removeIds = collectDescendantClientIds(prev, target.clientId);
      const next = prev.filter((item) => !removeIds.has(item.clientId));
      return next.length > 0 ? next : [createDefaultTransferEntry()];
    });
  }, []);

  const handleUpdateDamageEntry = useCallback(
    (index: number, patch: Partial<NonCardDamageEntry>) => {
      setNonCardDamages((prev) =>
        prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
      );
    },
    [],
  );

  const handleAddDamageEntry = useCallback(() => {
    setNonCardDamages((prev) => [...prev, createDefaultNonCardDamageEntry()]);
  }, []);

  const handleRemoveDamageEntry = useCallback((index: number) => {
    setNonCardDamages((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      return next.length > 0 ? next : [createDefaultNonCardDamageEntry()];
    });
  }, []);

  const hydrateFromEntity = useCallback(
    (entity: {
      suspect_tree?: SuspectTreeNode[] | null;
      transfers?: Transfer[];
      damages?: ApplicationDamage[];
    }) => {
      if (Array.isArray(entity.suspect_tree)) {
        setSuspectTree(entity.suspect_tree as unknown as SuspectFieldItem[]);
      }
      if (Array.isArray(entity.transfers) && entity.transfers.length > 0) {
        setHasFinancialLoss(true);
        setFinancialTransfers(hydrateTransfersFromApi(entity.transfers));
      } else {
        setHasFinancialLoss(false);
        setFinancialTransfers([createDefaultTransferEntry()]);
      }
      if (Array.isArray(entity.damages) && entity.damages.length > 0) {
        setHasNonCardDamage(true);
        setNonCardDamages(hydrateDamagesFromApi(entity.damages));
      } else {
        setHasNonCardDamage(false);
        setNonCardDamages([createDefaultNonCardDamageEntry()]);
      }
    },
    [],
  );

  const buildEvidencePayload = useCallback(
    () => ({
      suspect_tree: sanitizeSuspectTree(suspectTree),
      transfers: serializeTransfersForApi(financialTransfers, hasFinancialLoss),
      damages: serializeDamagesForApi(nonCardDamages, hasNonCardDamage),
    }),
    [suspectTree, financialTransfers, hasFinancialLoss, nonCardDamages, hasNonCardDamage],
  );

  return {
    transferContainerRef,
    hasFinancialLoss,
    setHasFinancialLoss,
    financialTransfers,
    activeTransferPopover,
    setActiveTransferPopover,
    filteredVictimCards,
    filteredReceiverCards,
    allBanks,
    allProviders,
    allDistricts,
    handleUpdateTransferEntry,
    handleUpdateSenderGroup,
    handleAddTransferEntry,
    handleAddTransferWithSender,
    handleAddTransitStep,
    handleSyncTransitSenderFromParent,
    handleRemoveTransferEntry,
    hasNonCardDamage,
    setHasNonCardDamage,
    nonCardDamages,
    handleUpdateDamageEntry,
    handleAddDamageEntry,
    handleRemoveDamageEntry,
    suspectTree,
    setSuspectTree,
    hydrateFromEntity,
    buildEvidencePayload,
  };
}
