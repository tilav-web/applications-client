import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns3,
  GripVertical,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface TableFieldPreferenceDef {
  id: string;
  label: string;
  defaultVisible?: boolean;
  /** Agar true bo'lsa, maydonni yashirib bo'lmaydi */
  locked?: boolean;
  /** Juftlangan yoki qo'shimcha maydonlar haqida qisqa izoh (masalan: "Sanadan + Sanagacha") */
  hint?: string;
}

export type TableColumnDef = TableFieldPreferenceDef;
export type TableFilterDef = TableFieldPreferenceDef;

export interface UseTableFieldPreferencesOptions {
  /** Eski ID larni yangi guruhlangan ID larga xaritasi (migratsiya uchun) */
  legacyIdMap?: Record<string, string>;
}

interface PersistedPreferencesState {
  visibleIds: string[];
  order: string[];
}

const COLUMNS_STORAGE_PREFIX = 'uvd_table_columns:';
const FILTERS_STORAGE_PREFIX = 'uvd_table_filters:';

function normalizeIdList(
  ids: unknown,
  validIdSet: Set<string>,
  legacyIdMap?: Record<string, string>,
): string[] {
  if (!Array.isArray(ids)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const rawId of ids) {
    if (typeof rawId !== 'string') continue;
    const mapped = legacyIdMap?.[rawId] ?? rawId;
    if (validIdSet.has(mapped) && !seen.has(mapped)) {
      result.push(mapped);
      seen.add(mapped);
    }
  }
  return result;
}

function readPersistedPreferences(
  fullStorageKey: string,
  items: readonly TableFieldPreferenceDef[],
  options?: UseTableFieldPreferencesOptions,
): PersistedPreferencesState {
  const defaultOrder = items.map((c) => c.id);
  const defaultVisible = items.filter((c) => c.defaultVisible !== false).map((c) => c.id);
  const validIdSet = new Set(defaultOrder);
  const lockedIds = items.filter((c) => c.locked).map((c) => c.id);

  if (typeof window === 'undefined') {
    return { visibleIds: defaultVisible, order: defaultOrder };
  }

  try {
    const raw = window.localStorage.getItem(fullStorageKey);
    if (!raw) return { visibleIds: defaultVisible, order: defaultOrder };
    const parsed = JSON.parse(raw) as Partial<PersistedPreferencesState>;

    const savedOrder = normalizeIdList(parsed.order, validIdSet, options?.legacyIdMap);
    const seenOrder = new Set(savedOrder);
    const mergedOrder = [...savedOrder];
    for (const id of defaultOrder) {
      if (!seenOrder.has(id)) mergedOrder.push(id);
    }

    const savedVisible = Array.isArray(parsed.visibleIds)
      ? normalizeIdList(parsed.visibleIds, validIdSet, options?.legacyIdMap)
      : defaultVisible;

    const visibleSet = new Set(savedVisible);
    for (const lid of lockedIds) visibleSet.add(lid);

    // Agar tasodifan hammasi o'chib qolgan bo'lsa defaultlarni tiklaymiz
    if (visibleSet.size === 0) {
      for (const id of defaultVisible) visibleSet.add(id);
    }

    return {
      visibleIds: mergedOrder.filter((id) => visibleSet.has(id)),
      order: mergedOrder,
    };
  } catch {
    return { visibleIds: defaultVisible, order: defaultOrder };
  }
}

function savePersistedPreferences(fullStorageKey: string, state: PersistedPreferencesState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(fullStorageKey, JSON.stringify(state));
  } catch {
    // localStorage cheklangan rejimda e'tiborsiz qoldiriladi
  }
}

function useTableFieldPreferences<T extends TableFieldPreferenceDef>(
  storagePrefix: string,
  storageKey: string,
  items: readonly T[],
  options?: UseTableFieldPreferencesOptions,
) {
  const fullStorageKey = `${storagePrefix}${storageKey}`;
  const [state, setState] = useState<PersistedPreferencesState>(() =>
    readPersistedPreferences(fullStorageKey, items, options),
  );

  const itemMap = useMemo(() => {
    const m = new Map<string, T>();
    for (const item of items) m.set(item.id, item);
    return m;
  }, [items]);

  const visibleSet = useMemo(() => new Set(state.visibleIds), [state.visibleIds]);

  const orderedItems = useMemo(() => {
    const list: T[] = [];
    const seen = new Set<string>();
    for (const id of state.order) {
      const item = itemMap.get(id);
      if (item && !seen.has(id)) {
        list.push(item);
        seen.add(id);
      }
    }
    for (const item of items) {
      if (!seen.has(item.id)) {
        list.push(item);
        seen.add(item.id);
      }
    }
    return list;
  }, [state.order, itemMap, items]);

  const visibleItems = useMemo(
    () => orderedItems.filter((c) => visibleSet.has(c.id)),
    [orderedItems, visibleSet],
  );

  const defaultOrder = useMemo(() => items.map((c) => c.id), [items]);
  const defaultVisibleIds = useMemo(
    () => items.filter((c) => c.defaultVisible !== false).map((c) => c.id),
    [items],
  );

  const isCustomized = useMemo(() => {
    if (state.visibleIds.length !== defaultVisibleIds.length) return true;
    for (let i = 0; i < state.visibleIds.length; i++) {
      if (state.visibleIds[i] !== defaultVisibleIds[i]) return true;
    }
    if (state.order.length !== defaultOrder.length) return true;
    for (let i = 0; i < state.order.length; i++) {
      if (state.order[i] !== defaultOrder[i]) return true;
    }
    return false;
  }, [state.visibleIds, state.order, defaultVisibleIds, defaultOrder]);

  const updateState = (updater: (prev: PersistedPreferencesState) => PersistedPreferencesState) => {
    setState((prev) => {
      const next = updater(prev);
      savePersistedPreferences(fullStorageKey, next);
      return next;
    });
  };

  const toggleItem = (id: string) => {
    const item = itemMap.get(id);
    if (!item || item.locked) return;
    updateState((prev) => {
      const exists = prev.visibleIds.includes(id);
      if (exists && prev.visibleIds.length <= 1) {
        // Kamida 1 ta element ko'rinib turishi shart
        return prev;
      }
      const nextSet = new Set(prev.visibleIds);
      if (exists) nextSet.delete(id);
      else nextSet.add(id);
      return {
        ...prev,
        visibleIds: prev.order.filter((itemId) => nextSet.has(itemId)),
      };
    });
  };

  const moveItem = (id: string, direction: 'up' | 'down') => {
    updateState((prev) => {
      const idx = prev.order.indexOf(id);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.order.length) return prev;
      const nextOrder = [...prev.order];
      const [moved] = nextOrder.splice(idx, 1);
      nextOrder.splice(targetIdx, 0, moved);
      const visSet = new Set(prev.visibleIds);
      return {
        order: nextOrder,
        visibleIds: nextOrder.filter((itemId) => visSet.has(itemId)),
      };
    });
  };

  const reorderItem = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    updateState((prev) => {
      const fromIdx = prev.order.indexOf(sourceId);
      const toIdx = prev.order.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const nextOrder = [...prev.order];
      const [moved] = nextOrder.splice(fromIdx, 1);
      nextOrder.splice(toIdx, 0, moved);
      const visSet = new Set(prev.visibleIds);
      return {
        order: nextOrder,
        visibleIds: nextOrder.filter((itemId) => visSet.has(itemId)),
      };
    });
  };

  const showAll = () => {
    updateState((prev) => ({
      ...prev,
      visibleIds: [...prev.order],
    }));
  };

  const resetDefaults = () => {
    const next: PersistedPreferencesState = {
      order: defaultOrder,
      visibleIds: defaultVisibleIds,
    };
    setState(next);
    savePersistedPreferences(fullStorageKey, next);
  };

  return {
    orderedItems,
    visibleItems,
    visibleSet,
    isCustomized,
    toggleItem,
    moveItem,
    reorderItem,
    showAll,
    resetDefaults,
  };
}

export function useTableColumns<T extends TableColumnDef>(
  storageKey: string,
  columns: readonly T[],
  options?: UseTableFieldPreferencesOptions,
) {
  const prefs = useTableFieldPreferences(COLUMNS_STORAGE_PREFIX, storageKey, columns, options);
  return {
    orderedColumns: prefs.orderedItems,
    visibleColumns: prefs.visibleItems,
    visibleSet: prefs.visibleSet,
    isCustomized: prefs.isCustomized,
    toggleColumn: prefs.toggleItem,
    moveColumn: prefs.moveItem,
    reorderColumn: prefs.reorderItem,
    showAll: prefs.showAll,
    resetDefaults: prefs.resetDefaults,
  };
}

export function useTableFilters<T extends TableFilterDef>(
  storageKey: string,
  filters: readonly T[],
  options?: UseTableFieldPreferencesOptions,
) {
  const prefs = useTableFieldPreferences(FILTERS_STORAGE_PREFIX, storageKey, filters, options);
  return {
    orderedFilters: prefs.orderedItems,
    visibleFilters: prefs.visibleItems,
    visibleSet: prefs.visibleSet,
    isCustomized: prefs.isCustomized,
    toggleFilter: prefs.toggleItem,
    moveFilter: prefs.moveItem,
    reorderFilter: prefs.reorderItem,
    showAll: prefs.showAll,
    resetDefaults: prefs.resetDefaults,
  };
}

interface TableFieldsManagerPopoverProps {
  buttonLabel: string;
  panelTitle: string;
  searchPlaceholder: string;
  emptyText: string;
  icon: ReactNode;
  orderedItems: readonly TableFieldPreferenceDef[];
  visibleSet: ReadonlySet<string>;
  isCustomized: boolean;
  onToggle: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onReorder?: (sourceId: string, targetId: string) => void;
  onShowAll: () => void;
  onReset: () => void;
  className?: string;
}

function TableFieldsManagerPopover({
  buttonLabel,
  panelTitle,
  searchPlaceholder,
  emptyText,
  icon,
  orderedItems,
  visibleSet,
  isCustomized,
  onToggle,
  onMove,
  onReorder,
  onShowAll,
  onReset,
  className,
}: TableFieldsManagerPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearch('');
        setDraggedId(null);
        setDragOverId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setSearch('');
        setDraggedId(null);
        setDragOverId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orderedItems;
    return orderedItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || (item.hint && item.hint.toLowerCase().includes(q)),
    );
  }, [orderedItems, search]);

  // Ko'rinadigan elementlarning real chiqish tartib raqamlari (#1, #2, ...)
  const visiblePositionMap = useMemo(() => {
    const map = new Map<string, number>();
    let pos = 1;
    for (const item of orderedItems) {
      if (visibleSet.has(item.id)) {
        map.set(item.id, pos++);
      }
    }
    return map;
  }, [orderedItems, visibleSet]);

  const visibleCount = visibleSet.size;
  const totalCount = orderedItems.length;
  const isSearching = search.trim().length > 0;
  const canDrag = !isSearching && Boolean(onReorder);

  return (
    <div ref={containerRef} className={cn('relative inline-flex', className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setIsOpen((prev) => !prev)}
        className={cn(
          'h-8 px-2.5 text-xs font-semibold gap-1.5 cursor-pointer bg-background hover:bg-muted/70',
          (isOpen || isCustomized) && 'border-primary/50 text-foreground',
        )}
      >
        {icon}
        <span>{buttonLabel}</span>
        <Badge
          variant="secondary"
          className={cn(
            'h-4 px-1.5 text-[10px] font-mono',
            isCustomized && 'bg-primary/12 text-primary border border-primary/30',
          )}
        >
          {visibleCount}/{totalCount}
        </Badge>
      </Button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1.5 z-50 w-80 sm:w-90 rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl overflow-hidden animate-in fade-in-0 zoom-in-95 duration-100">
          {/* Header */}
          <div className="px-3 py-2.5 border-b border-border/70 bg-muted/25 flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-foreground block">{panelTitle}</span>
              {canDrag && (
                <span className="text-[10px] text-muted-foreground">
                  Tartibni sudrab yoki strelka bilan o‘zgartiring
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {visibleCount < totalCount && (
                <button
                  type="button"
                  onClick={onShowAll}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Barchasi
                </button>
              )}
              {isCustomized && (
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Standart holatga qaytarish"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Standart</span>
                </button>
              )}
            </div>
          </div>

          {/* Search */}
          {totalCount > 8 && (
            <div className="p-2 border-b border-border/60 bg-muted/10">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full h-7.5 rounded-md border border-input bg-background pl-8 pr-7 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Items List */}
          <div className="max-h-84 overflow-y-auto p-1.5 space-y-0.5">
            {filteredItems.length === 0 ? (
              <div className="py-5 text-center text-xs text-muted-foreground">{emptyText}</div>
            ) : (
              filteredItems.map((item, idx) => {
                const checked = visibleSet.has(item.id);
                const isOnlyVisible = checked && visibleCount <= 1;
                const disabled = Boolean(item.locked || isOnlyVisible);
                const visiblePos = visiblePositionMap.get(item.id);
                const isDragging = draggedId === item.id;
                const isDragOver = dragOverId === item.id && draggedId !== item.id;

                return (
                  <div
                    key={item.id}
                    draggable={canDrag}
                    onDragStart={(e) => {
                      if (!canDrag) return;
                      setDraggedId(item.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', item.id);
                    }}
                    onDragOver={(e) => {
                      if (!canDrag || !draggedId || draggedId === item.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverId !== item.id) setDragOverId(item.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverId === item.id) setDragOverId(null);
                    }}
                    onDrop={(e) => {
                      if (!canDrag) return;
                      e.preventDefault();
                      const srcId = draggedId || e.dataTransfer.getData('text/plain');
                      if (srcId && srcId !== item.id && onReorder) {
                        onReorder(srcId, item.id);
                      }
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    className={cn(
                      'group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-xs transition-all border border-transparent',
                      checked ? 'hover:bg-muted/70' : 'hover:bg-muted/40 opacity-75',
                      canDrag && 'cursor-grab active:cursor-grabbing',
                      isDragging && 'opacity-40 bg-muted/50',
                      isDragOver && 'border-primary bg-primary/10',
                    )}
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      {canDrag && (
                        <GripVertical className="h-3.5 w-3.5 text-muted-foreground/60 group-hover:text-muted-foreground shrink-0" />
                      )}

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onToggle(item.id)}
                        className={cn(
                          'flex-1 flex items-center gap-2 text-left min-w-0',
                          disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                            checked
                              ? 'bg-primary border-primary text-primary-foreground'
                              : 'border-input bg-background',
                          )}
                        >
                          {checked && <Check className="h-3 w-3 stroke-[2.5]" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={cn(
                                'truncate',
                                checked
                                  ? 'font-semibold text-foreground'
                                  : 'font-medium text-muted-foreground',
                              )}
                            >
                              {item.label}
                            </span>
                            {visiblePos !== undefined && (
                              <span
                                className="text-[10px] font-mono px-1 rounded bg-muted text-muted-foreground shrink-0"
                                title={`Ko‘rinish tartibi: ${visiblePos}-o‘rin`}
                              >
                                #{visiblePos}
                              </span>
                            )}
                          </div>
                          {item.hint && (
                            <span className="block text-[10px] text-primary/80 dark:text-primary/70 truncate">
                              {item.hint}
                            </span>
                          )}
                        </div>
                      </button>
                    </div>

                    {/* Tartibini o'zgartirish */}
                    {!isSearching && (
                      <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMove(item.id, 'up')}
                          className="h-5 w-5 rounded hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                          title="Yuqoriga surish"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === orderedItems.length - 1}
                          onClick={() => onMove(item.id, 'down')}
                          className="h-5 w-5 rounded hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                          title="Pastga surish"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface TableColumnsManagerProps {
  orderedColumns: readonly TableColumnDef[];
  visibleSet: ReadonlySet<string>;
  isCustomized: boolean;
  onToggle: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onReorder?: (sourceId: string, targetId: string) => void;
  onShowAll: () => void;
  onReset: () => void;
  className?: string;
}

export function TableColumnsManager({
  orderedColumns,
  visibleSet,
  isCustomized,
  onToggle,
  onMove,
  onReorder,
  onShowAll,
  onReset,
  className,
}: TableColumnsManagerProps) {
  return (
    <TableFieldsManagerPopover
      buttonLabel="Ustunlar"
      panelTitle="Jadval ustunlari"
      searchPlaceholder="Ustun nomini qidiring..."
      emptyText="Ustun topilmadi"
      icon={<Columns3 className="h-3.5 w-3.5 text-primary shrink-0" />}
      orderedItems={orderedColumns}
      visibleSet={visibleSet}
      isCustomized={isCustomized}
      onToggle={onToggle}
      onMove={onMove}
      onReorder={onReorder}
      onShowAll={onShowAll}
      onReset={onReset}
      className={className}
    />
  );
}

interface TableFiltersManagerProps {
  orderedFilters: readonly TableFilterDef[];
  visibleSet: ReadonlySet<string>;
  isCustomized: boolean;
  onToggle: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onReorder?: (sourceId: string, targetId: string) => void;
  onShowAll: () => void;
  onReset: () => void;
  className?: string;
}

export function TableFiltersManager({
  orderedFilters,
  visibleSet,
  isCustomized,
  onToggle,
  onMove,
  onReorder,
  onShowAll,
  onReset,
  className,
}: TableFiltersManagerProps) {
  return (
    <TableFieldsManagerPopover
      buttonLabel="Filtrlar"
      panelTitle="Qidiruv filtrlari"
      searchPlaceholder="Filtr nomini qidiring..."
      emptyText="Filtr topilmadi"
      icon={<SlidersHorizontal className="h-3.5 w-3.5 text-primary shrink-0" />}
      orderedItems={orderedFilters}
      visibleSet={visibleSet}
      isCustomized={isCustomized}
      onToggle={onToggle}
      onMove={onMove}
      onReorder={onReorder}
      onShowAll={onShowAll}
      onReset={onReset}
      className={className}
    />
  );
}
