import {
  ChevronsDownUp,
  Compass,
  LayoutGrid,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Tag,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { collectDirectedFlowChain, getProviderDisplayName } from '@/components/graph/graph-canvas';
import { cn } from '@/lib/utils';
import type { IGraphEdge, IGraphNode } from '@/types/models';

import {
  computeLayeredSchemaLayout,
  computeOrthogonalEdgePath,
  filterDiagramGraph,
  type Point2D,
  SCHEMA_NODE_HEADER_HEIGHT,
  SCHEMA_NODE_WIDTH,
} from './schema-diagram-layout';
import { SchemaDiagramNodeCard } from './schema-diagram-node-card';
import { SchemaDiagramSidebar } from './schema-diagram-sidebar';
import {
  clearPersistedSchemaPositions,
  loadPersistedSchemaLayout,
  savePersistedSchemaLayout,
} from './schema-diagram-storage';
import { formatCompactSum, getRoleVisualConfig } from './schema-diagram-theme';

interface SchemaDiagramCanvasProps {
  nodes: IGraphNode[];
  edges: IGraphEdge[];
  highlightedNodeIds?: string[];
  focusTargetId?: string | null;
  cardsOnly?: boolean;
  hideIsolated?: boolean;
  onOpenDetails: (node: IGraphNode) => void;
}

const MIN_ZOOM = 0.22;
const MAX_ZOOM = 2.0;
const EMPTY_HIGHLIGHTED_IDS: string[] = [];

export const SchemaDiagramCanvas: React.FC<SchemaDiagramCanvasProps> = ({
  nodes: rawNodes,
  edges: rawEdges,
  highlightedNodeIds = EMPTY_HIGHLIGHTED_IDS,
  focusTargetId = null,
  cardsOnly = false,
  hideIsolated = true,
  onOpenDetails,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const initialPersisted = useMemo(() => loadPersistedSchemaLayout(), []);
  const [sidebarOpen, setSidebarOpen] = useState(() => initialPersisted.sidebarOpen ?? true);
  const [showAllEdgeLabels, setShowAllEdgeLabels] = useState(
    () => initialPersisted.showAllEdgeLabels ?? false,
  );

  const searchMatchSet = useMemo(() => new Set(highlightedNodeIds), [highlightedNodeIds]);

  const { nodes, edges } = useMemo(
    () =>
      filterDiagramGraph(rawNodes, rawEdges, {
        cardsOnly,
        hideIsolated,
        keepNodeIds: searchMatchSet.size > 0 ? searchMatchSet : undefined,
      }),
    [rawNodes, rawEdges, cardsOnly, hideIsolated, searchMatchSet],
  );

  // Avtomatik qatlamli joylashtirish + localStorage dan yuklangan surilgan koordinatalar
  const baseLayout = useMemo(() => computeLayeredSchemaLayout(nodes, edges), [nodes, edges]);
  const [manualPositions, setManualPositions] = useState<Record<string, Point2D>>(
    () => initialPersisted.positions,
  );

  // Kamera (Pan + Zoom) — avval saqlangan holat bo'lsa o'shandan tiklanadi
  const [transform, setTransform] = useState(
    () => initialPersisted.transform ?? { x: 32, y: 32, k: 0.92 },
  );
  const hasRestoredCameraRef = useRef(Boolean(initialPersisted.transform));
  const hasUserInteractedRef = useRef(false);
  const transformRef = useRef(transform);
  useEffect(() => {
    transformRef.current = transform;
  }, [transform]);

  // Hover & Pin (Accordion holatlari)
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [sidebarHoveredId, setSidebarHoveredId] = useState<string | null>(null);
  const [pinnedNodeIds, setPinnedNodeIds] = useState<Set<string>>(new Set());
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  // Drag holatlari
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const nodePositions = useMemo(() => {
    const map: Record<string, Point2D> = {};
    for (const n of nodes) {
      if (manualPositions[n.id]) {
        map[n.id] = manualPositions[n.id];
      } else if (baseLayout[n.id]) {
        map[n.id] = { x: baseLayout[n.id].x, y: baseLayout[n.id].y };
      } else {
        map[n.id] = { x: 64, y: 64 };
      }
    }
    return map;
  }, [nodes, manualPositions, baseLayout]);

  const nodeById = useMemo(() => {
    const map = new Map<string, IGraphNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  const { incomingSet, outgoingSet } = useMemo(() => {
    const inc = new Set<string>();
    const out = new Set<string>();
    for (const e of edges) {
      out.add(e.from);
      inc.add(e.to);
    }
    return { incomingSet: inc, outgoingSet: out };
  }, [edges]);

  // Faol zanjirni hisoblash (hover, sidebar hover yoki qulflangan tugunlar)
  const activeSeedIds = useMemo(() => {
    if (hoveredNodeId) return new Set([hoveredNodeId]);
    if (sidebarHoveredId) return new Set([sidebarHoveredId]);
    if (pinnedNodeIds.size > 0) return new Set(pinnedNodeIds);
    return new Set<string>();
  }, [hoveredNodeId, sidebarHoveredId, pinnedNodeIds]);

  const activeChain = useMemo(
    () => collectDirectedFlowChain(activeSeedIds, edges),
    [activeSeedIds, edges],
  );
  const hasActiveFocus = activeSeedIds.size > 0;

  // Butun sxemani ekranga chiroyli moslash (Fit to view)
  const fitToView = useCallback(
    (positionsOverride?: Record<string, Point2D>) => {
      const el = viewportRef.current;
      const posMap = positionsOverride || nodePositions;
      const ids = Object.keys(posMap);
      if (!el || ids.length === 0) return;

      let minX = Number.POSITIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;

      for (const id of ids) {
        const p = posMap[id];
        if (!p) continue;
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x + SCHEMA_NODE_WIDTH > maxX) maxX = p.x + SCHEMA_NODE_WIDTH;
        if (p.y + SCHEMA_NODE_HEADER_HEIGHT > maxY) maxY = p.y + SCHEMA_NODE_HEADER_HEIGHT;
      }

      const contentW = Math.max(200, maxX - minX);
      const contentH = Math.max(120, maxY - minY);
      const pad = 56;
      const vw = el.clientWidth || 900;
      const vh = el.clientHeight || 600;

      const scaleX = (vw - pad * 2) / contentW;
      const scaleY = (vh - pad * 2) / contentH;
      const k = Math.max(MIN_ZOOM, Math.min(1.05, Math.min(scaleX, scaleY)));

      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;

      setTransform({
        x: vw / 2 - cx * k,
        y: vh / 2 - cy * k,
        k,
      });
    },
    [nodePositions],
  );

  // Ma'lumotlar to'plami birinchi marta yuklanganda (agar saqlangan kamera bo'lmasa) ekranga moslash
  // Foydalanuvchi sudrab saqlagan manualPositions hech qachon avtomatik o'chirilmaydi!
  const layoutSignature = useMemo(() => {
    const first = nodes[0]?.id || '';
    const last = nodes[nodes.length - 1]?.id || '';
    return `${nodes.length}:${edges.length}:${first}:${last}:${cardsOnly}`;
  }, [nodes, edges.length, cardsOnly]);

  const lastFittedSigRef = useRef<string>('');
  useEffect(() => {
    if (nodes.length === 0) return;
    if (lastFittedSigRef.current === layoutSignature) return;
    const isInitialLoad = lastFittedSigRef.current === '';
    lastFittedSigRef.current = layoutSignature;

    // Agar oldin saqlangan kamera holati tiklangan bo'lsa, hech bo'lmasa 1 ta tugun ekranda ko'rinayotganini tekshiramiz
    if (isInitialLoad && hasRestoredCameraRef.current) {
      const el = viewportRef.current;
      const t = transformRef.current;
      const vw = el?.clientWidth || 900;
      const vh = el?.clientHeight || 600;
      const anyVisibleInViewport = nodes.some((n) => {
        const p = manualPositions[n.id] ?? baseLayout[n.id];
        if (!p) return false;
        const sx = p.x * t.k + t.x;
        const sy = p.y * t.k + t.y;
        const ex = (p.x + SCHEMA_NODE_WIDTH) * t.k + t.x;
        const ey = (p.y + SCHEMA_NODE_HEADER_HEIGHT) * t.k + t.y;
        return ex > 0 && sx < vw && ey > 0 && sy < vh;
      });
      if (anyVisibleInViewport) {
        return;
      }
    }

    const mergedPositions: Record<string, Point2D> = {};
    for (const n of nodes) {
      if (manualPositions[n.id]) {
        mergedPositions[n.id] = manualPositions[n.id];
      } else if (baseLayout[n.id]) {
        mergedPositions[n.id] = { x: baseLayout[n.id].x, y: baseLayout[n.id].y };
      } else {
        mergedPositions[n.id] = { x: 64, y: 64 };
      }
    }
    const raf = window.requestAnimationFrame(() => fitToView(mergedPositions));
    return () => window.cancelAnimationFrame(raf);
  }, [layoutSignature, nodes, baseLayout, manualPositions, fitToView]);

  // Joylashuv, kamera va panel sozlamalarini shu kompyuterning localStorage xotirasida saqlash (450ms debounce + unmount flush)
  const latestPersistRef = useRef({
    positions: manualPositions,
    transform,
    showAllEdgeLabels,
    sidebarOpen,
  });
  useEffect(() => {
    latestPersistRef.current = {
      positions: manualPositions,
      transform,
      showAllEdgeLabels,
      sidebarOpen,
    };
  }, [manualPositions, transform, showAllEdgeLabels, sidebarOpen]);

  useEffect(() => {
    if (!hasUserInteractedRef.current) return;
    const timer = window.setTimeout(() => {
      savePersistedSchemaLayout(latestPersistRef.current);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [manualPositions, transform, showAllEdgeLabels, sidebarOpen]);

  useEffect(() => {
    return () => {
      if (hasUserInteractedRef.current) {
        savePersistedSchemaLayout(latestPersistRef.current);
      }
    };
  }, []);

  // Berilgan tugunga kamerani silliq markazlash
  const focusOnNode = useCallback(
    (nodeId: string, pin = false) => {
      const el = viewportRef.current;
      const pos = nodePositions[nodeId];
      if (!el || !pos) return;
      const vw = el.clientWidth || 900;
      const vh = el.clientHeight || 600;
      const targetK = Math.max(0.88, Math.min(1.1, transformRef.current.k));
      const cx = pos.x + SCHEMA_NODE_WIDTH / 2;
      const cy = pos.y + SCHEMA_NODE_HEADER_HEIGHT / 2 + 70;
      setTransform({
        x: vw / 2 - cx * targetK,
        y: vh / 2 - cy * targetK,
        k: targetK,
      });
      if (pin) {
        setPinnedNodeIds((prev) => {
          const next = new Set(prev);
          next.add(nodeId);
          return next;
        });
      }
    },
    [nodePositions],
  );

  // Yuqori qidiruv satridan focusTargetId kelganda markazlash
  const lastFocusedTargetRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusTargetId) {
      lastFocusedTargetRef.current = null;
      return;
    }
    if (lastFocusedTargetRef.current === focusTargetId) return;
    if (!nodePositions[focusTargetId]) return;
    lastFocusedTargetRef.current = focusTargetId;
    focusOnNode(focusTargetId, true);
  }, [focusTargetId, nodePositions, focusOnNode]);

  // Hover timerlarini tozalash
  const draggingNodeIdRef = useRef<string | null>(draggingNodeId);
  const isPanningRef = useRef(isPanning);
  const hoveredNodeIdRef = useRef<string | null>(hoveredNodeId);
  const nodePositionsRef = useRef(nodePositions);
  const activePointerCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    draggingNodeIdRef.current = draggingNodeId;
    isPanningRef.current = isPanning;
    hoveredNodeIdRef.current = hoveredNodeId;
    nodePositionsRef.current = nodePositions;
  }, [draggingNodeId, isPanning, hoveredNodeId, nodePositions]);

  useEffect(() => {
    return () => {
      if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
      if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
      activePointerCleanupRef.current?.();
      activePointerCleanupRef.current = null;
    };
  }, []);

  const handleNodeMouseEnter = useCallback((nodeId: string) => {
    if (draggingNodeIdRef.current || isPanningRef.current) return;
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (hoveredNodeIdRef.current === nodeId) return;
    if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
    hoverOpenTimerRef.current = window.setTimeout(() => {
      setHoveredNodeId(nodeId);
    }, 75);
  }, []);

  const handleNodeMouseLeave = useCallback((nodeId: string) => {
    if (hoverOpenTimerRef.current) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoveredNodeId((prev) => (prev === nodeId ? null : prev));
    }, 150);
  }, []);

  const handleTogglePin = useCallback((nodeId: string) => {
    setPinnedNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }, []);

  // Tugunni sudrab joyini o'zgartirish (ref orqali barqaror callback — React.memo buzilmaydi)
  const handleStartNodeDrag = useCallback(
    (nodeId: string, startClientX: number, startClientY: number) => {
      const initialPos = nodePositionsRef.current[nodeId];
      if (!initialPos) return;
      activePointerCleanupRef.current?.();
      setDraggingNodeId(nodeId);
      setHoveredNodeId(null);

      const handleMove = (ev: PointerEvent) => {
        hasUserInteractedRef.current = true;
        const k = transformRef.current.k || 1;
        const dx = (ev.clientX - startClientX) / k;
        const dy = (ev.clientY - startClientY) / k;
        setManualPositions((prev) => ({
          ...prev,
          [nodeId]: {
            x: initialPos.x + dx,
            y: initialPos.y + dy,
          },
        }));
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
        if (activePointerCleanupRef.current === cleanup) {
          activePointerCleanupRef.current = null;
        }
      };

      const handleUp = () => {
        setDraggingNodeId(null);
        cleanup();
      };

      activePointerCleanupRef.current = cleanup;
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [],
  );

  // Canvas fonini ushlab surish (Pan)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    // Tugun ichidan kelgan eventlarni e'tiborsiz qoldirish
    if ((e.target as HTMLElement).closest('[data-schema-node-id]')) return;

    activePointerCleanupRef.current?.();
    setIsPanning(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = transformRef.current.x;
    const origY = transformRef.current.y;

    const handleMove = (ev: PointerEvent) => {
      hasUserInteractedRef.current = true;
      setTransform((prev) => ({
        ...prev,
        x: origX + (ev.clientX - startX),
        y: origY + (ev.clientY - startY),
      }));
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      if (activePointerCleanupRef.current === cleanup) {
        activePointerCleanupRef.current = null;
      }
    };

    const handleUp = () => {
      setIsPanning(false);
      cleanup();
    };

    activePointerCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  // Kursor nuqtasi bo'yicha Zoom (Wheel)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    hasUserInteractedRef.current = true;
    setTransform((prev) => {
      const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
      const ratio = nextK / prev.k;
      return {
        x: mx - (mx - prev.x) * ratio,
        y: my - (my - prev.y) * ratio,
        k: nextK,
      };
    });
  };

  const handleZoomBy = (factor: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    hasUserInteractedRef.current = true;
    setTransform((prev) => {
      const nextK = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev.k * factor));
      const ratio = nextK / prev.k;
      return {
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
        k: nextK,
      };
    });
  };

  const handleResetLayout = () => {
    hasUserInteractedRef.current = false;
    hasRestoredCameraRef.current = false;
    setManualPositions({});
    clearPersistedSchemaPositions({ showAllEdgeLabels, sidebarOpen });
    const fresh: Record<string, Point2D> = {};
    for (const n of nodes) {
      fresh[n.id] = baseLayout[n.id]
        ? { x: baseLayout[n.id].x, y: baseLayout[n.id].y }
        : { x: 64, y: 64 };
    }
    fitToView(fresh);
  };

  const hasSavedCustomPositions = Object.keys(manualPositions).length > 0;

  // Parallel qirralar uchun lane offset va ortogonal geometriya
  const renderedEdges = useMemo(() => {
    const corridorGroups = new Map<string, IGraphEdge[]>();
    for (const e of edges) {
      const sPos = nodePositions[e.from];
      const tPos = nodePositions[e.to];
      if (!sPos || !tPos) continue;
      const key = `${Math.round(sPos.x / 80)}__${Math.round(tPos.x / 80)}`;
      const list = corridorGroups.get(key);
      if (list) list.push(e);
      else corridorGroups.set(key, [e]);
    }

    const offsetByEdgeId = new Map<string, number>();
    for (const group of corridorGroups.values()) {
      const n = group.length;
      group.forEach((e, idx) => {
        const centered = idx - (n - 1) / 2;
        offsetByEdgeId.set(e.id, Math.max(-44, Math.min(44, centered * 14)));
      });
    }

    return edges
      .map((edge) => {
        const sPos = nodePositions[edge.from];
        const tPos = nodePositions[edge.to];
        if (!sPos || !tPos) return null;
        const targetNode = nodeById.get(edge.to);
        const targetVisual = targetNode ? getRoleVisualConfig(targetNode) : null;
        const laneOffset = offsetByEdgeId.get(edge.id) ?? 0;
        const geom = computeOrthogonalEdgePath(sPos, tPos, laneOffset);

        const isActiveEdge = activeChain.edgeIds.has(edge.id);
        const isDimmedEdge = hasActiveFocus && !isActiveEdge;

        return {
          edge,
          geom,
          strokeColor: isActiveEdge
            ? targetVisual?.edgeStroke || 'var(--primary)'
            : 'var(--muted-foreground)',
          isActiveEdge,
          isDimmedEdge,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [edges, nodePositions, nodeById, activeChain.edgeIds, hasActiveFocus]);

  const zoomPercent = Math.round(transform.k * 100);

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-muted/40 dark:bg-background">
      {/* 1. Chap yig'iluvchi "Kartalar" paneli (DrawSQL Tables paneli uslubida) */}
      {sidebarOpen && (
        <SchemaDiagramSidebar
          nodes={nodes}
          pinnedNodeIds={pinnedNodeIds}
          hoveredNodeId={hoveredNodeId || sidebarHoveredId}
          activeChainNodeIds={activeChain.nodeIds}
          onHoverNode={setSidebarHoveredId}
          onSelectNodeFromList={(node) => focusOnNode(node.id, true)}
        />
      )}

      {/* 2. Asosiy Nuqtali (Dot-Grid) Sxema Kanvasi */}
      <div
        ref={viewportRef}
        onPointerDown={handleCanvasPointerDown}
        onWheel={handleWheel}
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(148, 163, 184, 0.32) 1px, transparent 1px)',
          backgroundSize: `${Math.max(12, 22 * transform.k)}px ${Math.max(12, 22 * transform.k)}px`,
          backgroundPosition: `${transform.x}px ${transform.y}px`,
        }}
        className={cn(
          'relative flex-1 h-full overflow-hidden',
          isPanning ? 'cursor-grabbing' : 'cursor-grab',
        )}
      >
        {/* Chap yuqori tezkor panel (Sidebar toggle + Ko'rsatma) */}
        <div className="absolute top-3 left-3 z-30 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              hasUserInteractedRef.current = true;
              setSidebarOpen((prev) => !prev);
            }}
            className="h-8 w-8 bg-card dark:bg-card border border-border dark:border-border shadow-xs flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/60 rounded-sm cursor-pointer transition-colors"
            title={sidebarOpen ? 'Kartalar panelini yashirish' : 'Kartalar panelini ochish'}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>

          <div className="hidden md:flex items-center gap-2 h-8 px-2.5 bg-card/95 dark:bg-card/95 backdrop-blur-xs border border-border dark:border-border shadow-xs rounded-sm text-[11px] text-muted-foreground">
            <span>
              Karta ustiga <strong className="text-foreground">hover</strong> — arizalar ro‘yxati
            </span>
            <span className="text-border">•</span>
            <span>
              <strong className="text-foreground">Bosish</strong> — qulflash
            </span>
            <span className="text-border">•</span>
            <span>
              <strong className="text-foreground">Sudrash</strong> — joyini o‘zgartirish
            </span>
          </div>
        </div>

        {/* Bo'sh holat (masalan, "Faqat kartalar" yoqilganda karta topilmasa) */}
        {nodes.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-xs text-muted-foreground p-6 text-center pointer-events-none">
            <span className="font-semibold text-foreground">
              Ushbu filtr bo‘yicha sxema tugunlari topilmadi
            </span>
            <span className="mt-1">“Faqat kartalar” yoki boshqa filtrlarni o‘chirib ko‘ring.</span>
          </div>
        ) : (
          /* Sinxron Transform qatlami (SVG chiziqlar + DOM kartalar 1:1 koordinatada) */
          <div
            style={{
              transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.k})`,
              transformOrigin: '0 0',
              position: 'absolute',
              top: 0,
              left: 0,
            }}
          >
            {/* A. SVG Ortogonal Qirralar Qatlami */}
            <svg
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: 1,
                height: 1,
                overflow: 'visible',
                pointerEvents: 'none',
              }}
            >
              <defs>
                <marker
                  id="schema-arrow-default"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--muted-foreground)" />
                </marker>
                <marker
                  id="schema-arrow-active"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--primary)" />
                </marker>
                <marker
                  id="schema-arrow-red"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--danger)" />
                </marker>
                <marker
                  id="schema-arrow-amber"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--warning)" />
                </marker>
              </defs>

              {/* Avval nofaol qirralar, keyin faol qirralar (ustma-ust ko'rinishi tiniq bo'lishi uchun) */}
              {renderedEdges
                .filter((item) => !item.isActiveEdge)
                .map(({ edge, geom, isDimmedEdge }) => (
                  <path
                    key={edge.id}
                    d={geom.path}
                    fill="none"
                    stroke="var(--muted-foreground)"
                    strokeOpacity={isDimmedEdge ? 0.16 : 0.78}
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    markerEnd="url(#schema-arrow-default)"
                  />
                ))}

              {renderedEdges
                .filter((item) => item.isActiveEdge)
                .map(({ edge, geom, strokeColor }) => {
                  const markerId =
                    strokeColor === 'var(--danger)'
                      ? 'url(#schema-arrow-red)'
                      : strokeColor === 'var(--warning)'
                        ? 'url(#schema-arrow-amber)'
                        : 'url(#schema-arrow-active)';

                  return (
                    <g key={`active-${edge.id}`}>
                      <path
                        d={geom.path}
                        fill="none"
                        stroke={strokeColor}
                        strokeOpacity={0.2}
                        strokeWidth={5.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d={geom.path}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        markerEnd={markerId}
                      />
                    </g>
                  );
                })}
            </svg>

            {/* B. Qirralardagi Summa & Provayder Yorliqlari (Faol zanjirda yoki "Summalar" yoqilganda) */}
            {renderedEdges.map(({ edge, geom, isActiveEdge, strokeColor }) => {
              if (!showAllEdgeLabels && !isActiveEdge) return null;
              const amountVal = edge.displayAmount ?? edge.amount;
              if (!amountVal || amountVal <= 0) return null;
              const provider = getProviderDisplayName(edge.paymentProvider);

              return (
                <div
                  key={`label-${edge.id}`}
                  style={{
                    position: 'absolute',
                    left: geom.labelX,
                    top: geom.labelY,
                    transform: 'translate(-50%, -50%)',
                    borderColor: isActiveEdge ? strokeColor : undefined,
                  }}
                  className={cn(
                    'pointer-events-none px-1.5 py-0.5 rounded-sm bg-card/95 dark:bg-card/95 border text-[9.5px] font-mono whitespace-nowrap shadow-xs',
                    isActiveEdge
                      ? 'z-[25] font-bold text-foreground'
                      : 'z-[15] border-border/80 text-muted-foreground',
                  )}
                >
                  <span>{formatCompactSum(amountVal, edge.currency)}</span>
                  {provider && provider !== "Noma'lum" && (
                    <span className="text-muted-foreground font-sans ml-1">· {provider}</span>
                  )}
                </div>
              );
            })}

            {/* C. DOM Karta Tugunlari (1-qator karta raqami + Hover Accordion + Arizalar Ro'yxati) */}
            {nodes.map((node) => {
              const pos = nodePositions[node.id] || { x: 64, y: 64 };
              const isHovered = hoveredNodeId === node.id || sidebarHoveredId === node.id;
              const isPinned = pinnedNodeIds.has(node.id);
              const isExpanded = (isHovered || isPinned) && draggingNodeId !== node.id;
              const isHighlighted = activeChain.nodeIds.has(node.id);
              const isDimmed = hasActiveFocus && !isHighlighted;
              const isSearchMatch = searchMatchSet.has(node.id);

              return (
                <SchemaDiagramNodeCard
                  key={node.id}
                  node={node}
                  x={pos.x}
                  y={pos.y}
                  isExpanded={isExpanded}
                  isPinned={isPinned}
                  isHovered={isHovered}
                  isHighlighted={isHighlighted}
                  isDimmed={isDimmed}
                  isSearchMatch={isSearchMatch}
                  isDragging={draggingNodeId === node.id}
                  hasIncoming={incomingSet.has(node.id)}
                  hasOutgoing={outgoingSet.has(node.id)}
                  onMouseEnter={handleNodeMouseEnter}
                  onMouseLeave={handleNodeMouseLeave}
                  onTogglePin={handleTogglePin}
                  onOpenDetails={onOpenDetails}
                  onStartDrag={handleStartNodeDrag}
                />
              );
            })}
          </div>
        )}

        {/* 3. Pastki o'ng burchakdagi DrawSQL Boshqaruv Paneli */}
        <div className="absolute bottom-3 right-3 z-30 flex items-center gap-1.5 bg-card/95 dark:bg-card/95 backdrop-blur-xs border border-border dark:border-border shadow-md px-1.5 py-1 rounded-sm">
          <button
            type="button"
            onClick={handleResetLayout}
            className={cn(
              'h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium rounded-xs cursor-pointer transition-colors',
              hasSavedCustomPositions
                ? 'text-primary hover:bg-primary/10'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted',
            )}
            title={
              hasSavedCustomPositions
                ? 'Saqlangan joylashuvni tozalab, avtomatik tartibga qaytarish'
                : 'Kartalarni qaytadan tartiblash (Auto-layout)'
            }
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Tartiblash</span>
            {hasSavedCustomPositions && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-primary shrink-0"
                title="Joylashuv ushbu kompyuterda saqlangan"
              />
            )}
          </button>

          {pinnedNodeIds.size > 0 && (
            <button
              type="button"
              onClick={() => setPinnedNodeIds(new Set())}
              className="h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:bg-primary/10 rounded-xs cursor-pointer transition-colors"
              title="Barcha qulflangan kartalarni yig'ish"
            >
              <ChevronsDownUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Yig‘ish ({pinnedNodeIds.size})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              hasUserInteractedRef.current = true;
              setShowAllEdgeLabels((prev) => !prev);
            }}
            className={cn(
              'h-7 px-2 inline-flex items-center gap-1 text-[11px] font-medium rounded-xs cursor-pointer transition-colors',
              showAllEdgeLabels
                ? 'bg-primary/12 text-primary'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted',
            )}
            title="O'tkazma summalarini barcha chiziqlarda ko'rsatish"
          >
            <Tag className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Summalar</span>
          </button>

          <div className="h-4 w-px bg-border mx-0.5" />

          <button
            type="button"
            onClick={() => {
              hasUserInteractedRef.current = true;
              fitToView();
            }}
            className="h-7 w-7 inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted rounded-xs cursor-pointer transition-colors"
            title="Ekranga moslash (Fit to view)"
          >
            <Compass className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => handleZoomBy(0.85)}
            className="h-7 w-7 inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted rounded-xs cursor-pointer transition-colors"
            title="Kichraytirish"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          <span className="w-10 text-center font-mono text-[11px] font-semibold text-foreground">
            {zoomPercent}%
          </span>

          <button
            type="button"
            onClick={() => handleZoomBy(1.18)}
            className="h-7 w-7 inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted rounded-xs cursor-pointer transition-colors"
            title="Kattalashtirish"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
