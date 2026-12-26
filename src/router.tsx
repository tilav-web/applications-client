import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';

import { ProtectedRoute, RoleRoute } from '@/components/auth/protected-route';
import { PublicRoute } from '@/components/auth/public-route';
import { AppLayout } from '@/components/layout/app-layout';
import { PageSkeleton } from '@/components/ui/page-skeletons';
import { RouteErrorBoundary } from '@/components/ui/route-error-boundary';
import { STAFF_ACTIVITY_ROLES } from '@/lib/staff-activity';
import { WATCH_NOTE_ROLES } from '@/store/use-watch-notes-store';

// Code-splitting (har bir sahifa alohida yengil chunk sifatida yuklanadi — tez sahifa almashishi + skeleton)
const AgentLogsPage = lazy(() =>
  import('@/pages/agent-logs-page').then((m) => ({ default: m.AgentLogsPage })),
);
const ApplicationCreatePage = lazy(() =>
  import('@/pages/application-create-page').then((m) => ({ default: m.ApplicationCreatePage })),
);
const ApplicationDetailPage = lazy(() =>
  import('@/pages/application-detail-page').then((m) => ({ default: m.ApplicationDetailPage })),
);
const ApplicationRelationsPage = lazy(() =>
  import('@/pages/application-relations-page').then((m) => ({
    default: m.ApplicationRelationsPage,
  })),
);
const ApplicationsPage = lazy(() =>
  import('@/pages/applications-page').then((m) => ({ default: m.ApplicationsPage })),
);
const AuditPage = lazy(() => import('@/pages/audit-page').then((m) => ({ default: m.AuditPage })));
const CardDossierPage = lazy(() =>
  import('@/pages/card-dossier-page').then((m) => ({ default: m.CardDossierPage })),
);
const CardEditPage = lazy(() =>
  import('@/pages/card-edit-page').then((m) => ({ default: m.CardEditPage })),
);
const CardsPage = lazy(() => import('@/pages/cards-page').then((m) => ({ default: m.CardsPage })));
const CitizenDossierPage = lazy(() =>
  import('@/pages/citizen-dossier-page').then((m) => ({ default: m.CitizenDossierPage })),
);
const CitizensPage = lazy(() =>
  import('@/pages/citizens-page').then((m) => ({ default: m.CitizensPage })),
);
const ClueDossierPage = lazy(() =>
  import('@/pages/clue-dossier-page').then((m) => ({ default: m.ClueDossierPage })),
);
const CriminalCaseDetailPage = lazy(() =>
  import('@/pages/criminal-case-detail-page').then((m) => ({
    default: m.CriminalCaseDetailPage,
  })),
);
const CriminalCaseFormPage = lazy(() =>
  import('@/pages/criminal-case-form-page').then((m) => ({ default: m.CriminalCaseFormPage })),
);
const CriminalCasesPage = lazy(() =>
  import('@/pages/criminal-cases-page').then((m) => ({ default: m.CriminalCasesPage })),
);
const DashboardPage = lazy(() =>
  import('@/pages/dashboard-page').then((m) => ({ default: m.DashboardPage })),
);
const DetectedCrimeDetailPage = lazy(() =>
  import('@/pages/detected-crime-detail-page').then((m) => ({
    default: m.DetectedCrimeDetailPage,
  })),
);
const DetectedCrimeFormPage = lazy(() =>
  import('@/pages/detected-crime-form-page').then((m) => ({ default: m.DetectedCrimeFormPage })),
);
const DetectedCrimesPage = lazy(() =>
  import('@/pages/detected-crimes-page').then((m) => ({ default: m.DetectedCrimesPage })),
);
const FinancialFlowPage = lazy(() =>
  import('@/pages/financial-flow-page').then((m) => ({ default: m.FinancialFlowPage })),
);
const WatchNotesPage = lazy(() =>
  import('@/pages/watch-notes-page').then((m) => ({ default: m.WatchNotesPage })),
);
const WatchNotePage = lazy(() =>
  import('@/pages/watch-notes-page').then((m) => ({ default: m.WatchNotePage })),
);
const WatchNoteFormPage = lazy(() =>
  import('@/pages/watch-notes-page').then((m) => ({ default: m.WatchNoteFormPage })),
);
const LoginPage = lazy(() => import('@/pages/login-page').then((m) => ({ default: m.LoginPage })));
const MapSettingsPage = lazy(() =>
  import('@/pages/map-settings-page').then((m) => ({ default: m.MapSettingsPage })),
);
const NotFoundPage = lazy(() =>
  import('@/pages/not-found-page').then((m) => ({ default: m.NotFoundPage })),
);
const ProfilePage = lazy(() =>
  import('@/pages/profile-page').then((m) => ({ default: m.ProfilePage })),
);
const ReferencesPage = lazy(() =>
  import('@/pages/references-page').then((m) => ({ default: m.ReferencesPage })),
);
const RegionalSummariesPage = lazy(() =>
  import('@/pages/regional-summaries-page').then((m) => ({ default: m.RegionalSummariesPage })),
);
const ComparisonPage = lazy(() =>
  import('@/pages/comparison-page').then((m) => ({ default: m.ComparisonPage })),
);
const PresentationPage = lazy(() =>
  import('@/pages/presentation-page').then((m) => ({ default: m.PresentationPage })),
);
const ReportsPage = lazy(() =>
  import('@/pages/reports-page').then((m) => ({ default: m.ReportsPage })),
);
const ResponsibilitiesPage = lazy(() =>
  import('@/pages/responsibilities-page').then((m) => ({ default: m.ResponsibilitiesPage })),
);
const StaffActivityPage = lazy(() =>
  import('@/pages/staff-activity-page').then((m) => ({ default: m.StaffActivityPage })),
);
const StaffActivityUserPage = lazy(() =>
  import('@/pages/staff-activity-user-page').then((m) => ({ default: m.StaffActivityUserPage })),
);
const TemplatesPage = lazy(() =>
  import('@/pages/templates-page').then((m) => ({ default: m.TemplatesPage })),
);
const TransfersPage = lazy(() =>
  import('@/pages/transfers-page').then((m) => ({ default: m.TransfersPage })),
);
const UsersPage = lazy(() => import('@/pages/users-page').then((m) => ({ default: m.UsersPage })));

export const router = createBrowserRouter([
  // Public Login Route
  {
    element: <PublicRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        path: '/login',
        element: (
          <Suspense fallback={<PageSkeleton />}>
            <LoginPage />
          </Suspense>
        ),
      },
    ],
  },

  // Protected Main Application Routes (Directly on Root '/')
  {
    path: '/',
    element: <ProtectedRoute />,
    errorElement: <RouteErrorBoundary />,
    children: [
      // Taqdimot — to'liq ekranli sahna, sidebar/sarlavhasiz
      {
        path: 'presentation',
        element: (
          <Suspense fallback={<PageSkeleton />}>
            <PresentationPage />
          </Suspense>
        ),
      },
      {
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: <DashboardPage />,
          },
          {
            path: 'applications',
            element: <ApplicationsPage />,
          },
          {
            path: 'applications/statistics',
            element: <Navigate to="/reports?tab=applications" replace />,
          },
          {
            path: 'applications/create',
            element: (
              <RoleRoute disallowedRoles={['BOSS']}>
                <ApplicationCreatePage />
              </RoleRoute>
            ),
          },
          {
            path: 'applications/create/:id',
            element: (
              <RoleRoute disallowedRoles={['BOSS']}>
                <ApplicationCreatePage />
              </RoleRoute>
            ),
          },
          {
            path: 'applications/edit/:id',
            element: (
              <RoleRoute disallowedRoles={['BOSS']}>
                <ApplicationCreatePage />
              </RoleRoute>
            ),
          },
          {
            path: 'applications/:id/relations',
            element: <ApplicationRelationsPage />,
          },
          {
            path: 'applications/:id',
            element: <ApplicationDetailPage />,
          },
          {
            path: 'watch-notes',
            element: (
              <RoleRoute allowedRoles={WATCH_NOTE_ROLES}>
                <WatchNotesPage />
              </RoleRoute>
            ),
          },
          {
            path: 'watch-notes/new',
            element: (
              <RoleRoute allowedRoles={WATCH_NOTE_ROLES}>
                <WatchNoteFormPage />
              </RoleRoute>
            ),
          },
          {
            path: 'watch-notes/:id',
            element: (
              <RoleRoute allowedRoles={WATCH_NOTE_ROLES}>
                <WatchNotePage />
              </RoleRoute>
            ),
          },
          {
            path: 'watch-notes/:id/edit',
            element: (
              <RoleRoute allowedRoles={WATCH_NOTE_ROLES}>
                <WatchNoteFormPage />
              </RoleRoute>
            ),
          },
          {
            path: 'criminal-cases',
            element: <CriminalCasesPage />,
          },
          {
            path: 'criminal-cases/statistics',
            element: <Navigate to="/reports?tab=criminal-cases" replace />,
          },
          {
            path: 'criminal-cases/create',
            element: (
              <RoleRoute disallowedRoles={['BOSS']}>
                <CriminalCaseFormPage />
              </RoleRoute>
            ),
          },
          {
            path: 'criminal-cases/:id/edit',
            element: (
              <RoleRoute disallowedRoles={['BOSS']}>
                <CriminalCaseFormPage />
              </RoleRoute>
            ),
          },
          {
            path: 'criminal-cases/:id',
            element: <CriminalCaseDetailPage />,
          },
          {
            path: 'detected-crimes',
            element: <DetectedCrimesPage />,
          },
          {
            // Aniqlangan jinoyat alohida yaratilmaydi: eski havolalar ro'yxatga yo'naltiriladi
            path: 'detected-crimes/create',
            element: <Navigate to="/detected-crimes" replace />,
          },
          {
            path: 'detected-crimes/new',
            element: <Navigate to="/detected-crimes" replace />,
          },
          {
            path: 'detected-crimes/:id/edit',
            element: (
              <RoleRoute disallowedRoles={['BOSS']}>
                <DetectedCrimeFormPage />
              </RoleRoute>
            ),
          },
          {
            path: 'detected-crimes/:id',
            element: <DetectedCrimeDetailPage />,
          },
          {
            path: 'citizens',
            element: <CitizensPage />,
          },
          {
            path: 'citizens/:id',
            element: <CitizenDossierPage />,
          },
          {
            path: 'cards',
            element: <CardsPage />,
          },
          {
            path: 'cards/:id/edit',
            element: (
              <RoleRoute disallowedRoles={['BOSS']}>
                <CardEditPage />
              </RoleRoute>
            ),
          },
          {
            path: 'cards/:id',
            element: <CardDossierPage />,
          },
          {
            path: 'dossier/:type/:id',
            element: <ClueDossierPage />,
          },
          {
            path: 'transfers',
            element: <TransfersPage />,
          },
          {
            path: 'financial-flow',
            element: <FinancialFlowPage viewMode="network" />,
          },
          {
            path: 'financial-flow/diagram',
            element: <FinancialFlowPage viewMode="diagram" />,
          },
          {
            path: 'reports',
            element: <ReportsPage />,
          },
          {
            path: 'comparison',
            element: <ComparisonPage />,
          },
          {
            path: 'references',
            element: (
              <RoleRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'INSPECTOR', 'STAFF']}>
                <ReferencesPage />
              </RoleRoute>
            ),
          },
          {
            path: 'regional-summaries',
            element: <RegionalSummariesPage />,
          },
          {
            path: 'templates',
            element: (
              <RoleRoute
                allowedRoles={['SUPER_ADMIN', 'ADMIN', 'INSPECTOR', 'STAFF', 'DISTRICT_OFFICER']}
              >
                <TemplatesPage />
              </RoleRoute>
            ),
          },
          // Redirect old routes to unified references page
          {
            path: 'districts',
            element: <Navigate to="/references?tab=districts" replace />,
          },
          {
            path: 'crimes',
            element: <Navigate to="/references?tab=crimes" replace />,
          },
          {
            path: 'users',
            element: (
              <RoleRoute allowedRoles={['SUPER_ADMIN']} requiresRoot>
                <UsersPage />
              </RoleRoute>
            ),
          },
          {
            path: 'responsibilities',
            element: (
              <RoleRoute allowedRoles={['SUPER_ADMIN']} requiresRoot>
                <ResponsibilitiesPage />
              </RoleRoute>
            ),
          },
          {
            path: 'staff-activity',
            element: (
              <RoleRoute allowedRoles={STAFF_ACTIVITY_ROLES}>
                <StaffActivityPage />
              </RoleRoute>
            ),
          },
          {
            path: 'staff-activity/:userId',
            element: (
              <RoleRoute allowedRoles={STAFF_ACTIVITY_ROLES}>
                <StaffActivityUserPage />
              </RoleRoute>
            ),
          },
          {
            path: 'admin/agent-logs',
            element: (
              <RoleRoute allowedRoles={['SUPER_ADMIN']}>
                <AgentLogsPage />
              </RoleRoute>
            ),
          },
          {
            path: 'audit',
            element: (
              <RoleRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
                <AuditPage />
              </RoleRoute>
            ),
          },
          {
            path: 'map-settings',
            element: (
              <RoleRoute disallowedRoles={['BOSS']}>
                <MapSettingsPage />
              </RoleRoute>
            ),
          },
          {
            path: 'profile',
            element: <ProfilePage />,
          },
          {
            path: '*',
            element: <NotFoundPage />,
          },
        ],
      },
    ],
  },
]);
