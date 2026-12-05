export interface DamageAmountPreset {
  id: string;
  label: string;
  minAmount: string;
  maxAmount: string;
}

export const DAMAGE_AMOUNT_PRESETS: readonly DamageAmountPreset[] = [
  { id: 'zero', label: '0 so‘m', minAmount: '0', maxAmount: '0' },
  { id: 'up_to_1m', label: '1 mln gacha', minAmount: '', maxAmount: '1000000' },
  { id: '1m_12m', label: '1 – 12 mln', minAmount: '1000000', maxAmount: '12000000' },
  { id: '12m_50m', label: '12 – 50 mln', minAmount: '12000000', maxAmount: '50000000' },
  { id: '50m_plus', label: '50 mln+', minAmount: '50000000', maxAmount: '' },
];

export const EMPTY_CRIMES_LIST: never[] = [];
export const EMPTY_METHODS_LIST: never[] = [];

export function parseFilterAmountInput(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw
    .replace(/\s+/g, '')
    .replace(/[^\d.]/g, '')
    .trim();
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.round(num);
}

export function matchDamageAmountPreset(
  minAmount?: string,
  maxAmount?: string,
): DamageAmountPreset | null {
  const minVal = (minAmount || '').replace(/\s+/g, '');
  const maxVal = (maxAmount || '').replace(/\s+/g, '');
  if (!minVal && !maxVal) return null;
  return (
    DAMAGE_AMOUNT_PRESETS.find((p) => p.minAmount === minVal && p.maxAmount === maxVal) || null
  );
}

export function formatAmountChipLabel(minAmount?: string, maxAmount?: string): string | null {
  const preset = matchDamageAmountPreset(minAmount, maxAmount);
  if (preset) return `Zarar: ${preset.label}`;
  const minNum = parseFilterAmountInput(minAmount);
  const maxNum = parseFilterAmountInput(maxAmount);
  if (minNum === undefined && maxNum === undefined) return null;
  const fmt = (n: number) => `${n.toLocaleString('uz-UZ')} so‘m`;
  if (minNum !== undefined && maxNum !== undefined) return `Zarar: ${fmt(minNum)} – ${fmt(maxNum)}`;
  if (minNum !== undefined) return `Zarar: ${fmt(minNum)} dan`;
  return `Zarar: ${fmt(maxNum!)} gacha`;
}

export interface ActiveFilterChipItem {
  key: string;
  label: string;
  onClear: () => void;
}
