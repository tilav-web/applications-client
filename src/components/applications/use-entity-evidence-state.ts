import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  createDefaultNonCardDamageEntry,
  createDefaultTransferEntry,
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
import { useTransferListHandlers } from '@/components/applications/use-transfer-list-handlers';
import { cardsApi } from '@/lib/api';
import {
  banksSelectQueryOptions,
  districtsSelectQueryOptions,
  paymentProvidersSelectQueryOptions,
} from '@/lib/reference-queries';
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

  const { data: banksRes } = useQuery(banksSelectQueryOptions());
  const { data: providersRes } = useQuery(paymentProvidersSelectQueryOptions());
  const { data: districtsRes } = useQuery(districtsSelectQueryOptions());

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

  const {
    handleUpdateTransferEntry,
    handleUpdateSenderGroup,
    handleAddTransferEntry,
    handleAddTransferWithSender,
    handleAddTransitStep,
    handleSyncTransitSenderFromParent,
    handleRemoveTransferEntry,
    handleMutateTransfers,
  } = useTransferListHandlers(setFinancialTransfers);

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
    handleMutateTransfers,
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
