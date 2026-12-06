import { Filter, SlidersHorizontal, X } from 'lucide-react';
import { memo, type ReactNode, useEffect, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Crime, CrimeMethod } from '@/types/models';

import {
  type ActiveFilterChipItem,
  DAMAGE_AMOUNT_PRESETS,
  type DamageAmountPreset,
  EMPTY_CRIMES_LIST,
  EMPTY_METHODS_LIST,
  matchDamageAmountPreset,
} from './district-report-filters.util';

export interface ReportFilterSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}

export function ReportFilterSelect({
  id,
  label,
  value,
  onChange,
  children,
}: ReportFilterSelectProps) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-[11px] font-medium text-muted-foreground truncate">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
      >
        {children}
      </select>
    </div>
  );
}

interface DistrictReportFiltersBarProps {
  idPrefix: string;
  minAmount: string;
  maxAmount: string;
  onAmountRangeCommit: (minAmount: string, maxAmount: string) => void;
  crimeId: string;
  onCrimeIdChange: (crimeId: string) => void;
  crimeMethodId: string;
  onCrimeMethodIdChange: (crimeMethodId: string) => void;
  crimes?: Crime[];
  crimeMethods?: CrimeMethod[];
  crimeLabelMode?: 'title' | 'article';
  showCrimeFilters?: boolean;
  showMethodFilter?: boolean;
  initialExpanded?: boolean;
  activeChips: ActiveFilterChipItem[];
  onClearAll: () => void;
  children?: ReactNode;
}

export const DistrictReportFiltersBar = memo(function DistrictReportFiltersBar({
  idPrefix,
  minAmount,
  maxAmount,
  onAmountRangeCommit,
  crimeId,
  onCrimeIdChange,
  crimeMethodId,
  onCrimeMethodIdChange,
  crimes = EMPTY_CRIMES_LIST,
  crimeMethods = EMPTY_METHODS_LIST,
  crimeLabelMode = 'title',
  showCrimeFilters = true,
  showMethodFilter = true,
  initialExpanded = false,
  activeChips,
  onClearAll,
  children,
}: DistrictReportFiltersBarProps) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const [draftMin, setDraftMin] = useState(minAmount);
  const [draftMax, setDraftMax] = useState(maxAmount);
  const [prevPropAmounts, setPrevPropAmounts] = useState({ minAmount, maxAmount });

  if (prevPropAmounts.minAmount !== minAmount || prevPropAmounts.maxAmount !== maxAmount) {
    setPrevPropAmounts({ minAmount, maxAmount });
    setDraftMin(minAmount);
    setDraftMax(maxAmount);
  }

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }, [minAmount, maxAmount]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const scheduleCommit = (nextMin: string, nextMax: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onAmountRangeCommit(nextMin.trim(), nextMax.trim());
    }, 400);
  };

  const applyImmediateAmount = (nextMin: string, nextMax: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setDraftMin(nextMin);
    setDraftMax(nextMax);
    setPrevPropAmounts({ minAmount: nextMin, maxAmount: nextMax });
    onAmountRangeCommit(nextMin, nextMax);
  };

  const matchedPreset = matchDamageAmountPreset(draftMin, draftMax);
  const activeCount = activeChips.length;

  const handlePresetClick = (preset: DamageAmountPreset) => {
    if (matchedPreset?.id === preset.id) {
      applyImmediateAmount('', '');
    } else {
      applyImmediateAmount(preset.minAmount, preset.maxAmount);
    }
  };

  return (
    <div className="space-y-2 pt-2 border-t border-border/50">
      {/* Tezkor zarar oralig'i tugmalari va Filtrlar ochish tugmasi */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground mr-0.5">
            <Filter className="h-3 w-3 text-primary/70" />
            Zarar:
          </span>
          <div className="inline-flex flex-wrap items-center rounded-lg border border-border/60 bg-muted/50 p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => applyImmediateAmount('', '')}
              className={cn(
                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer',
                !draftMin && !draftMax
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-background/60',
              )}
            >
              Barchasi
            </button>
            {DAMAGE_AMOUNT_PRESETS.map((preset) => {
              const isActive = matchedPreset?.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground hover:bg-background/60',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {activeCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                if (debounceRef.current) clearTimeout(debounceRef.current);
                setDraftMin('');
                setDraftMax('');
                onClearAll();
              }}
              className="h-7 px-2 text-[11px] text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 gap-1 cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Tozalash</span>
            </Button>
          )}
          <Button
            type="button"
            variant={expanded || activeCount > 0 ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setExpanded((v) => !v)}
            className="h-7 px-2.5 gap-1.5 text-[11px] font-medium cursor-pointer"
          >
            <SlidersHorizontal className="h-3 w-3" />
            <span>Filtrlar</span>
            {activeCount > 0 && (
              <Badge className="h-4 min-w-[16px] px-1 text-[10px] font-mono bg-primary text-primary-foreground">
                {activeCount}
              </Badge>
            )}
          </Button>
        </div>
      </div>

      {/* Kengaytirilgan filtrlar paneli */}
      {expanded && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 pt-2 border-t border-border/50">
          <div className="space-y-1">
            <label
              htmlFor={`${idPrefix}-min-amount`}
              className="block text-[11px] font-medium text-muted-foreground"
            >
              Zarar (dan, so‘m)
            </label>
            <Input
              id={`${idPrefix}-min-amount`}
              type="number"
              min={0}
              step={100000}
              value={draftMin}
              onChange={(e) => {
                const next = e.target.value;
                setDraftMin(next);
                scheduleCommit(next, draftMax);
              }}
              placeholder="Masalan: 1000000"
              className="h-8 text-xs font-mono"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor={`${idPrefix}-max-amount`}
              className="block text-[11px] font-medium text-muted-foreground"
            >
              Zarar (gacha, so‘m)
            </label>
            <Input
              id={`${idPrefix}-max-amount`}
              type="number"
              min={0}
              step={100000}
              value={draftMax}
              onChange={(e) => {
                const next = e.target.value;
                setDraftMax(next);
                scheduleCommit(draftMin, next);
              }}
              placeholder="Masalan: 12000000"
              className="h-8 text-xs font-mono"
            />
          </div>

          {showCrimeFilters && (
            <>
              <ReportFilterSelect
                id={`${idPrefix}-crime-id`}
                label="Jinoyat turi / Modda"
                value={crimeId}
                onChange={(nextCrime) => {
                  onCrimeIdChange(nextCrime);
                  if (crimeMethodId) onCrimeMethodIdChange('');
                }}
              >
                <option value="">Barchasi</option>
                {crimes.map((c) => {
                  const label =
                    crimeLabelMode === 'article'
                      ? c.article || c.title || 'Noma‘lum'
                      : c.title || c.article || 'Noma‘lum';
                  return (
                    <option key={c.id} value={c.id}>
                      {label}
                    </option>
                  );
                })}
              </ReportFilterSelect>

              {showMethodFilter && (
                <ReportFilterSelect
                  id={`${idPrefix}-crime-method-id`}
                  label="Jinoyat usuli"
                  value={crimeMethodId}
                  onChange={onCrimeMethodIdChange}
                >
                  <option value="">Barchasi</option>
                  {crimeMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.group_name ? `${m.name} (${m.group_name})` : m.name}
                    </option>
                  ))}
                </ReportFilterSelect>
              )}
            </>
          )}

          {children}
        </div>
      )}

      {/* Faol filtrlar chiplari */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Faol:
          </span>
          {activeChips.map((chip) => (
            <Badge
              key={chip.key}
              variant="secondary"
              className="gap-1 pl-2 pr-1 py-0.5 text-[11px] font-medium bg-primary/10 text-primary border border-primary/20"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={() => {
                  if (debounceRef.current) {
                    clearTimeout(debounceRef.current);
                    debounceRef.current = null;
                  }
                  chip.onClear();
                }}
                aria-label={`${chip.label} filtrini olib tashlash`}
                className="rounded-full p-0.5 hover:bg-primary/20 cursor-pointer"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
});
