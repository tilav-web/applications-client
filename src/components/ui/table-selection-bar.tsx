import { Check, CheckCheck, ChevronDown, Minus, X } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  findMatchingTableShortcut,
  hasOpenModalDialog,
  isEditableKeyboardTarget,
  type TableShortcutItem,
} from '@/components/ui/table-shortcuts.utils';
import { cn } from '@/lib/utils';

export type BulkSelectionPayload<F = Record<string, string | undefined>> =
  { mode: 'ids'; ids: string[] } | { mode: 'filter'; filters: F; excluded_ids: string[] };

export interface UseTableSelectionOptions {
  /** Sahifalar (pagination) almashganda ham oldingi sahifada belgilangan ID larni saqlab qolish */
  persistAcrossPages?: boolean;
  /** Joriy filtr bo'yicha jami yozuvlar soni ("Barchasini tanlash" banneri uchun) */
  totalFilteredCount?: number;
  /** Qo'lda `ids` rejimida bir martalik maksimal tanlov chegarasi (default: 500) */
  maxBulkLimit?: number;
  /** Filtrlar o'zgarganda tanlovni avtomatik tozalash uchun kalit */
  resetKey?: string;
}

export function useTableSelection<T extends { id: string }>(
  items: T[] = [],
  options?: UseTableSelectionOptions,
) {
  const persistAcrossPages = options?.persistAcrossPages ?? false;
  const totalFilteredCount = options?.totalFilteredCount ?? items.length;
  const maxBulkLimit = options?.maxBulkLimit ?? 500;
  const resetKey = options?.resetKey;

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [selectionScope, setSelectionScope] = useState<'ids' | 'all_filtered'>('ids');
  const [selectedItemsMap, setSelectedItemsMap] = useState<Record<string, T>>({});
  const prevResetKeyRef = useRef<string | undefined>(resetKey);

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      setSelectedIds([]);
      setExcludedIds([]);
      setSelectedItemsMap({});
      setSelectionScope('ids');
    }
  }, [resetKey]);

  const validSelectedIds = useMemo(() => {
    if (selectedIds.length === 0) return [];
    if (persistAcrossPages) {
      return selectedIds.slice(0, maxBulkLimit);
    }
    const currentSet = new Set(items.map((i) => i.id));
    return selectedIds.filter((id) => currentSet.has(id));
  }, [items, selectedIds, persistAcrossPages, maxBulkLimit]);

  const selectedSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);
  const excludedSet = useMemo(() => new Set(excludedIds), [excludedIds]);

  const selectedItems = useMemo(() => {
    if (selectionScope === 'all_filtered') {
      return items.filter((item) => !excludedSet.has(item.id));
    }
    if (!persistAcrossPages) {
      return items.filter((item) => selectedSet.has(item.id));
    }
    const currentMap = new Map(items.map((i) => [i.id, i]));
    const result: T[] = [];
    for (const id of validSelectedIds) {
      const found = currentMap.get(id) ?? selectedItemsMap[id];
      if (found) result.push(found);
    }
    return result;
  }, [
    selectionScope,
    excludedSet,
    items,
    selectedSet,
    persistAcrossPages,
    validSelectedIds,
    selectedItemsMap,
  ]);

  const effectiveCount =
    selectionScope === 'all_filtered'
      ? Math.max(0, totalFilteredCount - excludedIds.length)
      : validSelectedIds.length;

  const singleSelected =
    selectionScope === 'ids' && validSelectedIds.length === 1 ? (selectedItems[0] ?? null) : null;

  const pageItemIds = useMemo(() => items.map((i) => i.id), [items]);

  const allPageSelected = useMemo(() => {
    if (pageItemIds.length === 0) return false;
    if (selectionScope === 'all_filtered') {
      return pageItemIds.every((id) => !excludedSet.has(id));
    }
    return pageItemIds.every((id) => selectedSet.has(id));
  }, [pageItemIds, selectionScope, excludedSet, selectedSet]);

  const somePageSelected = useMemo(() => {
    if (allPageSelected || pageItemIds.length === 0) return false;
    if (selectionScope === 'all_filtered') {
      return pageItemIds.some((id) => !excludedSet.has(id));
    }
    return pageItemIds.some((id) => selectedSet.has(id));
  }, [allPageSelected, pageItemIds, selectionScope, excludedSet, selectedSet]);

  const isSelected = useCallback(
    (id: string) =>
      selectionScope === 'all_filtered' ? !excludedSet.has(id) : selectedSet.has(id),
    [selectedSet, excludedSet, selectionScope],
  );

  const clearSelection = useCallback(() => {
    setSelectionScope('ids');
    setSelectedIds([]);
    setExcludedIds([]);
    setSelectedItemsMap({});
  }, []);

  const toggleOne = useCallback(
    (id: string) => {
      if (selectionScope === 'all_filtered') {
        setExcludedIds((prev) => {
          const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
          if (totalFilteredCount > 0 && next.length >= totalFilteredCount) {
            setSelectionScope('ids');
            setSelectedIds([]);
            setSelectedItemsMap({});
            return [];
          }
          return next;
        });
        return;
      }

      const matchedItem = items.find((i) => i.id === id);
      if (matchedItem) {
        setSelectedItemsMap((prev) => ({ ...prev, [id]: matchedItem }));
      }
      setSelectedIds((prev) => {
        if (prev.includes(id)) {
          return prev.filter((item) => item !== id);
        }
        if (prev.length >= maxBulkLimit) {
          return prev;
        }
        return [...prev, id];
      });
    },
    [selectionScope, totalFilteredCount, items, maxBulkLimit],
  );

  /** Faqat shu qatorni tanlash (bir marta bosish — boshqa tanlovlar bekor qilinadi) */
  const selectOnly = useCallback(
    (id: string) => {
      const matchedItem = items.find((i) => i.id === id);
      setSelectionScope('ids');
      setExcludedIds([]);
      setSelectedIds([id]);
      setSelectedItemsMap(matchedItem ? { [id]: matchedItem } : {});
    },
    [items],
  );

  const toggleAll = useCallback(() => {
    if (selectionScope === 'all_filtered') {
      if (allPageSelected) {
        clearSelection();
      } else {
        const pageSet = new Set(pageItemIds);
        setExcludedIds((prev) => prev.filter((id) => !pageSet.has(id)));
      }
      return;
    }

    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      for (const item of items) {
        next[item.id] = item;
      }
      return next;
    });
    setSelectedIds((prev) => {
      const itemIds = items.map((i) => i.id);
      const allInPrev = itemIds.length > 0 && itemIds.every((id) => prev.includes(id));
      if (!persistAcrossPages) {
        return allInPrev ? [] : itemIds;
      }
      if (allInPrev) {
        const removeSet = new Set(itemIds);
        return prev.filter((id) => !removeSet.has(id));
      }
      const next = [...prev];
      const existing = new Set(prev);
      for (const id of itemIds) {
        if (!existing.has(id) && next.length < maxBulkLimit) {
          next.push(id);
          existing.add(id);
        }
      }
      return next;
    });
  }, [
    selectionScope,
    allPageSelected,
    clearSelection,
    pageItemIds,
    items,
    persistAcrossPages,
    maxBulkLimit,
  ]);

  const selectAllFiltered = useCallback(() => {
    setSelectionScope('all_filtered');
    setExcludedIds([]);
    setSelectedItemsMap((prev) => {
      const next = { ...prev };
      for (const item of items) {
        next[item.id] = item;
      }
      return next;
    });
    setSelectedIds((prev) => {
      const next = [...prev];
      const existing = new Set(prev);
      for (const item of items) {
        if (!existing.has(item.id) && next.length < maxBulkLimit) {
          next.push(item.id);
          existing.add(item.id);
        }
      }
      return next;
    });
  }, [items, maxBulkLimit]);

  const getBulkPayload = useCallback(
    <F extends Record<string, unknown>>(filters: F): BulkSelectionPayload<F> => {
      if (selectionScope === 'all_filtered') {
        return {
          mode: 'filter',
          filters,
          excluded_ids: excludedIds,
        };
      }
      return {
        mode: 'ids',
        ids: validSelectedIds,
      };
    },
    [selectionScope, excludedIds, validSelectedIds],
  );

  return {
    selectedIds: validSelectedIds,
    excludedIds,
    selectedItems,
    singleSelected,
    selectionScope,
    effectiveCount,
    effectiveSelectedCount: effectiveCount,
    allSelected: allPageSelected,
    someSelected: somePageSelected,
    canSelectAllFiltered:
      allPageSelected &&
      selectionScope !== 'all_filtered' &&
      totalFilteredCount > items.length &&
      items.length > 0,
    totalFilteredCount,
    maxBulkLimit,
    isSelected,
    toggleOne,
    selectOnly,
    toggleAll,
    selectAllFiltered,
    clearSelection,
    getBulkPayload,
  };
}

interface TableSelectAllBannerProps {
  pageCount: number;
  selectedCount: number;
  excludedCount?: number;
  totalFilteredCount: number;
  maxBulkLimit?: number;
  selectionScope: 'ids' | 'all_filtered';
  allPageSelected?: boolean;
  canSelectAllFiltered?: boolean;
  entityPluralLabel?: string;
  onSelectAllFiltered: () => void;
  onClear: () => void;
}

export const TableSelectAllBanner: React.FC<TableSelectAllBannerProps> = ({
  pageCount,
  selectedCount,
  excludedCount = 0,
  totalFilteredCount,
  selectionScope,
  allPageSelected = false,
  canSelectAllFiltered = false,
  entityPluralLabel = 'yozuv',
  onSelectAllFiltered,
  onClear,
}) => {
  if (selectionScope === 'all_filtered') {
    const targetCount = Math.max(0, totalFilteredCount - excludedCount);
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-primary/10 border-b border-primary/25 text-xs">
        <div className="flex items-center gap-2 text-foreground">
          <CheckCheck className="h-4 w-4 text-primary shrink-0" />
          <span>
            Joriy filtr bo‘yicha{' '}
            <strong className="font-bold text-primary">{targetCount.toLocaleString()} ta</strong>{' '}
            {entityPluralLabel} tanlandi
            {excludedCount > 0
              ? ` (${excludedCount.toLocaleString()} tasi chiqarib tashlandi).`
              : '.'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="font-semibold text-primary hover:underline cursor-pointer"
        >
          Tanlovni bekor qilish
        </button>
      </div>
    );
  }

  const showCrossPageBanner =
    canSelectAllFiltered ||
    (allPageSelected && totalFilteredCount > pageCount && pageCount > 0) ||
    selectedCount > pageCount;

  if (!showCrossPageBanner) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-muted/60 border-b border-border text-xs">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span>
          Jami{' '}
          <strong className="text-foreground font-semibold">
            {selectedCount.toLocaleString()} ta
          </strong>{' '}
          {entityPluralLabel} belgilandi.
        </span>
        {totalFilteredCount > selectedCount && (
          <button
            type="button"
            onClick={onSelectAllFiltered}
            className="font-semibold text-primary hover:underline cursor-pointer"
          >
            Joriy filtr bo‘yicha barcha {totalFilteredCount.toLocaleString()} ta {entityPluralLabel}
            ni tanlash
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onClear}
        className="text-muted-foreground hover:text-foreground cursor-pointer"
      >
        Tozalash
      </button>
    </div>
  );
};

interface TableCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  ariaLabel?: string;
}

export const TableCheckbox: React.FC<TableCheckboxProps> = ({
  checked,
  indeterminate = false,
  onChange,
  ariaLabel = 'Tanlash',
}) => {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className={cn(
        'h-4 w-4 rounded-[4px] border flex items-center justify-center transition-all cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
        checked || indeterminate
          ? 'bg-primary border-primary text-primary-foreground shadow-2xs'
          : 'bg-background border-muted-foreground/45 hover:border-primary',
      )}
    >
      {indeterminate ? (
        <Minus className="h-3 w-3 stroke-[3]" />
      ) : checked ? (
        <Check className="h-3 w-3 stroke-[3]" />
      ) : null}
    </button>
  );
};

export const TableShortcutKbd: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <kbd
    className={cn(
      'ml-auto inline-flex items-center justify-center min-w-[20px] h-[18px] px-1.5 rounded border border-border/80 bg-muted/70 text-[10px] font-mono font-semibold text-muted-foreground leading-none shrink-0 select-none',
      className,
    )}
  >
    {children}
  </kbd>
);

const EMPTY_SHORTCUTS: readonly TableShortcutItem[] = [];

interface TableActionSelectProps {
  selectedCount: number;
  singleLabel?: string | null;
  onClear: () => void;
  shortcuts?: readonly TableShortcutItem[];
  children: React.ReactNode;
}

export const TableActionSelect: React.FC<TableActionSelectProps> = ({
  selectedCount,
  singleLabel,
  onClear,
  shortcuts = EMPTY_SHORTCUTS,
  children,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const shortcutsRef = useRef<readonly TableShortcutItem[]>(shortcuts);
  const menuOpenRef = useRef(menuOpen);
  const onClearRef = useRef(onClear);

  useEffect(() => {
    shortcutsRef.current = shortcuts;
  }, [shortcuts]);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  useEffect(() => {
    onClearRef.current = onClear;
  }, [onClear]);

  useEffect(() => {
    if (selectedCount === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (hasOpenModalDialog()) return;
      if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) {
        return;
      }

      if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!menuOpenRef.current) {
          e.preventDefault();
          onClearRef.current();
        }
        return;
      }

      if (
        !e.defaultPrevented &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        (e.code === 'KeyM' || (!e.code && e.key.toLowerCase() === 'm'))
      ) {
        e.preventDefault();
        setMenuOpen((prev) => !prev);
        return;
      }

      const matched = findMatchingTableShortcut(e, shortcutsRef.current, menuOpenRef.current);
      if (matched) {
        e.preventDefault();
        e.stopPropagation();
        setMenuOpen(false);
        matched.action();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCount]);

  const effectiveMenuOpen = selectedCount > 0 ? menuOpen : false;

  if (selectedCount === 0) return null;

  return (
    <div className="inline-flex items-center gap-1.5 animate-in fade-in zoom-in-95 duration-150 shrink-0 max-w-full">
      <DropdownMenu open={effectiveMenuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-table-action-trigger="true"
            title="Amallar menyusini ochish (M)"
            className="inline-flex items-center justify-between gap-2 h-9 px-3 min-w-[165px] sm:min-w-[205px] max-w-full rounded-lg border border-primary/50 bg-primary/[0.07] hover:bg-primary/[0.12] text-xs font-semibold text-foreground shadow-2xs transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-5 min-w-5 px-1.5 items-center justify-center rounded bg-primary text-primary-foreground text-[11px] font-bold font-mono shrink-0">
                {selectedCount.toLocaleString()}
              </span>
              <span className="truncate text-primary font-bold">
                {selectedCount === 1
                  ? 'Amalni tanlang...'
                  : `${selectedCount.toLocaleString()} ta: Amallar...`}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-primary shrink-0" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" className="w-72 p-1.5">
          <DropdownMenuLabel className="text-[11px] text-muted-foreground flex items-center justify-between gap-2 py-1 px-2">
            <span className="truncate">
              {selectedCount === 1
                ? singleLabel || '1 ta yozuv tanlandi'
                : `${selectedCount.toLocaleString()} ta yozuv tanlandi`}
            </span>
            <TableShortcutKbd className="text-[9px] h-4 px-1">M</TableShortcutKbd>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {children}
          <DropdownMenuSeparator />
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onClear();
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Tanlovni bekor qilish</span>
            <TableShortcutKbd>Esc</TableShortcutKbd>
          </button>
        </DropdownMenuContent>
      </DropdownMenu>

      <button
        type="button"
        onClick={() => {
          setMenuOpen(false);
          onClear();
        }}
        className="h-9 w-9 rounded-lg border border-border/80 bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer shrink-0"
        title="Tanlovni tozalash (Esc)"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
