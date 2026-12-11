export type MapColorMode = 'per_capita' | 'absolute';

/**
 * LOW  — 0 ta murojaat (yashil, "Tinch")
 * MILD — murojaat bor, lekin o'rtachadan past (och sariq, "Kam")
 * MEDIUM — o'rtacha (sariq), HIGH — ko'p (qizil)
 */
export type RiskLevel = 'HIGH' | 'MEDIUM' | 'MILD' | 'LOW' | 'NEUTRAL' | 'NO_POPULATION';

export interface MapRiskInputStat {
  id?: string;
  name: string;
  count: number;
  population?: number | null;
}

export interface MapRiskSummary {
  maxCount: number;
  populatedDistrictCount: number;
  canUsePerCapita: boolean;
  canAutoDefaultPerCapita: boolean;
  provinceTotalCount: number;
  provinceTotalPopulation: number;
  provincePer10k: number;
}

export interface DistrictRiskColors {
  badgeBg: string;
  badgeText: string;
  fillColor: string;
  strokeLight: string;
  strokeDark: string;
  isNeutral: boolean;
  label: string;
}

export interface DistrictRiskAssessment {
  level: RiskLevel;
  count: number;
  population: number | null;
  per10k: number | null;
  relativeToAverage: number | null;
  colors: DistrictRiskColors;
}

const RISK_PALETTES: Record<Exclude<RiskLevel, 'NO_POPULATION'>, DistrictRiskColors> = {
  HIGH: {
    badgeBg: '#dc2626',
    badgeText: '#ffffff',
    fillColor: '#dc2626',
    strokeLight: '#991b1b',
    strokeDark: '#f87171',
    isNeutral: false,
    label: 'Ko‘p',
  },
  MEDIUM: {
    badgeBg: '#eab308',
    badgeText: '#1e293b',
    fillColor: '#eab308',
    strokeLight: '#a16207',
    strokeDark: '#facc15',
    isNeutral: false,
    label: 'O‘rtacha',
  },
  MILD: {
    badgeBg: '#fde047',
    badgeText: '#1e293b',
    fillColor: '#fde047',
    strokeLight: '#ca8a04',
    strokeDark: '#fef08a',
    isNeutral: false,
    label: 'Kam',
  },
  LOW: {
    badgeBg: '#059669',
    badgeText: '#ffffff',
    fillColor: '#10b981',
    strokeLight: '#047857',
    strokeDark: '#34d399',
    isNeutral: false,
    label: 'Tinch',
  },
  NEUTRAL: {
    badgeBg: '#64748b',
    badgeText: '#ffffff',
    fillColor: '#64748b',
    strokeLight: '#475569',
    strokeDark: '#94a3b8',
    isNeutral: true,
    label: 'Tinch',
  },
};

const NO_POPULATION_COLORS: DistrictRiskColors = {
  ...RISK_PALETTES.NEUTRAL,
  label: 'Aholi kiritilmagan',
};

export const PER_CAPITA_HIGH_MULTIPLIER = 1.25;
export const PER_CAPITA_LOW_MULTIPLIER = 0.75;
export const PER_CAPITA_MIN_HIGH_COUNT = 2;
export const ABSOLUTE_HIGH_RATIO = 0.6;
export const ABSOLUTE_MEDIUM_RATIO = 0.25;

export function computeMapRiskSummary(districtsData: readonly MapRiskInputStat[]): MapRiskSummary {
  let maxCount = 1;
  let populatedDistrictCount = 0;
  let provinceTotalCount = 0;
  let provinceTotalPopulation = 0;

  for (const item of districtsData) {
    const count = Math.max(0, Number(item.count) || 0);
    if (count > maxCount) {
      maxCount = count;
    }
    const pop = item.population != null ? Number(item.population) : 0;
    if (Number.isFinite(pop) && pop > 0) {
      populatedDistrictCount += 1;
      provinceTotalCount += count;
      provinceTotalPopulation += pop;
    }
  }

  const provincePer10k =
    provinceTotalPopulation > 0 ? (provinceTotalCount / provinceTotalPopulation) * 10_000 : 0;

  return {
    maxCount,
    populatedDistrictCount,
    canUsePerCapita: populatedDistrictCount >= 1,
    canAutoDefaultPerCapita: populatedDistrictCount >= 2,
    provinceTotalCount,
    provinceTotalPopulation,
    provincePer10k,
  };
}

export function getDistrictRiskAssessment(
  stat: MapRiskInputStat,
  summary: MapRiskSummary,
  mode: MapColorMode,
): DistrictRiskAssessment {
  const count = Math.max(0, Number(stat.count) || 0);
  const rawPop = stat.population != null ? Number(stat.population) : 0;
  const population = Number.isFinite(rawPop) && rawPop > 0 ? rawPop : null;
  const per10k = population !== null ? (count / population) * 10_000 : null;
  const relativeToAverage =
    per10k !== null && summary.provincePer10k > 0 ? per10k / summary.provincePer10k : null;

  // Ariza tushmagan (0 ta) hudud har doim yashil bo'ladi
  if (count === 0) {
    return {
      level: 'LOW',
      count,
      population,
      per10k,
      relativeToAverage: 0,
      colors: RISK_PALETTES.LOW,
    };
  }

  if (mode === 'per_capita') {
    if (population === null) {
      return {
        level: 'NO_POPULATION',
        count,
        population: null,
        per10k: null,
        relativeToAverage: null,
        colors: NO_POPULATION_COLORS,
      };
    }

    if (summary.provincePer10k <= 0) {
      return {
        level: 'MILD',
        count,
        population,
        per10k,
        relativeToAverage: 0,
        colors: RISK_PALETTES.MILD,
      };
    }

    const ratio = relativeToAverage ?? 0;
    let level: Exclude<RiskLevel, 'NO_POPULATION'>;
    if (ratio >= PER_CAPITA_HIGH_MULTIPLIER) {
      // 1 ta ariza bilan "qizil" bo'lib qolmaslik uchun minimal son talab qilinadi
      level = count >= PER_CAPITA_MIN_HIGH_COUNT ? 'HIGH' : 'MEDIUM';
    } else if (ratio >= PER_CAPITA_LOW_MULTIPLIER) {
      level = 'MEDIUM';
    } else {
      level = 'MILD';
    }

    return {
      level,
      count,
      population,
      per10k,
      relativeToAverage: ratio,
      colors: RISK_PALETTES[level],
    };
  }

  // Absolute count mode (count > 0 har doim sariq oilasida yoki qizil bo'ladi, hech qachon yashil emas)
  const ratio = summary.maxCount > 0 ? count / summary.maxCount : 0;
  const level: Exclude<RiskLevel, 'NO_POPULATION'> =
    ratio >= ABSOLUTE_HIGH_RATIO ? 'HIGH' : ratio >= ABSOLUTE_MEDIUM_RATIO ? 'MEDIUM' : 'MILD';

  return {
    level,
    count,
    population,
    per10k,
    relativeToAverage,
    colors: RISK_PALETTES[level],
  };
}
