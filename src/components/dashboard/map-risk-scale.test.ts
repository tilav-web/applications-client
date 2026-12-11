import { describe, expect, it } from 'vitest';

import {
  computeMapRiskSummary,
  getDistrictRiskAssessment,
  type MapRiskInputStat,
} from './map-risk-scale';

const SAMPLE_DISTRICTS: MapRiskInputStat[] = [
  { id: '1', name: 'Qarshi sh.', count: 35, population: 300_000 }, // 1.167 / 10k
  { id: '2', name: "Ko'kdala t.", count: 9, population: 180_000 }, // 0.500 / 10k
  { id: '3', name: 'Koson t.', count: 9, population: 320_000 }, // 0.281 / 10k
  { id: '4', name: 'Tinch t.', count: 0, population: 120_000 }, // 0 / 10k
  { id: '5', name: 'Yangi t.', count: 5, population: null }, // population missing
];

describe('map-risk-scale', () => {
  it('computes province benchmark excluding districts without population', () => {
    const summary = computeMapRiskSummary(SAMPLE_DISTRICTS);

    expect(summary.maxCount).toBe(35);
    expect(summary.populatedDistrictCount).toBe(4);
    expect(summary.canUsePerCapita).toBe(true);
    expect(summary.canAutoDefaultPerCapita).toBe(true);
    expect(summary.provinceTotalCount).toBe(53); // 35 + 9 + 9 + 0 (excludes count=5 with null population)
    expect(summary.provinceTotalPopulation).toBe(920_000);
    expect(summary.provincePer10k).toBeCloseTo((53 / 920_000) * 10_000, 4);
  });

  it('distinguishes equal counts with different populations in per_capita mode', () => {
    const summary = computeMapRiskSummary(SAMPLE_DISTRICTS);
    // provincePer10k = 53 / 92 = 0.5761 per 10k
    const qarshi = getDistrictRiskAssessment(SAMPLE_DISTRICTS[0], summary, 'per_capita');
    const kokdala = getDistrictRiskAssessment(SAMPLE_DISTRICTS[1], summary, 'per_capita');
    const koson = getDistrictRiskAssessment(SAMPLE_DISTRICTS[2], summary, 'per_capita');
    const tinch = getDistrictRiskAssessment(SAMPLE_DISTRICTS[3], summary, 'per_capita');
    const missingPop = getDistrictRiskAssessment(SAMPLE_DISTRICTS[4], summary, 'per_capita');

    // Qarshi sh.: 1.167 / 0.5761 = 2.025x (>= 1.25x) -> HIGH (Red)
    expect(qarshi.level).toBe('HIGH');
    expect(qarshi.colors.badgeBg).toBe('#dc2626');

    // Ko'kdala t.: 0.500 / 0.5761 = 0.868x (0.75x - 1.25x) -> MEDIUM (Yellow)
    expect(kokdala.level).toBe('MEDIUM');
    expect(kokdala.colors.badgeBg).toBe('#eab308');
    expect(kokdala.colors.badgeText).toBe('#1e293b');

    // Koson t.: 0.281 / 0.5761 = 0.488x (< 0.75x, count > 0) -> MILD (light yellow, never green)
    expect(koson.level).toBe('MILD');
    expect(koson.colors.badgeBg).toBe('#fde047');
    expect(koson.colors.label).toBe('Kam');

    // Tinch t.: count === 0 -> LOW (Green)
    expect(tinch.level).toBe('LOW');
    expect(tinch.colors.badgeBg).toBe('#059669');
    expect(tinch.colors.fillColor).toBe('#10b981');
    expect(tinch.colors.isNeutral).toBe(false);

    // Missing population -> NO_POPULATION (Gray, not misclassified as Red/Green)
    expect(missingPop.level).toBe('NO_POPULATION');
    expect(missingPop.per10k).toBeNull();
    expect(missingPop.colors.label).toBe('Aholi kiritilmagan');
  });

  it('caps single-application districts at MEDIUM in per_capita mode to avoid 1-day noise', () => {
    const districts: MapRiskInputStat[] = [
      { id: '1', name: 'Kichik t.', count: 1, population: 50_000 }, // 0.20 / 10k
      { id: '2', name: 'Katta t.', count: 1, population: 300_000 }, // 0.033 / 10k
    ];
    const summary = computeMapRiskSummary(districts);
    const small = getDistrictRiskAssessment(districts[0], summary, 'per_capita');

    // Ratio is 0.20 / 0.057 = 3.5x >= 1.25x, but count is 1 (< 2), so capped at MEDIUM
    expect(small.level).toBe('MEDIUM');
  });

  it('preserves absolute mode ratio thresholds and exposes per10k when population exists', () => {
    const summary = computeMapRiskSummary(SAMPLE_DISTRICTS);
    const qarshi = getDistrictRiskAssessment(SAMPLE_DISTRICTS[0], summary, 'absolute');
    const kokdala = getDistrictRiskAssessment(SAMPLE_DISTRICTS[1], summary, 'absolute');
    const tinch = getDistrictRiskAssessment(SAMPLE_DISTRICTS[3], summary, 'absolute');
    const missingPop = getDistrictRiskAssessment(SAMPLE_DISTRICTS[4], summary, 'absolute');

    expect(qarshi.level).toBe('HIGH');
    expect(qarshi.per10k).toBeCloseTo(1.1667, 3);
    expect(kokdala.level).toBe('MEDIUM'); // 9 / 35 = 25.7% (25%..60%) -> Yellow
    expect(missingPop.level).toBe('MILD'); // 5 / 35 = 14.3% < 25%, count > 0 -> light yellow
    expect(tinch.level).toBe('LOW'); // count === 0 -> Green
    expect(missingPop.per10k).toBeNull();
  });

  it('disables auto-default per_capita when fewer than 2 districts have population', () => {
    const onePopSummary = computeMapRiskSummary([
      { id: '1', name: 'Qarshi sh.', count: 10, population: 300_000 },
      { id: '2', name: 'Koson t.', count: 5, population: null },
    ]);
    expect(onePopSummary.canUsePerCapita).toBe(true);
    expect(onePopSummary.canAutoDefaultPerCapita).toBe(false);

    const zeroPopSummary = computeMapRiskSummary([
      { id: '1', name: 'Qarshi sh.', count: 10, population: null },
    ]);
    expect(zeroPopSummary.canUsePerCapita).toBe(false);
    expect(zeroPopSummary.provincePer10k).toBe(0);
  });

  it('never colors a district with at least one application green', () => {
    const districts: MapRiskInputStat[] = [
      { id: '1', name: 'Katta t.', count: 100, population: 100_000 },
      { id: '2', name: 'Bitta t.', count: 1, population: 900_000 },
    ];
    const summary = computeMapRiskSummary(districts);
    for (const mode of ['per_capita', 'absolute'] as const) {
      const one = getDistrictRiskAssessment(districts[1], summary, mode);
      expect(one.level).toBe('MILD');
      expect(one.colors.fillColor).not.toBe('#10b981');
    }
  });
});
