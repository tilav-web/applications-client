import { describe, expect, it } from 'vitest';

import {
  DAMAGE_AMOUNT_PRESETS,
  formatAmountChipLabel,
  matchDamageAmountPreset,
  parseFilterAmountInput,
} from './district-report-filters.util';

describe('district-report-filters.util', () => {
  it('parses formatted UZS amount inputs cleanly', () => {
    expect(parseFilterAmountInput('1 000 000')).toBe(1_000_000);
    expect(parseFilterAmountInput('12000000')).toBe(12_000_000);
    expect(parseFilterAmountInput('0')).toBe(0);
    expect(parseFilterAmountInput('')).toBeUndefined();
    expect(parseFilterAmountInput('   ')).toBeUndefined();
  });

  it('matches 1M-12M preset and formats range chip labels accurately', () => {
    const preset1to12 = DAMAGE_AMOUNT_PRESETS.find((p) => p.id === '1m_12m');
    expect(preset1to12).toEqual({
      id: '1m_12m',
      label: '1 – 12 mln',
      minAmount: '1000000',
      maxAmount: '12000000',
    });

    expect(matchDamageAmountPreset('1 000 000', '12 000 000')?.id).toBe('1m_12m');
    expect(matchDamageAmountPreset('2000000', '5000000')).toBeNull();
    expect(matchDamageAmountPreset('', '')).toBeNull();

    expect(formatAmountChipLabel('1000000', '12000000')).toBe('Zarar: 1 – 12 mln');
    expect(formatAmountChipLabel('50000000', '')).toBe('Zarar: 50 mln+');
    expect(formatAmountChipLabel('2000000', '5000000')).toContain('Zarar:');
    expect(formatAmountChipLabel('', '')).toBeNull();
  });
});
