const routePreloaders: Array<{ test: (p: string) => boolean; load: () => Promise<unknown> }> = [
  { test: (p) => p === '/', load: () => import('@/pages/dashboard-page') },
  {
    test: (p) => p.startsWith('/applications/create') || p.startsWith('/applications/edit'),
    load: () => import('@/pages/application-create-page'),
  },
  {
    test: (p) => /^\/applications\/[^/]+\/relations/.test(p),
    load: () => import('@/pages/application-relations-page'),
  },
  {
    test: (p) => /^\/applications\/[^/]+$/.test(p),
    load: () => import('@/pages/application-detail-page'),
  },
  { test: (p) => p === '/applications', load: () => import('@/pages/applications-page') },
  {
    test: (p) => p.startsWith('/criminal-cases/create') || /\/criminal-cases\/[^/]+\/edit/.test(p),
    load: () => import('@/pages/criminal-case-form-page'),
  },
  {
    test: (p) => /^\/criminal-cases\/[^/]+$/.test(p),
    load: () => import('@/pages/criminal-case-detail-page'),
  },
  { test: (p) => p.startsWith('/watch-notes'), load: () => import('@/pages/watch-notes-page') },
  { test: (p) => p === '/criminal-cases', load: () => import('@/pages/criminal-cases-page') },
  {
    test: (p) =>
      p.startsWith('/detected-crimes/create') || /\/detected-crimes\/[^/]+\/edit/.test(p),
    load: () => import('@/pages/detected-crime-form-page'),
  },
  {
    test: (p) => /^\/detected-crimes\/[^/]+$/.test(p),
    load: () => import('@/pages/detected-crime-detail-page'),
  },
  { test: (p) => p === '/detected-crimes', load: () => import('@/pages/detected-crimes-page') },
  {
    test: (p) => /^\/citizens\/[^/]+$/.test(p),
    load: () => import('@/pages/citizen-dossier-page'),
  },
  { test: (p) => p === '/citizens', load: () => import('@/pages/citizens-page') },
  { test: (p) => /\/cards\/[^/]+\/edit/.test(p), load: () => import('@/pages/card-edit-page') },
  { test: (p) => /^\/cards\/[^/]+$/.test(p), load: () => import('@/pages/card-dossier-page') },
  { test: (p) => p === '/cards', load: () => import('@/pages/cards-page') },
  { test: (p) => p === '/transfers', load: () => import('@/pages/transfers-page') },
  {
    test: (p) => p.startsWith('/financial-flow'),
    load: () => import('@/pages/financial-flow-page'),
  },
  { test: (p) => p === '/reports', load: () => import('@/pages/reports-page') },
  { test: (p) => p === '/comparison', load: () => import('@/pages/comparison-page') },
  { test: (p) => p === '/presentation', load: () => import('@/pages/presentation-page') },
  { test: (p) => p === '/references', load: () => import('@/pages/references-page') },
  { test: (p) => p === '/templates', load: () => import('@/pages/templates-page') },
  {
    test: (p) => p === '/regional-summaries',
    load: () => import('@/pages/regional-summaries-page'),
  },
  { test: (p) => p === '/users', load: () => import('@/pages/users-page') },
  { test: (p) => p === '/staff-activity', load: () => import('@/pages/staff-activity-page') },
  {
    test: (p) => p.startsWith('/staff-activity/'),
    load: () => import('@/pages/staff-activity-user-page'),
  },
  { test: (p) => p === '/audit', load: () => import('@/pages/audit-page') },
  { test: (p) => p === '/admin/agent-logs', load: () => import('@/pages/agent-logs-page') },
  { test: (p) => p === '/map-settings', load: () => import('@/pages/map-settings-page') },
  { test: (p) => p.startsWith('/profile'), load: () => import('@/pages/profile-page') },
];

const preloadedPaths = new Set<string>();

export function preloadRouteChunk(rawPath: string): void {
  const clean = rawPath.split('?')[0] || '/';
  if (preloadedPaths.has(clean)) return;
  const entry = routePreloaders.find((r) => r.test(clean));
  if (entry) {
    preloadedPaths.add(clean);
    void entry.load().catch(() => {
      preloadedPaths.delete(clean);
    });
  }
}
