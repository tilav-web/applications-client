export const queryKeys = {
  geo: {
    all: ['geo'] as const,
    districts: ['geo', 'qashqadaryo-real-districts'] as const,
    provinceBoundary: ['geo', 'qashqadaryo-province-boundary'] as const,
    neighborhoodsCoords: ['geo', 'qashqadaryo-neighborhoods-coords'] as const,
  },
  applications: {
    all: ['applications'] as const,
    detail: (id?: string) => ['application-detail', id] as const,
    draft: (id?: string) => ['application-draft', id] as const,
    documents: (id?: string) => ['application-documents', id] as const,
    dashboardStatistics: ['dashboard-statistics'] as const,
    // 'dashboard-statistics' prefiksi ostida: mavjud invalidatsiyalar xarita keshini ham yangilaydi
    mapStats: ['dashboard-statistics', 'map-stats'] as const,
    districtReport: (params: Record<string, string | number | undefined>) =>
      ['applications-district-report', params] as const,
    byNeighborhood: (neighborhoodId: string | null, params: Record<string, string | undefined>) =>
      ['applications-by-neighborhood', neighborhoodId, params] as const,
  },
  criminalCases: {
    all: ['criminal-cases'] as const,
    mapStats: ['criminal-cases-map-stats'] as const,
    districtReport: (params: Record<string, string | number | undefined>) =>
      ['criminal-cases-district-report', params] as const,
    byNeighborhood: (neighborhoodId: string | null, params: Record<string, string | undefined>) =>
      ['criminal-cases-by-neighborhood', neighborhoodId, params] as const,
  },
  detectedCrimes: {
    all: ['detected-crimes'] as const,
    stats: ['detected-crimes-stats'] as const,
    mapStats: ['detected-crimes-map-stats'] as const,
    detail: (id?: string) => ['detected-crime', id] as const,
    byNeighborhood: (neighborhoodId: string | null, params: Record<string, string | undefined>) =>
      ['detected-crimes-by-neighborhood', neighborhoodId, params] as const,
  },
  financialFlow: {
    graph: (params: { searchCard?: string; riskLevel?: string; minAmount?: number }) =>
      ['financial-flow-graph', params] as const,
  },
  references: {
    regions: ['regions'] as const,
    regionsSelect: ['regions-autocomplete'] as const,
    districts: ['districts'] as const,
    districtsSelect: ['districts-autocomplete'] as const,
    neighborhoods: ['neighborhoods'] as const,
    neighborhoodBoundaries: (districtId?: string | null) =>
      ['neighborhood-boundaries', districtId || 'all'] as const,
    crimes: ['crimes'] as const,
    crimesSelect: ['crimes-autocomplete'] as const,
    crimesCriminalCodeSelect: ['crimes-autocomplete', 'CRIMINAL_CODE'] as const,
    crimeMethods: ['crime-methods'] as const,
    crimeMethodsActive: ['crime-methods-active'] as const,
    banks: ['banks'] as const,
    banksSelect: ['banks-autocomplete'] as const,
    providers: ['payment-providers'] as const,
    providersSelect: ['providers-autocomplete'] as const,
    transferChannels: ['transfer-channels'] as const,
    statuses: ['application-statuses'] as const,
    statusesAll: ['application-statuses-all'] as const,
    statusesSelect: ['application-statuses-autocomplete'] as const,
    detectedCrimeStatusesActive: ['detected-crime-statuses-active'] as const,
    suspectFields: ['suspect-field-configs'] as const,
    suspectFieldsActive: ['suspect-field-configs-active'] as const,
    occupationCategories: ['occupation-categories-all'] as const,
    occupationCategoriesSelect: ['occupation-categories-select'] as const,
    customIcons: ['custom-icons'] as const,
    occupations: ['occupations-all'] as const,
    occupationsSelect: ['occupations-select'] as const,
    sources: ['application-sources-all'] as const,
    sourcesSelect: ['application-sources-select'] as const,
    rejectionReasons: ['rejection-reasons-all'] as const,
    rejectionReasonsSelect: ['rejection-reasons-select'] as const,
    rowColorsAll: ['row-colors-all'] as const,
    rowColorsActive: ['row-colors-active'] as const,
  },
  staffActivity: {
    all: ['staff-activity'] as const,
    overview: (params: object) => ['staff-activity', 'overview', params] as const,
    user: (id: string, params: object) => ['staff-activity', 'user', id, params] as const,
    responsibility: (id: string, params: object) =>
      ['staff-activity', 'responsibility', id, params] as const,
    timeline: (id: string, params: object) => ['staff-activity', 'timeline', id, params] as const,
  },
  watchNotes: {
    all: ['watch-notes'] as const,
    list: (params: object) => ['watch-notes', 'list', params] as const,
    detail: (id: string) => ['watch-notes', 'detail', id] as const,
    check: (type: string, value: string) => ['watch-notes', 'check', type, value] as const,
    record: (kind: string, id: string) => ['watch-notes', 'record', kind, id] as const,
  },
  recordHistory: {
    all: ['record-history'] as const,
    changes: (type: string, id: string) => ['record-history', 'changes', type, id] as const,
    viewers: (type: string, id: string) => ['record-history', 'viewers', type, id] as const,
  },
  responsibilities: {
    all: ['responsibilities'] as const,
    mine: ['responsibilities', 'me'] as const,
    user: (id: string) => ['responsibilities', 'user', id] as const,
    overview: ['responsibilities', 'overview'] as const,
  },
  regionalSummaries: {
    all: ['regional-summaries'] as const,
    list: (params: object) => ['regional-summaries', 'list', params] as const,
    uploaders: ['regional-summaries', 'uploaders'] as const,
    versions: (id: string | null) => ['regional-summaries', 'versions', id] as const,
  },
  extensions: {
    mine: ['extensions', 'my'] as const,
    admin: ['extensions', 'admin'] as const,
    release: (code: string) => ['extensions', 'release', code] as const,
  },
} as const;
