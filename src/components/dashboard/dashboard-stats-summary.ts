import type {
  CriminalCaseDistrictReportResponse,
  DashboardStatistics,
  DistrictReportResponse,
} from '@/lib/api';

export interface DashboardStatsPanelSummary {
  isDistrictScoped: boolean;
  districtId: string | null;
  districtName: string | null;
  totalApplications: number;
  appSharePercent: number | null;
  totalPercentChange: number;
  primaryCount: number;
  repeatCount: number;
  duplicateCount: number;
  supplementalCount: number;
  ccLinkedCount: number;
  ccLinkedPercent: number;
  appCriminalCaseCount: number;
  appCriminalCaseRate: number;
  ccUnlinkedCount: number;
  ccUnlinkedPercent: number;
  ccTotalCount: number;
  ccSolvedCount: number;
  ccSolvedRate: number;
  totalLoss: number;
  avgLoss: number;
  lossPercentChange: number;
  ccTotalLoss: number;
}

export function normalizeDistrictName(name?: string | null): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .replace(/['`‘’ʻʼ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildDashboardStatsPanelSummary({
  selectedDistrictName,
  statsData,
  appDistrictReport,
  ccDistrictReport,
}: {
  selectedDistrictName: string | null;
  statsData?: DashboardStatistics;
  appDistrictReport?: DistrictReportResponse;
  ccDistrictReport?: CriminalCaseDistrictReportResponse;
}): DashboardStatsPanelSummary {
  const normalizedTarget = normalizeDistrictName(selectedDistrictName);
  const isDistrictScoped = Boolean(normalizedTarget);

  if (isDistrictScoped) {
    const appRow =
      appDistrictReport?.rows.find(
        (r) => normalizeDistrictName(r.districtName) === normalizedTarget,
      ) || null;
    const ccRow =
      ccDistrictReport?.rows.find(
        (r) => normalizeDistrictName(r.districtName) === normalizedTarget,
      ) || null;
    const fallbackDistrict =
      statsData?.byDistrict.find((d) => normalizeDistrictName(d.name) === normalizedTarget) || null;

    const totalApplications = appRow?.totalCount ?? fallbackDistrict?.count ?? 0;
    const ccTotalCount = ccRow?.totalCount ?? 0;
    const ccLinkedCount = ccRow?.linkedCount ?? 0;
    const ccUnlinkedCount = ccRow?.unlinkedCount ?? Math.max(0, ccTotalCount - ccLinkedCount);
    const ccLinkedPercent =
      ccRow?.linkedPercent ??
      (ccTotalCount > 0 ? Math.round((ccLinkedCount / ccTotalCount) * 100) : 0);
    const ccUnlinkedPercent =
      ccTotalCount > 0 ? Math.round((ccUnlinkedCount / ccTotalCount) * 100) : 0;

    return {
      isDistrictScoped: true,
      districtId:
        (appRow?.districtId && appRow.districtId !== '__UNASSIGNED__' ? appRow.districtId : null) ||
        (ccRow?.districtId && ccRow.districtId !== '__UNASSIGNED__' ? ccRow.districtId : null) ||
        fallbackDistrict?.id ||
        null,
      districtName: selectedDistrictName,
      totalApplications,
      appSharePercent: appRow?.sharePercent ?? fallbackDistrict?.percent ?? 0,
      totalPercentChange: 0,
      primaryCount: appRow?.primaryCount ?? 0,
      repeatCount: appRow?.repeatCount ?? 0,
      duplicateCount: 0,
      supplementalCount: 0,
      ccLinkedCount,
      ccLinkedPercent,
      appCriminalCaseCount: appRow?.criminalCaseCount ?? 0,
      appCriminalCaseRate: appRow?.criminalCaseRate ?? 0,
      ccUnlinkedCount,
      ccUnlinkedPercent,
      ccTotalCount,
      ccSolvedCount: ccRow?.solvedCount ?? 0,
      ccSolvedRate: ccRow?.solvedRate ?? 0,
      totalLoss: appRow?.totalLoss ?? fallbackDistrict?.totalLoss ?? 0,
      avgLoss:
        appRow?.avgLoss ??
        (totalApplications > 0 && fallbackDistrict
          ? Math.round(fallbackDistrict.totalLoss / totalApplications)
          : 0),
      lossPercentChange: 0,
      ccTotalLoss: ccRow?.totalLoss ?? 0,
    };
  }

  const appSummary = appDistrictReport?.summary;
  const ccSummary = ccDistrictReport?.summary;
  const statsSummary = statsData?.summary;

  const totalApplications = appSummary?.totalCount ?? statsSummary?.totalApplications ?? 0;
  const ccTotalCount = ccSummary?.totalCount ?? 0;
  const ccLinkedCount = ccSummary?.linkedCount ?? 0;
  const ccUnlinkedCount = ccSummary?.unlinkedCount ?? Math.max(0, ccTotalCount - ccLinkedCount);
  const ccLinkedPercent =
    ccSummary?.linkedPercent ??
    (ccTotalCount > 0 ? Math.round((ccLinkedCount / ccTotalCount) * 100) : 0);
  const ccUnlinkedPercent =
    ccTotalCount > 0 ? Math.round((ccUnlinkedCount / ccTotalCount) * 100) : 0;

  return {
    isDistrictScoped: false,
    districtId: null,
    districtName: null,
    totalApplications,
    appSharePercent: null,
    totalPercentChange: statsSummary?.comparison.totalPercentChange ?? 0,
    primaryCount: statsData?.byRepeatType?.primary ?? appSummary?.primaryCount ?? 0,
    repeatCount: statsData?.byRepeatType?.repeat ?? appSummary?.repeatCount ?? 0,
    duplicateCount: statsData?.byRepeatType?.duplicate ?? 0,
    supplementalCount: statsData?.byRepeatType?.supplemental ?? 0,
    ccLinkedCount,
    ccLinkedPercent,
    appCriminalCaseCount: appSummary?.criminalCaseCount ?? 0,
    appCriminalCaseRate: appSummary?.criminalCaseRate ?? 0,
    ccUnlinkedCount,
    ccUnlinkedPercent,
    ccTotalCount,
    ccSolvedCount: ccSummary?.solvedCount ?? 0,
    ccSolvedRate: ccSummary?.solvedRate ?? 0,
    totalLoss: appSummary?.totalLoss ?? statsSummary?.totalLoss ?? 0,
    avgLoss: appSummary?.avgLoss ?? statsSummary?.avgLoss ?? 0,
    lossPercentChange: statsSummary?.comparison.lossPercentChange ?? 0,
    ccTotalLoss: ccSummary?.totalLoss ?? 0,
  };
}
