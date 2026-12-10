import {
  ArrowDown,
  ArrowDownAZ,
  ArrowDownNarrowWide,
  ArrowUp,
  ArrowUpAZ,
  ArrowUpNarrowWide,
  Calendar,
  Check,
  ChevronDown,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import React, { memo, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type ColumnSortDirection = 'asc' | 'desc';

export interface ColumnSortState {
  by: string;
  order: ColumnSortDirection;
}

export interface ColumnSortOption {
  field: string;
  label?: string;
  kind: 'text' | 'number' | 'date';
}

export interface ColumnFilterOption {
  value: string;
  label: string;
  hint?: string;
  dotColor?: string;
}

export interface ColumnFilterPreset {
  label: string;
  values: string[];
}

export interface NumberRangePreset {
  label: string;
  min?: string;
  max?: string;
}

export type ColumnFilterControl =
  | {
      kind: 'text';
      id: string;
      label: string;
      value: string;
      onChange: (value: string) => void;
      placeholder?: string;
      mono?: boolean;
    }
  | {
      kind: 'multi-select';
      id: string;
      label: string;
      values: string[];
      onChange: (values: string[]) => void;
      options: ColumnFilterOption[];
      presets?: ColumnFilterPreset[];
      searchPlaceholder?: string;
    }
  | {
      kind: 'select';
      id: string;
      label: string;
      value: string;
      onChange: (value: string) => void;
      options: ColumnFilterOption[];
      allLabel?: string;
      searchable?: boolean;
    }
  | {
      kind: 'number-range';
      id: string;
      label: string;
      min: string;
      max: string;
      onMinChange: (value: string) => void;
      onMaxChange: (value: string) => void;
      unit?: string;
      presets?: NumberRangePreset[];
    }
  | {
      kind: 'date-range';
      id: string;
      label: string;
      from: string;
      to: string;
      onFromChange: (value: string) => void;
      onToChange: (value: string) => void;
    };

export interface TableColumnFilterProps {
  label: string;
  controls?: ColumnFilterControl[];
  sort?: {
    options: ColumnSortOption[];
    current: ColumnSortState | null;
    onChange: (next: ColumnSortState | null) => void;
  };
  align?: 'start' | 'center' | 'end';
  className?: string;
}

function isControlActive(control: ColumnFilterControl): boolean {
  switch (control.kind) {
    case 'text':
      return control.value.trim().length > 0;
    case 'multi-select':
      return control.values.length > 0;
    case 'select':
      return control.value.trim().length > 0;
    case 'number-range':
      return control.min.trim().length > 0 || control.max.trim().length > 0;
    case 'date-range':
      return control.from.trim().length > 0 || control.to.trim().length > 0;
  }
}

function clearControl(control: ColumnFilterControl): void {
  switch (control.kind) {
    case 'text':
      control.onChange('');
      break;
    case 'multi-select':
      control.onChange([]);
      break;
    case 'select':
      control.onChange('');
      break;
    case 'number-range':
      control.onMinChange('');
      control.onMaxChange('');
      break;
    case 'date-range':
      control.onFromChange('');
      control.onToChange('');
      break;
  }
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDatePresets(): Array<{ label: string; from: string; to: string }> {
  const now = new Date();
  const today = formatLocalDate(now);

  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(now.getDate() - 1);
  const yesterday = formatLocalDate(yesterdayDate);

  const last7Date = new Date(now);
  last7Date.setDate(now.getDate() - 6);
  const last7 = formatLocalDate(last7Date);

  const monthStart = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 1));

  const prevMonthStart = formatLocalDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const prevMonthEnd = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 0));

  const yearStart = formatLocalDate(new Date(now.getFullYear(), 0, 1));

  return [
    { label: 'Bugun', from: today, to: today },
    { label: 'Kecha', from: yesterday, to: yesterday },
    { label: 'Oxirgi 7 kun', from: last7, to: today },
    { label: 'Shu oy', from: monthStart, to: today },
    { label: 'O‘tgan oy', from: prevMonthStart, to: prevMonthEnd },
    { label: 'Shu yil', from: yearStart, to: today },
  ];
}

function getSortLabels(kind: ColumnSortOption['kind']): {
  asc: string;
  desc: string;
} {
  if (kind === 'number') {
    return {
      asc: 'Eng kichikdan → kattaga',
      desc: 'Eng kattadan → kichikka',
    };
  }
  if (kind === 'date') {
    return {
      asc: 'Eng eskidan → yangiga',
      desc: 'Eng yangidan → eskiga',
    };
  }
  return {
    asc: 'A → Z bo‘yicha saralash',
    desc: 'Z → A bo‘yicha saralash',
  };
}

const MultiSelectControlView: React.FC<{
  control: Extract<ColumnFilterControl, { kind: 'multi-select' }>;
}> = ({ control }) => {
  const [search, setSearch] = useState('');

  const selectedSet = useMemo(() => new Set(control.values), [control.values]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return control.options;
    return control.options.filter(
      (o) => o.label.toLowerCase().includes(q) || (o.hint && o.hint.toLowerCase().includes(q)),
    );
  }, [control.options, search]);

  const toggleValue = (val: string) => {
    if (selectedSet.has(val)) {
      control.onChange(control.values.filter((v) => v !== val));
    } else {
      control.onChange([...control.values, val]);
    }
  };

  const allFilteredSelected =
    filteredOptions.length > 0 && filteredOptions.every((o) => selectedSet.has(o.value));

  const handleToggleAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredOptions.map((o) => o.value));
      control.onChange(control.values.filter((v) => !filteredSet.has(v)));
    } else {
      const merged = new Set(control.values);
      for (const o of filteredOptions) merged.add(o.value);
      control.onChange(Array.from(merged));
    }
  };

  const sameSelection = (a: string[], b: string[]) =>
    a.length === b.length && a.every((v) => b.includes(v));

  return (
    <div className="space-y-2">
      {control.presets && control.presets.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {control.presets.map((preset) => {
            const active = sameSelection(control.values, preset.values);
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => control.onChange(preset.values)}
                className={cn(
                  'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer',
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-muted/40 text-foreground border-border/70 hover:bg-muted',
                )}
              >
                <Sparkles className="h-2.5 w-2.5" />
                {preset.label}
              </button>
            );
          })}
        </div>
      )}

      {control.options.length > 5 && (
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={control.searchPlaceholder || 'Qidirish...'}
            className="h-8 pl-8 pr-7 text-xs bg-background"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] px-0.5">
        <button
          type="button"
          onClick={handleToggleAllFiltered}
          className="font-medium text-primary hover:underline cursor-pointer"
        >
          {allFilteredSelected ? 'Belgilarni olish' : 'Barchasini belgilash'}
        </button>
        <span className="text-muted-foreground">
          {control.values.length > 0 ? `${control.values.length} ta tanlandi` : 'Barchasi'}
        </span>
      </div>

      <div className="max-h-48 overflow-y-auto space-y-0.5 pr-0.5">
        {filteredOptions.length === 0 ? (
          <div className="py-4 text-center text-xs text-muted-foreground">Topilmadi</div>
        ) : (
          filteredOptions.map((opt) => {
            const checked = selectedSet.has(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleValue(opt.value)}
                className={cn(
                  'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-left transition-colors cursor-pointer',
                  checked ? 'bg-primary/10 text-foreground font-medium' : 'hover:bg-muted/70',
                )}
              >
                <span
                  className={cn(
                    'h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                    checked
                      ? 'bg-primary border-primary text-primary-foreground'
                      : 'border-border bg-background',
                  )}
                >
                  {checked && <Check className="h-3 w-3" />}
                </span>
                {opt.dotColor && (
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/15"
                    style={{ backgroundColor: opt.dotColor }}
                  />
                )}
                <span className="truncate flex-1">{opt.label}</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

const SelectControlView: React.FC<{
  control: Extract<ColumnFilterControl, { kind: 'select' }>;
  onClose: () => void;
}> = ({ control, onClose }) => {
  const [search, setSearch] = useState('');
  const showSearch = control.searchable ?? control.options.length > 7;

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return control.options;
    return control.options.filter(
      (o) => o.label.toLowerCase().includes(q) || (o.hint && o.hint.toLowerCase().includes(q)),
    );
  }, [control.options, search]);

  return (
    <div className="space-y-2">
      {showSearch && (
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Qidirish..."
            className="h-8 pl-8 pr-7 text-xs bg-background"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      <div className="max-h-52 overflow-y-auto space-y-0.5 pr-0.5">
        {!search.trim() && (
          <button
            type="button"
            onClick={() => {
              control.onChange('');
              onClose();
            }}
            className={cn(
              'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs text-left transition-colors cursor-pointer',
              !control.value
                ? 'bg-primary/10 text-primary font-semibold'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
          >
            <span>{control.allLabel || 'Barchasi'}</span>
            {!control.value && <Check className="h-3.5 w-3.5 shrink-0" />}
          </button>
        )}

        {filteredOptions.length === 0 ? (
          <div className="py-4 text-center text-xs text-muted-foreground">Topilmadi</div>
        ) : (
          filteredOptions.map((opt) => {
            const active = control.value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  control.onChange(active ? '' : opt.value);
                  onClose();
                }}
                className={cn(
                  'w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-left transition-colors cursor-pointer',
                  active ? 'bg-primary/10 text-primary font-semibold' : 'hover:bg-muted/70',
                )}
              >
                {opt.dotColor && (
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-black/15"
                    style={{ backgroundColor: opt.dotColor }}
                  />
                )}
                <span className="truncate flex-1">{opt.label}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

const DateRangeControlView: React.FC<{
  control: Extract<ColumnFilterControl, { kind: 'date-range' }>;
}> = ({ control }) => {
  const presets = useMemo(() => getDatePresets(), []);

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-1">
        {presets.map((p) => {
          const active = control.from === p.from && control.to === p.to;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                control.onFromChange(p.from);
                control.onToChange(p.to);
              }}
              className={cn(
                'inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer',
                active
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-muted/35 text-foreground border-border/70 hover:bg-muted',
              )}
            >
              <Calendar className="h-2.5 w-2.5 shrink-0 opacity-75" />
              <span>{p.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-border/60">
        <div className="space-y-1">
          <label className="text-[10px] font-medium text-muted-foreground block">Sanadan</label>
          <Input
            type="date"
            value={control.from}
            onChange={(e) => control.onFromChange(e.target.value)}
            className="h-8 px-2 text-xs bg-background"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-medium text-muted-foreground block">Sanagacha</label>
          <Input
            type="date"
            value={control.to}
            onChange={(e) => control.onToChange(e.target.value)}
            className="h-8 px-2 text-xs bg-background"
          />
        </div>
      </div>
    </div>
  );
};

const NumberRangeControlView: React.FC<{
  control: Extract<ColumnFilterControl, { kind: 'number-range' }>;
}> = ({ control }) => {
  return (
    <div className="space-y-2.5">
      {control.presets && control.presets.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {control.presets.map((p) => {
            const pMin = p.min ?? '';
            const pMax = p.max ?? '';
            const active = control.min === pMin && control.max === pMax;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  control.onMinChange(pMin);
                  control.onMaxChange(pMax);
                }}
                className={cn(
                  'px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer',
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-muted/40 text-foreground border-border/70 hover:bg-muted',
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-[10px] font-medium text-muted-foreground block">
            Dan {control.unit ? `(${control.unit})` : ''}
          </label>
          <Input
            type="number"
            min={0}
            value={control.min}
            onChange={(e) => control.onMinChange(e.target.value)}
            placeholder="Min..."
            className="h-8 px-2 text-xs font-mono bg-background"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[10px] font-medium text-muted-foreground block">
            Gacha {control.unit ? `(${control.unit})` : ''}
          </label>
          <Input
            type="number"
            min={0}
            value={control.max}
            onChange={(e) => control.onMaxChange(e.target.value)}
            placeholder="Max..."
            className="h-8 px-2 text-xs font-mono bg-background"
          />
        </div>
      </div>
    </div>
  );
};

const ColumnFilterPopoverBody: React.FC<{
  label: string;
  controls: ColumnFilterControl[];
  sort?: TableColumnFilterProps['sort'];
  onClose: () => void;
}> = ({ label, controls, sort, onClose }) => {
  const [activeTabId, setActiveTabId] = useState<string>(() => {
    const firstActive = controls.find(isControlActive);
    return firstActive?.id ?? controls[0]?.id ?? '';
  });

  const activeControl = controls.find((c) => c.id === activeTabId) ?? controls[0];
  const activeFilterCount = controls.filter(isControlActive).length;
  const activeSortOption = sort?.current
    ? sort.options.find((opt) => opt.field === sort.current?.by)
    : undefined;

  const hasAnyActive = activeFilterCount > 0 || Boolean(activeSortOption);

  const handleClearColumn = () => {
    for (const c of controls) clearControl(c);
    if (activeSortOption && sort) {
      sort.onChange(null);
    }
  };

  return (
    <div className="flex flex-col text-foreground normal-case tracking-normal font-normal">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border/70 bg-muted/35">
        <span className="text-xs font-semibold truncate">{label}</span>
        {hasAnyActive && (
          <button
            type="button"
            onClick={handleClearColumn}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-destructive hover:underline cursor-pointer shrink-0"
          >
            <RotateCcw className="h-3 w-3" />
            Tozalash
          </button>
        )}
      </div>

      {/* Sort Section */}
      {sort && sort.options.length > 0 && (
        <div className="p-2 border-b border-border/70 space-y-1 bg-muted/15">
          {sort.options.map((opt) => {
            const labels = getSortLabels(opt.kind);
            const isAsc = sort.current?.by === opt.field && sort.current?.order === 'asc';
            const isDesc = sort.current?.by === opt.field && sort.current?.order === 'desc';
            const prefix = opt.label ? `${opt.label}: ` : '';
            const AscIcon = opt.kind === 'text' ? ArrowUpAZ : ArrowUpNarrowWide;
            const DescIcon = opt.kind === 'text' ? ArrowDownAZ : ArrowDownNarrowWide;

            return (
              <div key={opt.field} className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    sort.onChange(isAsc ? null : { by: opt.field, order: 'asc' });
                    onClose();
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs transition-colors cursor-pointer',
                    isAsc
                      ? 'bg-primary/12 text-primary font-semibold'
                      : 'text-foreground/90 hover:bg-muted/70',
                  )}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <AscIcon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    <span className="truncate">
                      {prefix}
                      {labels.asc}
                    </span>
                  </span>
                  {isAsc && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sort.onChange(isDesc ? null : { by: opt.field, order: 'desc' });
                    onClose();
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs transition-colors cursor-pointer',
                    isDesc
                      ? 'bg-primary/12 text-primary font-semibold'
                      : 'text-foreground/90 hover:bg-muted/70',
                  )}
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <DescIcon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    <span className="truncate">
                      {prefix}
                      {labels.desc}
                    </span>
                  </span>
                  {isDesc && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Filter Controls Section */}
      {controls.length > 0 && activeControl && (
        <div className="p-2.5 space-y-2.5">
          {controls.length > 1 && (
            <div className="flex flex-wrap gap-1 pb-1.5 border-b border-border/60">
              {controls.map((c) => {
                const isSelected = c.id === activeControl.id;
                const active = isControlActive(c);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveTabId(c.id)}
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-primary text-primary-foreground shadow-2xs'
                        : active
                          ? 'bg-primary/10 text-primary border border-primary/30'
                          : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <span>{c.label}</span>
                    {active && !isSelected && (
                      <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {activeControl.kind === 'text' && (
            <div className="space-y-1.5">
              {controls.length === 1 && (
                <label className="text-[11px] font-medium text-muted-foreground block">
                  {activeControl.label}
                </label>
              )}
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  autoFocus
                  value={activeControl.value}
                  onChange={(e) => activeControl.onChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onClose();
                  }}
                  placeholder={activeControl.placeholder || 'Qidirish...'}
                  className={cn(
                    'h-8 pl-8 pr-7 text-xs bg-background',
                    activeControl.mono && 'font-mono',
                  )}
                />
                {activeControl.value && (
                  <button
                    type="button"
                    onClick={() => activeControl.onChange('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {activeControl.kind === 'multi-select' && (
            <MultiSelectControlView control={activeControl} />
          )}

          {activeControl.kind === 'select' && (
            <SelectControlView control={activeControl} onClose={onClose} />
          )}

          {activeControl.kind === 'number-range' && (
            <NumberRangeControlView control={activeControl} />
          )}

          {activeControl.kind === 'date-range' && <DateRangeControlView control={activeControl} />}
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-end gap-1.5 px-2.5 py-2 border-t border-border/70 bg-muted/20">
        <Button
          type="button"
          size="sm"
          variant="default"
          onClick={onClose}
          className="h-7 px-3 text-[11px] font-medium cursor-pointer"
        >
          Tayyor
        </Button>
      </div>
    </div>
  );
};

export const TableColumnFilter = memo<TableColumnFilterProps>(
  ({ label, controls = [], sort, align = 'start', className }) => {
    const [open, setOpen] = useState(false);

    const activeFilterCount = controls.reduce((acc, c) => acc + (isControlActive(c) ? 1 : 0), 0);
    const activeSort =
      sort?.current && sort.options.some((o) => o.field === sort.current?.by) ? sort.current : null;
    const isInteractive = controls.length > 0 || Boolean(sort && sort.options.length > 0);

    if (!isInteractive) {
      return <span className={className}>{label}</span>;
    }

    const singleSortOption = sort && sort.options.length === 1 ? sort.options[0] : null;

    const handleQuickSortClick = () => {
      if (!singleSortOption || !sort) {
        setOpen((prev) => !prev);
        return;
      }
      if (!activeSort) {
        sort.onChange({ by: singleSortOption.field, order: 'desc' });
      } else if (activeSort.order === 'desc') {
        sort.onChange({ by: singleSortOption.field, order: 'asc' });
      } else {
        sort.onChange(null);
      }
    };

    return (
      <div className={cn('inline-flex items-center gap-1 max-w-full', className)}>
        <button
          type="button"
          onClick={handleQuickSortClick}
          className={cn(
            'inline-flex items-center gap-1 text-left uppercase tracking-wider font-semibold transition-colors cursor-pointer truncate',
            activeFilterCount > 0 || activeSort
              ? 'text-primary'
              : 'text-muted-foreground hover:text-foreground',
          )}
          title={
            singleSortOption
              ? 'Saralash uchun bosing (↓ / ↑ / bekor qilish)'
              : 'Filtr menyusini ochish'
          }
        >
          <span className="truncate">{label}</span>
          {activeSort &&
            (activeSort.order === 'asc' ? (
              <ArrowUp className="h-3 w-3 text-primary shrink-0" />
            ) : (
              <ArrowDown className="h-3 w-3 text-primary shrink-0" />
            ))}
        </button>

        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`${label} ustuni filtri`}
              title={`${label} — filtr va saralash`}
              className={cn(
                'inline-flex items-center justify-center h-5 min-w-5 px-1 rounded border transition-colors cursor-pointer shrink-0',
                activeFilterCount > 0
                  ? 'bg-primary text-primary-foreground border-primary shadow-2xs'
                  : open
                    ? 'bg-muted text-foreground border-border'
                    : 'border-border/60 bg-background/70 text-muted-foreground hover:text-foreground hover:border-border hover:bg-background',
              )}
            >
              {activeFilterCount > 0 ? (
                <>
                  <Filter className="h-2.5 w-2.5" />
                  {activeFilterCount > 1 && (
                    <span className="ml-0.5 text-[9px] font-mono leading-none">
                      {activeFilterCount}
                    </span>
                  )}
                </>
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          </PopoverTrigger>
          {open && (
            <PopoverContent
              align={align}
              sideOffset={6}
              className="w-[280px] p-0 overflow-hidden shadow-lg border-border/90"
            >
              <ColumnFilterPopoverBody
                label={label}
                controls={controls}
                sort={sort}
                onClose={() => setOpen(false)}
              />
            </PopoverContent>
          )}
        </Popover>
      </div>
    );
  },
);

TableColumnFilter.displayName = 'TableColumnFilter';
