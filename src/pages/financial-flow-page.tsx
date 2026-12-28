import { useQuery } from '@tanstack/react-query';
import {
  AlertOctagon,
  ArrowRightLeft,
  CreditCard,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { GraphCanvas } from '@/components/graph/graph-canvas';
import { GraphFilterBar } from '@/components/graph/graph-filter-bar';
import { NodeDetailsDrawer } from '@/components/graph/node-details-drawer';
import { SchemaDiagramCanvas } from '@/components/graph/schema-diagram/schema-diagram-canvas';
import { TransitTransferDialog } from '@/components/intelligence/transit-transfer-dialog';
import { Button } from '@/components/ui/button';
import { usePermissions } from '@/hooks/use-permissions';
import { useUrlParam, useUrlText } from '@/hooks/use-url-param';
import { useAgentPageController } from '@/lib/agent/page-registry';
import { financialFlowApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { parseId } from '@/lib/url-parsers';
import type { IGraphNode } from '@/types/models';

const FlowImportDialog = lazy(
  () => import('@/components/financial-flow/flow-import/flow-import-dialog'),
);

interface FinancialFlowPageProps {
  viewMode?: 'network' | 'diagram';
}

/** Manfiy bo'lmagan summa */
const parseAmount = (raw: string) => (/^\d{1,15}$/.test(raw) ? Number(raw) : undefined);

export function FinancialFlowPage({ viewMode = 'network' }: FinancialFlowPageProps) {
  const { canWrite } = usePermissions();
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Qidiruv va filtrlar URL'da. `?search=` — eski havolalar uchun
  const cardInput = useUrlText('card', { delay: 350 });
  const [, commitCard] = useUrlParam('card', '');
  const [legacySearch, setLegacySearch] = useUrlParam('search', '');
  const searchCard = legacySearch && !cardInput.text ? legacySearch : cardInput.text;
  const setSearchCard = (value: string) => {
    if (legacySearch && !cardInput.committed) {
      setLegacySearch('');
      commitCard(value);
      return;
    }
    cardInput.setText(value);
  };
  const [riskLevel, setRiskLevel] = useUrlParam('risk_level', 'ALL', { parse: parseId });
  const [minAmount, setMinAmount] = useUrlParam('min_amount', 0, { parse: parseAmount });
  const [clusteringEnabled, setClusteringEnabled] = useUrlParam<boolean>('clustering', true);
  const [cardsOnly, setCardsOnly] = useUrlParam<boolean>('cards_only', false);
  const [showIsolated, setShowIsolated] = useUrlParam<boolean>('isolated', false);
  const [rawSelectedNode, setSelectedNode] = useState<IGraphNode | null>(null);
  const [focusTargetId, setFocusTargetId] = useState<string | null>(null);
  const lastAutoSelectedKeyRef = useRef<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isTransitDialogOpen, setIsTransitDialogOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      window.dispatchEvent(new Event('resize'));
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen && !document.fullscreenElement) {
        setIsFullscreen(false);
        setTimeout(() => window.dispatchEvent(new Event('resize')), 50);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement && !isFullscreen) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else {
          setIsFullscreen(true);
        }
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    } finally {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 100);
    }
  }, [isFullscreen]);

  // 1. Butun tizimdagi barcha kartalar va o'tkazmalar grafigi (qidiruv bo'lganda ham tarmoq uzilmaydi!)
  const {
    data: baseGraphData,
    isLoading: isBaseLoading,
    isError,
    error,
    refetch: refetchBase,
    isFetching: isBaseFetching,
  } = useQuery({
    queryKey: queryKeys.financialFlow.graph({
      riskLevel,
      minAmount,
    }),
    queryFn: () =>
      financialFlowApi.getGraph({
        riskLevel: riskLevel !== 'ALL' ? riskLevel : undefined,
        minAmount: minAmount > 0 ? minAmount : undefined,
      }),
    staleTime: 60_000,
  });

  const normalizedSearch = (cardInput.committed || legacySearch).trim();
  const matchNodesByQuery = useCallback((nodes: IGraphNode[], rawQuery: string) => {
    const q = rawQuery.trim().toLowerCase().replace(/\s+/g, '');
    const qDigits = rawQuery.replace(/\D/g, '');
    if (!q) return { matches: [] as IGraphNode[], exactMatch: null as IGraphNode | null };

    const matches = nodes.filter((n) => {
      const cardDigits = (n.cardNumber || '').replace(/\D/g, '');
      const cardMatch =
        (n.cardNumber || '').toLowerCase().replace(/\s+/g, '').includes(q) ||
        (n.maskedCard || '').toLowerCase().replace(/\s+/g, '').includes(q) ||
        (qDigits.length >= 4 && cardDigits.includes(qDigits));
      const ownerMatch = (n.ownerName || '').toLowerCase().replace(/\s+/g, '').includes(q);
      const bankMatch = (n.bankName || '').toLowerCase().replace(/\s+/g, '').includes(q);
      const phoneMatch =
        qDigits.length >= 4 && (n.phone || '').replace(/\D/g, '').includes(qDigits);
      return cardMatch || ownerMatch || bankMatch || phoneMatch;
    });

    const exactMatch =
      (qDigits.length >= 12
        ? matches.find((n) => (n.cardNumber || '').replace(/\D/g, '') === qDigits)
        : null) || (matches.length === 1 ? matches[0] : null);

    return { matches, exactMatch };
  }, []);

  const localSearchResult = useMemo(
    () => matchNodesByQuery(baseGraphData?.nodes ?? [], normalizedSearch),
    [baseGraphData?.nodes, normalizedSearch, matchNodesByQuery],
  );

  // 2. Agar qidirilayotgan karta joriy 500 talik oynada topilmasa, backenddan to'liq ko'p bosqichli zanjirni yuklaymiz
  const shouldFallbackSearch = Boolean(
    normalizedSearch.length >= 4 && baseGraphData && localSearchResult.matches.length === 0,
  );

  const {
    data: fallbackGraphData,
    isFetching: isFallbackFetching,
    refetch: refetchFallback,
  } = useQuery({
    queryKey: queryKeys.financialFlow.graph({
      searchCard: normalizedSearch,
      riskLevel,
      minAmount,
    }),
    queryFn: () =>
      financialFlowApi.getGraph({
        searchCard: normalizedSearch,
        riskLevel: riskLevel !== 'ALL' ? riskLevel : undefined,
        minAmount: minAmount > 0 ? minAmount : undefined,
      }),
    enabled: shouldFallbackSearch,
    staleTime: 60_000,
  });

  const usingFallbackGraph = Boolean(
    shouldFallbackSearch && fallbackGraphData && fallbackGraphData.nodes.length > 0,
  );
  const graphData = usingFallbackGraph ? fallbackGraphData : baseGraphData;
  const isLoading = isBaseLoading;
  const isFetching = isBaseFetching || isFallbackFetching;
  const refetch = useCallback(() => {
    void refetchBase();
    if (shouldFallbackSearch) void refetchFallback();
  }, [refetchBase, refetchFallback, shouldFallbackSearch]);

  useAgentPageController(
    {
      page_id: viewMode === 'diagram' ? 'financial_diagram' : 'financial_flow',
      title: viewMode === 'diagram' ? 'Moliyaviy oqim (Sxema)' : 'Moliyaviy oqim (Graf)',
      available_actions: ['refresh', 'clear_filters', 'filter_table', 'focus_entity'],
    },
    {
      onRefresh: () => {
        refetch();
        return true;
      },
      onClearFilters: () => {
        setSearchCard('');
        return true;
      },
      onApplyFilters: (filters) => {
        const q = filters.card || filters.search || filters.query;
        if (typeof q === 'string' && q.trim()) {
          setSearchCard(q.trim());
          return true;
        }
        return false;
      },
      onFocusEntity: (query) => {
        if (!query.trim()) return false;
        setSearchCard(query.trim());
        return true;
      },
    },
  );

  const activeSearchResult = useMemo(
    () => matchNodesByQuery(graphData?.nodes ?? [], normalizedSearch),
    [graphData?.nodes, normalizedSearch, matchNodesByQuery],
  );
  const highlightedNodeIds = useMemo(
    () => activeSearchResult.matches.map((n) => n.id),
    [activeSearchResult.matches],
  );

  // Bog'liqligi yo'q (hech qanday o'tkazmaga ulanmagan) tugunlarni ajratish — default ko'rinmaydi, tugma bilan yoqiladi
  const { visibleNodes, visibleEdges, isolatedNodesCount } = useMemo(() => {
    const allNodes = graphData?.nodes ?? [];
    const allEdges = graphData?.edges ?? [];
    const connectedIds = new Set<string>();
    for (const e of allEdges) {
      if (e.from !== e.to) {
        connectedIds.add(e.from);
        connectedIds.add(e.to);
      }
    }

    let isolatedCount = 0;
    for (const n of allNodes) {
      if (!connectedIds.has(n.id)) isolatedCount += 1;
    }

    if (showIsolated) {
      return {
        visibleNodes: allNodes,
        visibleEdges: allEdges,
        isolatedNodesCount: isolatedCount,
      };
    }

    // Qidiruv berilganda, foydalanuvchi qidirayotgan aniq yakka karta bo'lsa u ham topilsin
    const searchKeepSet = normalizedSearch ? new Set(highlightedNodeIds) : null;
    const filteredNodes = allNodes.filter(
      (n) => connectedIds.has(n.id) || Boolean(searchKeepSet?.has(n.id)),
    );
    return {
      visibleNodes: filteredNodes,
      visibleEdges: allEdges,
      isolatedNodesCount: isolatedCount,
    };
  }, [graphData, showIsolated, normalizedSearch, highlightedNodeIds]);

  const summary = graphData?.summary || {
    totalCards: 0,
    totalFlowAmount: 0,
    droppersCount: 0,
    transitCount: 0,
    blacklistedCount: 0,
  };

  const selectedNode = useMemo(() => {
    if (!rawSelectedNode) return null;
    if (!graphData) return rawSelectedNode;
    return graphData.nodes.find((n) => n.id === rawSelectedNode.id) ?? null;
  }, [rawSelectedNode, graphData]);

  // Qidiruv o'zgarganda topilgan kartani avtomatik tanlash (huddi bosib tanlangandek) va fokuslash
  useEffect(() => {
    if (!normalizedSearch) {
      if (lastAutoSelectedKeyRef.current !== '') {
        lastAutoSelectedKeyRef.current = '';
        setSelectedNode(null);
        setFocusTargetId(null);
      }
      return;
    }
    if (!graphData) return;

    const targetMatch = activeSearchResult.exactMatch || activeSearchResult.matches[0] || null;
    const autoKey = `${normalizedSearch}::${targetMatch?.id || 'none'}::${activeSearchResult.matches.length}`;
    if (lastAutoSelectedKeyRef.current === autoKey) return;
    lastAutoSelectedKeyRef.current = autoKey;

    if (activeSearchResult.exactMatch) {
      if (viewMode === 'network') {
        setSelectedNode(activeSearchResult.exactMatch);
      }
      setFocusTargetId(activeSearchResult.exactMatch.id);
    } else if (activeSearchResult.matches.length > 0) {
      setSelectedNode(null);
      setFocusTargetId(activeSearchResult.matches[0].id);
    } else {
      setFocusTargetId(null);
    }
  }, [normalizedSearch, graphData, activeSearchResult, viewMode]);

  const formatSum = (val: number) => {
    return new Intl.NumberFormat('uz-UZ').format(val || 0) + ' UZS';
  };

  const handleResetFilters = () => {
    // Hammasi bitta o'tishda: tarixga bitta yozuv
    commitCard('');
    setLegacySearch('');
    if (cardInput.text !== cardInput.committed) cardInput.setText('');
    setRiskLevel('ALL');
    setMinAmount(0);
    setSelectedNode(null);
    setFocusTargetId(null);
    setClusteringEnabled(false);
    setCardsOnly(false);
    setShowIsolated(false);
  };

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col h-screen w-screen overflow-hidden gap-1.5 select-none bg-background p-2'
          : 'flex flex-col h-full w-full overflow-hidden gap-1.5 select-none min-h-0'
      }
    >
      {/* 1. Summary Stat Cards (5 ta ixcham blok — to'liq ekranda maksimal joy uchun yashiriladi) */}
      {!isFullscreen && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 shrink-0">
          {/* Total Cards */}
          <div className="bg-card border border-border p-1.5 shadow-xs flex items-center gap-2">
            <div className="p-1.5 bg-primary/10 text-primary border border-primary/25 shrink-0">
              <CreditCard className="w-3.5 h-3.5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-[9.5px] text-muted-foreground block leading-tight">
                Jami Kartalar
              </span>
              <span className="text-xs sm:text-sm font-bold text-foreground font-mono">
                {summary.totalCards}
              </span>
            </div>
          </div>

          {/* Total Flow */}
          <div className="bg-card border border-border p-1.5 shadow-xs flex items-center gap-2">
            <div className="p-1.5 bg-success/10 text-success border border-success/30 shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-[9.5px] text-muted-foreground block leading-tight">
                Umumiy Oqim
              </span>
              <span className="text-xs sm:text-sm font-bold text-success font-mono truncate block">
                {formatSum(summary.totalFlowAmount)}
              </span>
            </div>
          </div>

          {/* Droppers Count */}
          <div className="bg-card border border-border p-1.5 shadow-xs flex items-center gap-2">
            <div className="p-1.5 bg-danger/10 text-danger border border-danger/30 shrink-0">
              <AlertOctagon className="w-3.5 h-3.5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-[9.5px] text-muted-foreground block leading-tight">
                Dropper Kartalar
              </span>
              <span className="text-xs sm:text-sm font-bold text-danger font-mono">
                {summary.droppersCount}
              </span>
            </div>
          </div>

          {/* Transits Count */}
          <div className="bg-card border border-border p-1.5 shadow-xs flex items-center gap-2">
            <div className="p-1.5 bg-yellow-50 text-yellow-600 border border-yellow-200 shrink-0">
              <ArrowRightLeft className="w-3.5 h-3.5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-[9.5px] text-muted-foreground block leading-tight">
                Tranzit Kartalar
              </span>
              <span className="text-xs sm:text-sm font-bold text-yellow-600 font-mono">
                {summary.transitCount}
              </span>
            </div>
          </div>

          {/* Blacklisted / Suspicious Cards */}
          <div className="bg-card border border-border p-1.5 shadow-xs flex items-center gap-2 col-span-2 sm:col-span-1">
            <div className="p-1.5 bg-danger/10 text-danger border border-danger/30 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-[9.5px] text-muted-foreground block leading-tight">
                Xavfli Kartalar
              </span>
              <span className="text-xs sm:text-sm font-bold text-danger font-mono">
                {summary.blacklistedCount}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 2. Filter Bar */}
      <div className="shrink-0">
        <GraphFilterBar
          searchCard={searchCard}
          onSearchChange={setSearchCard}
          searchMatchCount={
            normalizedSearch && !isFallbackFetching ? activeSearchResult.matches.length : null
          }
          riskLevel={riskLevel}
          onRiskChange={setRiskLevel}
          minAmount={minAmount}
          onMinAmountChange={setMinAmount}
          viewMode={viewMode}
          clusteringEnabled={clusteringEnabled}
          onToggleClustering={() => setClusteringEnabled((prev) => !prev)}
          cardsOnly={cardsOnly}
          onToggleCardsOnly={() => setCardsOnly((prev) => !prev)}
          showIsolated={showIsolated}
          isolatedCount={isolatedNodesCount}
          onToggleShowIsolated={() => setShowIsolated((prev) => !prev)}
          onResetFilters={handleResetFilters}
          onRefresh={() => refetch()}
          isFetching={isFetching}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => void toggleFullscreen()}
          onAddTransfer={canWrite ? () => setIsTransitDialogOpen(true) : undefined}
          onImportFile={canWrite ? () => setIsImportOpen(true) : undefined}
        />
      </div>

      {/* 3. Main Interactive Graph Canvas (To'liq ekranni egallaydi, scroll yo'q) */}
      <div className="relative flex-1 w-full min-h-0 bg-card border border-border shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-7 h-7 text-primary animate-spin" />
            <span className="font-medium">Moliyaviy tarmoq xaritasi shakllantirilmoqda...</span>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-danger p-6 text-center">
            <ShieldAlert className="w-8 h-8 text-danger" />
            <span className="font-medium">
              {(error as Error)?.message || 'Graf ma‘lumotlarini yuklashda xatolik yuz berdi'}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              className="mt-2 text-xs border-danger/30 text-danger hover:bg-danger/10"
            >
              Qayta urinish
            </Button>
          </div>
        ) : graphData && visibleNodes.length > 0 ? (
          <>
            {viewMode === 'diagram' ? (
              <SchemaDiagramCanvas
                nodes={visibleNodes}
                edges={visibleEdges}
                highlightedNodeIds={highlightedNodeIds}
                focusTargetId={focusTargetId}
                cardsOnly={cardsOnly}
                hideIsolated={!showIsolated}
                onOpenDetails={(node) => setSelectedNode(node)}
              />
            ) : (
              <GraphCanvas
                nodes={visibleNodes}
                edges={visibleEdges}
                selectedNode={selectedNode}
                highlightedNodeIds={highlightedNodeIds}
                focusTargetId={focusTargetId}
                clusteringEnabled={clusteringEnabled}
                onSelectNode={(node) => setSelectedNode(node)}
                onToggleClustering={() => setClusteringEnabled((prev) => !prev)}
              />
            )}

            {/* Karta bosilganda / "Batafsil" tugmasida ochiluvchi Tafsilotlar paneli */}
            {selectedNode && (
              <NodeDetailsDrawer node={selectedNode} onClose={() => setSelectedNode(null)} />
            )}
          </>
        ) : graphData && graphData.nodes.length > 0 && isolatedNodesCount > 0 && !showIsolated ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-muted-foreground p-8 text-center">
            <CreditCard className="w-12 h-12 text-muted-foreground/50" />
            <span className="text-sm font-semibold text-foreground/85">
              Bog‘langan moliyaviy oqimlar topilmadi
            </span>
            <p className="text-xs text-muted-foreground max-w-sm">
              Hozircha o‘tkazma orqali o‘zaro bog‘langan kartalar yo‘q. Hech bir o‘tkazmaga
              ulanmagan <strong>{isolatedNodesCount} ta</strong> yakka karta yashirilgan.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowIsolated(true)}
              className="mt-2 text-xs border-primary/35 text-primary hover:bg-primary/10 cursor-pointer"
            >
              Bog‘lanmagan kartalarni ko‘rsatish ({isolatedNodesCount})
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-xs text-muted-foreground/80 p-8 text-center">
            <CreditCard className="w-12 h-12 text-muted-foreground/50" />
            <span className="text-sm font-semibold text-foreground/85">
              Hech qanday karta ma‘lumotlari topilmadi
            </span>
            <p className="text-xs text-muted-foreground max-w-sm">
              Filtrlarni tozalab ko‘ring yoki arizalarga to‘lov o‘tkazmalari va kartalar
              kiritilganligini tekshiring.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              className="mt-2 text-xs border-border text-foreground/85 hover:bg-muted"
            >
              Filtrlarni tozalash
            </Button>
          </div>
        )}
      </div>

      {canWrite && (
        <TransitTransferDialog
          open={isTransitDialogOpen}
          onOpenChange={setIsTransitDialogOpen}
          defaultSenderCardNumber={
            selectedNode && !selectedNode.destinationType ? selectedNode.cardNumber : ''
          }
          onSuccessInvalidateKeys={[['financial-flow-graph'], ['transfers']]}
        />
      )}
      {canWrite && isImportOpen && (
        <Suspense fallback={null}>
          <FlowImportDialog open={isImportOpen} onOpenChange={setIsImportOpen} />
        </Suspense>
      )}
    </div>
  );
}

export default FinancialFlowPage;
