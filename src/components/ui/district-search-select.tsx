import { Check, ChevronDown, MapPin, Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { matchesLatinSearch } from '@/lib/transliterate';
import type { District } from '@/types/models';

interface DistrictSearchSelectProps {
  districts: District[];
  value: string | null | undefined;
  onChange: (districtId: string | null, district?: District) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  /** Agar berilsa (masalan 'QASHQADARYO'), ro'yxatda faqat shu viloyat tumanlari chiqadi */
  onlyRegionCode?: string;
  /** True bo'lsa tumanlar viloyatlar bo'yicha guruhlab ko'rsatiladi (Yashash tumani uchun) */
  groupedByRegion?: boolean;
  /** Qidirilgan tuman topilmasa yoki yangi viloyat/tuman/mahalla qo'shish uchun callback (BOSS dan boshqa hodimlar) */
  onQuickAdd?: (searchQuery: string) => void;
  disabled?: boolean;
  allowClear?: boolean;
  size?: 'sm' | 'md';
  /** Modal/Dialog ichida ochilganda kesilib qolmasligi uchun oqim ichida ochish */
  inlineDropdown?: boolean;
  /** Majburiy maydon to'ldirilmaganda qizil chegara bilan ajratish */
  invalid?: boolean;
  className?: string;
}

const DEFAULT_REGION_CODE = 'QASHQADARYO';

export function DistrictSearchSelect({
  districts,
  value,
  onChange,
  placeholder = '-- TUMANNI TANLANG --',
  searchPlaceholder = 'Tuman yoki viloyat nomini qidiring...',
  onlyRegionCode,
  groupedByRegion = false,
  onQuickAdd,
  disabled = false,
  allowClear = true,
  size = 'md',
  inlineDropdown = false,
  invalid = false,
  className = '',
}: DistrictSearchSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const open = isOpen && !disabled;

  // Tashqariga bosilganda yoki Escape bosilganda yopish
  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  // Ochilganda qidiruv inputiga fokus berish
  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 15);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const scopedDistricts = useMemo(() => {
    if (!onlyRegionCode) return districts;
    const target = onlyRegionCode.toUpperCase();
    const filtered = districts.filter((d) => {
      const rCode = d.region?.code?.toUpperCase();
      if (rCode) return rCode === target;
      // Agar region ulanmagan eski tuman bo'lsa faqat joriy tanlangan bo'lsagina ko'rsatamiz
      return false;
    });
    // Agar viloyat bo'yicha bitta ham topilmasa (masalan kesh eski), hamma tumanlarni fallback sifatida ko'rsatamiz
    return filtered.length > 0 ? filtered : districts;
  }, [districts, onlyRegionCode]);

  const selectedDistrict = useMemo(
    () => districts.find((d) => d.id === value) || null,
    [districts, value],
  );

  const filteredDistricts = useMemo(() => {
    const q = search.trim();
    if (!q) return scopedDistricts;
    return scopedDistricts.filter((d) => {
      const dName = d.name || '';
      const rName = d.region?.name || '';
      return matchesLatinSearch(dName, q) || matchesLatinSearch(rName, q);
    });
  }, [scopedDistricts, search]);

  const groupedList = useMemo(() => {
    if (!groupedByRegion) {
      return [
        {
          key: 'all',
          label: '',
          isDefault: true,
          items: [...filteredDistricts].sort((a, b) => (a.name || '').localeCompare(b.name || '')),
        },
      ];
    }

    const map = new Map<
      string,
      { key: string; label: string; isDefault: boolean; items: District[] }
    >();

    for (const d of filteredDistricts) {
      const isDefault = d.region?.code?.toUpperCase() === DEFAULT_REGION_CODE;
      const key = d.region?.id || '__other__';
      const label = d.region?.name || 'Boshqa hududlar';
      if (!map.has(key)) {
        map.set(key, { key, label, isDefault, items: [] });
      }
      map.get(key)!.items.push(d);
    }

    const groups = Array.from(map.values());
    groups.sort((a, b) => {
      if (a.isDefault && !b.isDefault) return -1;
      if (!a.isDefault && b.isDefault) return 1;
      if (a.key === '__other__') return 1;
      if (b.key === '__other__') return -1;
      return a.label.localeCompare(b.label);
    });
    for (const g of groups) {
      g.items.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    }
    return groups;
  }, [filteredDistricts, groupedByRegion]);

  const flatDistricts = useMemo(() => groupedList.flatMap((g) => g.items), [groupedList]);

  const indexById = useMemo(() => {
    const map = new Map<string, number>();
    flatDistricts.forEach((d, idx) => map.set(d.id, idx));
    return map;
  }, [flatDistricts]);

  const safeActiveIndex =
    flatDistricts.length > 0 ? Math.min(Math.max(activeIndex, 0), flatDistricts.length - 1) : -1;

  const heightCls = size === 'sm' ? 'h-9 px-3 py-1.5' : 'h-10 px-3 py-2';

  const handleSelect = (d: District) => {
    onChange(d.id, d);
    setIsOpen(false);
    setSearch('');
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatDistricts.length > 0) {
        const next = (safeActiveIndex + 1) % flatDistricts.length;
        setActiveIndex(next);
        listRef.current
          ?.querySelector<HTMLElement>(`[data-district-idx="${next}"]`)
          ?.scrollIntoView?.({ block: 'nearest' });
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatDistricts.length > 0) {
        const next = (safeActiveIndex - 1 + flatDistricts.length) % flatDistricts.length;
        setActiveIndex(next);
        listRef.current
          ?.querySelector<HTMLElement>(`[data-district-idx="${next}"]`)
          ?.scrollIntoView?.({ block: 'nearest' });
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (safeActiveIndex >= 0 && flatDistricts[safeActiveIndex]) {
        handleSelect(flatDistricts[safeActiveIndex]);
      }
    }
  };

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setIsOpen((prev) => {
            if (prev) {
              setSearch('');
            } else {
              setActiveIndex(0);
            }
            return !prev;
          });
        }}
        className={`${heightCls} w-full rounded-md border text-left text-xs font-semibold shadow-sm focus:outline-none focus:ring-2 flex items-center justify-between gap-2 transition-colors ${
          invalid && !selectedDistrict
            ? 'border-red-500 bg-red-50/50 dark:bg-red-950/25 ring-2 ring-red-500/20 focus:ring-red-500'
            : 'border-input bg-background focus:ring-ring'
        } ${
          disabled
            ? 'bg-muted/50 cursor-not-allowed opacity-60 text-muted-foreground'
            : invalid && !selectedDistrict
              ? 'cursor-pointer hover:border-red-600'
              : 'cursor-pointer hover:border-primary/50'
        }`}
      >
        <span className="truncate flex items-center gap-1.5 min-w-0">
          {selectedDistrict ? (
            <>
              <span className="uppercase text-foreground truncate">
                {selectedDistrict.name || '—'}
              </span>
              {groupedByRegion && selectedDistrict.region?.name && (
                <span className="text-[10px] font-medium normal-case text-muted-foreground shrink-0 hidden sm:inline">
                  ({selectedDistrict.region.name})
                </span>
              )}
            </>
          ) : (
            <span
              className={`uppercase ${
                invalid ? 'text-red-600 dark:text-red-400 font-bold' : 'text-muted-foreground'
              }`}
            >
              {placeholder}
            </span>
          )}
        </span>

        <span className="flex items-center gap-1 shrink-0">
          {allowClear && selectedDistrict && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange(null, undefined);
              }}
              className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              title="Tozalash"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-muted-foreground transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div
          className={`${
            inlineDropdown
              ? 'relative mt-1.5 w-full'
              : 'absolute left-0 right-0 top-full mt-1.5 z-50'
          } rounded-xl border border-border bg-popover text-popover-foreground shadow-xl overflow-hidden animate-in fade-in-0 zoom-in-95 duration-100`}
        >
          {/* SELECT ICHIDAGI QIDIRUV INPUTI */}
          <div className="p-2 border-b border-border/70 bg-muted/20">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={searchPlaceholder}
                className="w-full h-8 rounded-md border border-input bg-background pl-8 pr-7 text-xs focus:outline-none focus:ring-1 focus:ring-primary"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setActiveIndex(0);
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* GURUHLANGAN YOKI ODDIY RO'YXAT */}
          <div
            ref={listRef}
            className={`${size === 'sm' ? 'max-h-48' : 'max-h-64'} overflow-y-auto p-1`}
          >
            {filteredDistricts.length === 0 ? (
              <div className="py-5 px-3 text-center space-y-2.5">
                <p className="text-xs text-muted-foreground">«{search}» bo‘yicha tuman topilmadi</p>
                {onQuickAdd && (
                  <button
                    type="button"
                    onClick={() => {
                      const q = search.trim();
                      setIsOpen(false);
                      setSearch('');
                      onQuickAdd(q);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors cursor-pointer shadow-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {search.trim()
                      ? `«${search.trim()}» — yangi hudud qo‘shish`
                      : 'Yangi viloyat / tuman / mahalla qo‘shish'}
                  </button>
                )}
              </div>
            ) : (
              groupedList.map((group) => (
                <div key={group.key} className="mb-1 last:mb-0">
                  {groupedByRegion && group.label && (
                    <div className="sticky top-0 z-10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary bg-popover/95 backdrop-blur-xs border-b border-border/40 flex items-center gap-1.5">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{group.label}</span>
                      <span className="ml-auto font-mono text-muted-foreground">
                        {group.items.length}
                      </span>
                    </div>
                  )}
                  <div className="py-0.5 space-y-0.5">
                    {group.items.map((d) => {
                      const idx = indexById.get(d.id) ?? -1;
                      const isSelected = d.id === value;
                      const isHighlighted = idx === safeActiveIndex && !isSelected;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          data-district-idx={idx}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelect(d)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-primary text-primary-foreground font-semibold'
                              : isHighlighted
                                ? 'bg-muted text-foreground font-medium'
                                : 'hover:bg-muted text-foreground font-medium'
                          }`}
                        >
                          <span className="uppercase truncate">{d.name || '—'}</span>
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {onQuickAdd && filteredDistricts.length > 0 && (
            <div className="border-t border-border/70 bg-muted/20 p-1.5">
              <button
                type="button"
                onClick={() => {
                  const q = search.trim();
                  setIsOpen(false);
                  setSearch('');
                  onQuickAdd(q);
                }}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-primary hover:bg-primary/10 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Yangi viloyat / tuman / mahalla qo‘shish
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
