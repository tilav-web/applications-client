import { Check, CheckCircle2, ChevronDown, Loader2, Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { matchesLatinSearch } from '@/lib/transliterate';

export interface EntitySearchOption {
  id: string;
  label: string;
  sublabel?: string | null;
}

interface EntitySearchSelectProps {
  options: EntitySearchOption[];
  value: string | null | undefined;
  onChange: (id: string | null, option?: EntitySearchOption) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  /** Bazada topilmasa tezkor yaratib biriktirish (AGENTS.md 1.B qoidasi) */
  onQuickCreate?: (query: string) => Promise<void> | void;
  quickCreateLabel?: string;
  isCreating?: boolean;
  isLoading?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
  size?: 'sm' | 'md';
  showLinkedBadge?: boolean;
  className?: string;
}

export function EntitySearchSelect({
  options,
  value,
  onChange,
  placeholder = '-- TANLANG --',
  searchPlaceholder = 'Qidirish (Lotin / Krill)...',
  emptyText = 'Ma’lumot topilmadi',
  onQuickCreate,
  quickCreateLabel = 'bazaga qo‘shib biriktirish',
  isCreating = false,
  isLoading = false,
  disabled = false,
  allowClear = true,
  size = 'md',
  showLinkedBadge = true,
  className = '',
}: EntitySearchSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const open = isOpen && !disabled;

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 15);
      return () => clearTimeout(t);
    }
  }, [open]);

  const selected = useMemo(() => options.find((o) => o.id === value) || null, [options, value]);

  const filtered = useMemo(() => {
    const q = search.trim();
    if (!q) return options;
    return options.filter(
      (o) =>
        matchesLatinSearch(o.label, q) || (o.sublabel ? matchesLatinSearch(o.sublabel, q) : false),
    );
  }, [options, search]);

  const exactExists = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return options.some((o) => o.label.trim().toLowerCase() === q);
  }, [options, search]);

  const safeIdx = filtered.length > 0 ? Math.min(activeIndex, filtered.length - 1) : -1;
  const heightCls = size === 'sm' ? 'h-9 px-2.5 py-1.5' : 'h-10 px-3 py-2';

  const handleSelect = (opt: EntitySearchOption) => {
    onChange(opt.id, opt);
    setIsOpen(false);
    setSearch('');
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        disabled={disabled || isCreating}
        onClick={() => {
          if (disabled) return;
          setIsOpen((p) => {
            if (p) setSearch('');
            else setActiveIndex(0);
            return !p;
          });
        }}
        className={`${heightCls} w-full rounded-md border border-input bg-white dark:bg-background text-left text-xs font-semibold shadow-2xs focus:outline-none focus:ring-2 focus:ring-ring flex items-center justify-between gap-2 transition-colors ${
          disabled
            ? 'opacity-60 cursor-not-allowed bg-muted/50 text-muted-foreground'
            : 'cursor-pointer hover:border-primary/50'
        }`}
      >
        <span className="truncate flex items-center gap-1.5 min-w-0">
          {selected ? (
            <>
              {showLinkedBadge && (
                <span title="Bazadagi ma'lumot biriktirildi" className="inline-flex shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                </span>
              )}
              <span className="text-foreground truncate">{selected.label}</span>
              {selected.sublabel && (
                <span className="text-[10px] text-muted-foreground font-normal truncate hidden sm:inline">
                  ({selected.sublabel})
                </span>
              )}
            </>
          ) : (
            <span className="text-muted-foreground uppercase">{placeholder}</span>
          )}
        </span>

        <span className="flex items-center gap-1 shrink-0">
          {(isLoading || isCreating) && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          )}
          {allowClear && selected && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange(null, undefined);
              }}
              className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
              title="Tozalash"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-muted-foreground transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-border bg-popover text-popover-foreground shadow-xl overflow-hidden animate-in fade-in-0 zoom-in-95 duration-100">
          <div className="p-2 border-b border-border/70 bg-muted/20">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (filtered.length > 0) setActiveIndex((p) => (p + 1) % filtered.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (filtered.length > 0) {
                      setActiveIndex((p) => (p - 1 + filtered.length) % filtered.length);
                    }
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (safeIdx >= 0 && filtered[safeIdx]) {
                      handleSelect(filtered[safeIdx]);
                    } else if (onQuickCreate && search.trim().length >= 3) {
                      const q = search.trim();
                      setIsOpen(false);
                      setSearch('');
                      void onQuickCreate(q);
                    }
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full h-8 rounded-md border border-input bg-background pl-8 pr-7 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto p-1">
            {isLoading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                Yuklanmoqda...
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-4 px-3 text-center space-y-2">
                <p className="text-xs text-muted-foreground">
                  {search.trim() ? `«${search.trim()}» topilmadi` : emptyText}
                </p>
              </div>
            ) : (
              <div className="space-y-0.5">
                {filtered.map((opt, idx) => {
                  const isSel = opt.id === value;
                  const isHi = idx === safeIdx && !isSel;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelect(opt)}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-left transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-primary text-primary-foreground font-semibold'
                          : isHi
                            ? 'bg-muted text-foreground font-medium'
                            : 'hover:bg-muted text-foreground font-medium'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate">{opt.label}</div>
                        {opt.sublabel && (
                          <div
                            className={`text-[10px] truncate ${
                              isSel ? 'text-primary-foreground/80' : 'text-muted-foreground'
                            }`}
                          >
                            {opt.sublabel}
                          </div>
                        )}
                      </div>
                      {isSel && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {onQuickCreate && search.trim().length >= 2 && !exactExists && (
            <div className="border-t border-border/70 bg-emerald-500/5 p-1.5">
              <button
                type="button"
                disabled={isCreating}
                onClick={() => {
                  const q = search.trim();
                  setIsOpen(false);
                  setSearch('');
                  void onQuickCreate(q);
                }}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/15 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  «{search.trim()}» — {quickCreateLabel}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
