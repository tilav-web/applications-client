import { ArrowUpDown, Pin, Search, X } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';

import { cn } from '@/lib/utils';
import type { IGraphNode } from '@/types/models';

import {
  formatCardHeaderTitle,
  formatCompactSum,
  getRoleVisualConfig,
} from './schema-diagram-theme';

type SortMode = 'risk' | 'apps' | 'flow';

interface SchemaDiagramSidebarProps {
  nodes: IGraphNode[];
  pinnedNodeIds: ReadonlySet<string>;
  hoveredNodeId: string | null;
  activeChainNodeIds: ReadonlySet<string>;
  onHoverNode: (nodeId: string | null) => void;
  onSelectNodeFromList: (node: IGraphNode) => void;
}

const ROW_HEIGHT = 52;
const OVERSCAN = 5;

export const SchemaDiagramSidebar: React.FC<SchemaDiagramSidebarProps> = ({
  nodes,
  pinnedNodeIds,
  hoveredNodeId,
  activeChainNodeIds,
  onHoverNode,
  onSelectNodeFromList,
}) => {
  const [localQuery, setLocalQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('risk');
  const [scrollTop, setScrollTop] = useState(0);
  const listViewportHeight = 620;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const cycleSort = () => {
    setSortMode((prev) => (prev === 'risk' ? 'apps' : prev === 'apps' ? 'flow' : 'risk'));
  };

  const sortLabel =
    sortMode === 'risk' ? 'Xavf bo‘yicha' : sortMode === 'apps' ? 'Arizalar soni' : 'Oqim summasi';

  const filteredSortedNodes = useMemo(() => {
    const q = localQuery.trim().toLowerCase().replace(/\s+/g, '');
    const qDigits = localQuery.replace(/\D/g, '');

    const list = q
      ? nodes.filter((n) => {
          const cardDigits = (n.cardNumber || '').replace(/\D/g, '');
          return (
            (n.cardNumber || '').toLowerCase().replace(/\s+/g, '').includes(q) ||
            (n.maskedCard || '').toLowerCase().replace(/\s+/g, '').includes(q) ||
            (qDigits.length >= 3 && cardDigits.includes(qDigits)) ||
            (n.ownerName || '').toLowerCase().replace(/\s+/g, '').includes(q) ||
            (n.bankName || '').toLowerCase().replace(/\s+/g, '').includes(q)
          );
        })
      : [...nodes];

    list.sort((a, b) => {
      if (sortMode === 'apps') {
        const diff = (b.linkedApplications?.length || 0) - (a.linkedApplications?.length || 0);
        if (diff !== 0) return diff;
      } else if (sortMode === 'flow') {
        const diff = b.totalIn + b.totalOut - (a.totalIn + a.totalOut);
        if (diff !== 0) return diff;
      } else {
        if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore;
      }
      return b.totalIn + b.totalOut - (a.totalIn + a.totalOut);
    });

    return list;
  }, [nodes, localQuery, sortMode]);

  return (
    <div className="w-60 shrink-0 h-full bg-white dark:bg-card border-r border-[#d2d6de] dark:border-border flex flex-col overflow-hidden select-none z-20">
      {/* Header — DrawSQL "Tables" paneli uslubida */}
      <div className="px-3 py-2.5 border-b border-border/80 flex items-center justify-between gap-2 shrink-0 bg-muted/30">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-bold text-foreground truncate">Kartalar</span>
          <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-primary/10 text-primary rounded-xs">
            {filteredSortedNodes.length}
          </span>
        </div>

        <button
          type="button"
          onClick={cycleSort}
          className="inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted rounded-xs transition-colors cursor-pointer shrink-0"
          title={`Saralash: ${sortLabel}`}
        >
          <ArrowUpDown className="h-3 w-3" />
          <span className="truncate max-w-[72px]">{sortLabel}</span>
        </button>
      </div>

      {/* Tezkor ichki qidiruv */}
      <div className="p-2 border-b border-border/60 shrink-0">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Karta / bank filtr..."
            className="w-full h-7 pl-7 pr-6 text-[11px] bg-background border border-border rounded-xs focus:outline-none focus:border-primary text-foreground placeholder:text-muted-foreground"
          />
          {localQuery && (
            <button
              type="button"
              onClick={() => setLocalQuery('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Tozalash"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Kartalar ro'yxati (Windowed / Virtualized) */}
      <div
        ref={scrollContainerRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="flex-1 overflow-y-auto"
      >
        {filteredSortedNodes.length === 0 ? (
          <div className="p-4 text-center text-[11px] text-muted-foreground">
            Mos karta topilmadi
          </div>
        ) : (
          (() => {
            const totalCount = filteredSortedNodes.length;
            const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
            const visibleCount = Math.ceil(listViewportHeight / ROW_HEIGHT) + OVERSCAN * 2;
            const endIndex = Math.min(totalCount, startIndex + visibleCount);
            const slice = filteredSortedNodes.slice(startIndex, endIndex);

            return (
              <div
                style={{
                  height: totalCount * ROW_HEIGHT,
                  position: 'relative',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: startIndex * ROW_HEIGHT,
                    left: 0,
                    right: 0,
                  }}
                  className="divide-y divide-border/50"
                >
                  {slice.map((node) => {
                    const visual = getRoleVisualConfig(node);
                    const isPinned = pinnedNodeIds.has(node.id);
                    const isHovered = hoveredNodeId === node.id;
                    const isInChain = activeChainNodeIds.has(node.id);
                    const appsCount = node.linkedApplications?.length || node.reportsCount || 0;
                    const totalFlow = node.totalIn + node.totalOut;

                    return (
                      <button
                        key={node.id}
                        type="button"
                        onMouseEnter={() => onHoverNode(node.id)}
                        onMouseLeave={() => onHoverNode(null)}
                        onClick={() => onSelectNodeFromList(node)}
                        style={{ borderLeftColor: visual.accentColor, height: ROW_HEIGHT }}
                        className={cn(
                          'w-full text-left px-2.5 py-1.5 border-l-[3px] transition-colors cursor-pointer flex flex-col justify-center gap-0.5',
                          isHovered || isPinned
                            ? 'bg-primary/8 dark:bg-primary/15'
                            : isInChain
                              ? 'bg-muted/60'
                              : 'hover:bg-muted/40',
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono text-[11px] font-semibold text-foreground truncate">
                            {formatCardHeaderTitle(node)}
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            {isPinned && (
                              <Pin className="h-2.5 w-2.5 text-primary fill-primary/20" />
                            )}
                            {appsCount > 0 && (
                              <span className="text-[9.5px] font-mono font-semibold text-primary">
                                #{appsCount}
                              </span>
                            )}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1.5 text-[10px] text-muted-foreground">
                          <span className="truncate">
                            {node.ownerName || node.bankName || visual.shortLabel}
                          </span>
                          {totalFlow > 0 && (
                            <span className="font-mono text-[9.5px] text-foreground/80 shrink-0">
                              {formatCompactSum(totalFlow)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()
        )}
      </div>

      {/* Pastki ixcham legenda */}
      <div className="px-2.5 py-2 border-t border-border/70 bg-muted/25 shrink-0 grid grid-cols-2 gap-x-2 gap-y-1 text-[9.5px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-blue-500 shrink-0" /> Jabrlanuvchi
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" /> Tranzit
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" /> Dropper
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-violet-500 shrink-0" /> Kripto / ATM
        </span>
      </div>
    </div>
  );
};
