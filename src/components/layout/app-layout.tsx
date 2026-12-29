import { useIsFetching, useIsMutating, useQuery } from '@tanstack/react-query';
import {
  type ComponentType,
  lazy,
  type LazyExoticComponent,
  Suspense,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { Outlet, useLocation } from 'react-router-dom';

import { AgentFloatingButton } from '@/components/extensions/agent-floating-button';
import { GlobalImportTracker } from '@/components/import/global-import-tracker';
import { GlobalSearchModal } from '@/components/intelligence/global-search-modal';
import { ActivityHeartbeat } from '@/components/layout/activity-heartbeat';
import { AppHeader } from '@/components/layout/app-header';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { AppearanceSync } from '@/components/layout/appearance-sync';
import { TelegramConnectBanner } from '@/components/layout/telegram-connect-banner';
import { DashboardSkeleton, PageSkeleton } from '@/components/ui/page-skeletons';
import { SectionErrorBoundary } from '@/components/ui/section-error-boundary';
import { extensionsApi, type MyExtensionItem } from '@/lib/api/extensions';
import { ListReturnTracker } from '@/lib/list-return';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { syncThemeClass, useAppStore, useAuthStore, useExtensionsStore } from '@/store';
import { useAgentHudStore } from '@/store/use-agent-hud-store';
import { useWatchNotesStore } from '@/store/use-watch-notes-store';

const LazyGlobalVoiceBridge = lazy(() =>
  import('@/components/extensions/global-voice-bridge').then((m) => ({
    default: m.GlobalVoiceBridge,
  })),
);

const LazyGlobalAgentCommand = lazy(() =>
  import('@/components/extensions/global-agent-command').then((m) => ({
    default: m.GlobalAgentCommand,
  })),
);

const LazyAgentAnalystHud = lazy(() =>
  import('@/components/extensions/agent-analyst-hud').then((m) => ({
    default: m.AgentAnalystHud,
  })),
);

const LazyConfirmAgentActionDialog = lazy(() =>
  import('@/components/extensions/confirm-agent-action-dialog').then((m) => ({
    default: m.ConfirmAgentActionDialog,
  })),
);

const LazyWatchNotesPanel = lazy(() => import('@/components/watch-notes/watch-notes-panel'));

function VoiceAndCommandAdapters() {
  return (
    <>
      <LazyGlobalVoiceBridge />
      <LazyGlobalAgentCommand />
    </>
  );
}

/**
 * Runtime adapters keyed by backend extension `code`.
 * Only extensions permitted by backend (`GET /extensions/my`) and enabled by the user are mounted.
 */
const EXTENSION_RUNTIME_ADAPTERS: Record<
  string,
  LazyExoticComponent<ComponentType> | ComponentType
> = {
  local_voice_bridge: VoiceAndCommandAdapters,
};

function GlobalTopLoadingBar() {
  const isFetching = useIsFetching();
  const isMutating = useIsMutating();
  const isGlobalBusy = isFetching > 0 || isMutating > 0;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none fixed top-0 left-0 right-0 z-50 h-0.5 overflow-hidden transition-opacity duration-200',
        isGlobalBusy ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div className="h-full w-full bg-primary/20">
        <div className="h-full w-1/3 bg-primary animate-[loading-bar_1.1s_ease-in-out_infinite]" />
      </div>
    </div>
  );
}

const EMPTY_MY_EXTENSIONS: MyExtensionItem[] = [];

function ExtensionsBootstrap() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const syncFromServer = useExtensionsStore((state) => state.syncFromServer);

  const { data, isSuccess } = useQuery({
    queryKey: queryKeys.extensions.mine,
    queryFn: extensionsApi.getMine,
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  useEffect(() => {
    if (!isSuccess || !data) return;
    syncFromServer(data);
  }, [isSuccess, data, syncFromServer]);

  const activeAdapters = useMemo(() => {
    if (!isSuccess) return [];
    return (data ?? EMPTY_MY_EXTENSIONS)
      .filter((item) => item.is_enabled && Boolean(EXTENSION_RUNTIME_ADAPTERS[item.code]))
      .map((item) => ({
        code: item.code,
        Component: EXTENSION_RUNTIME_ADAPTERS[item.code],
      }));
  }, [isSuccess, data]);

  if (activeAdapters.length === 0) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      {activeAdapters.map(({ code, Component }) => (
        <Component key={code} />
      ))}
    </Suspense>
  );
}

function AgentAnalystHudGate() {
  const shouldMount = useAgentHudStore(
    (s) => s.panelOpen || s.status === 'armed' || s.status === 'analyzing',
  );
  if (!shouldMount) return null;
  return (
    <Suspense fallback={null}>
      <LazyAgentAnalystHud />
    </Suspense>
  );
}

function AgentConfirmDialogGate() {
  const hasPendingProposal = useAgentHudStore((s) => s.pendingProposal !== null);
  if (!hasPendingProposal) return null;
  return (
    <Suspense fallback={null}>
      <LazyConfirmAgentActionDialog />
    </Suspense>
  );
}

function WatchNotesGate() {
  const noteId = useWatchNotesStore((s) => s.noteId);
  if (!noteId) return null;
  return (
    <Suspense fallback={null}>
      <LazyWatchNotesPanel key={noteId} noteId={noteId} />
    </Suspense>
  );
}

export function AppLayout() {
  const theme = useAppStore((state) => state.theme);
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const isDashboard = location.pathname === '/';
  const isFinancialFlow = location.pathname.startsWith('/financial-flow');
  const isReferences = location.pathname.startsWith('/references');
  const isSplitViewport = isFinancialFlow || isReferences;
  const dashboardStatsPanelPref = (() => {
    if (typeof window === 'undefined') return false;
    try {
      const raw = window.localStorage.getItem('uvd_dashboard_stats_panel_open');
      return raw === '1' || raw === 'true';
    } catch {
      return false;
    }
  })();

  // "Tizim" rejimi tanlanganda OS ning yorug'/tungi o'zgarishini kuzatish (tashqi tizim)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => useAppStore.getState().syncSystemTheme();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    syncThemeClass(theme);
    // Prevent any window-level scroll; all scrolling happens inside sidebar-nav and main
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [theme]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="h-screen w-screen max-h-screen max-w-full overflow-hidden flex flex-row print:block print:h-auto print:max-h-none print:w-auto print:overflow-visible text-foreground antialiased selection:bg-primary/20 selection:text-primary">
      {/* 1. SIDEBAR (Fixed window, scrollable nav list, fixed bottom logout) */}
      <AppSidebar />
      <GlobalSearchModal />
      <GlobalImportTracker />
      <AgentFloatingButton />
      <AgentAnalystHudGate />
      <AgentConfirmDialogGate />
      <WatchNotesGate />
      <ExtensionsBootstrap />
      <ActivityHeartbeat />
      <ListReturnTracker />

      {/* 2. RIGHT CONTAINER (Header + Main) */}
      <div className="relative flex-1 flex flex-col h-full overflow-hidden min-w-0 print:block print:h-auto print:overflow-visible">
        {/* Global Top Progress Bar (alohida komponent — layout va sahifalarni re-render qilmaydi) */}
        <GlobalTopLoadingBar />
        <AppearanceSync />

        {/* HEADER (Fixed height, right-side user info card) */}
        <AppHeader />
        <TelegramConnectBanner />

        {/* 3. MAIN: FULL WIDTH OCCUPATION (Financial Flow / References bo'lsa ichki mustaqil scroll) */}
        <main
          ref={mainRef}
          className={cn(
            'flex-1 min-w-0 w-full print:overflow-visible print:p-0',
            isFinancialFlow
              ? 'overflow-hidden p-1.5 sm:p-2 flex flex-col min-h-0'
              : isReferences
                ? 'overflow-hidden p-0 flex flex-col min-h-0'
                : 'overflow-y-auto overflow-x-hidden p-3 sm:p-4 lg:p-5',
          )}
        >
          <div
            className={cn(
              'w-full min-w-0',
              isSplitViewport ? 'h-full flex-1 flex flex-col min-h-0' : '',
            )}
          >
            <SectionErrorBoundary resetKey={location.pathname}>
              <Suspense
                key={location.pathname}
                fallback={
                  isDashboard ? (
                    <DashboardSkeleton includeToolbar showStatsPanel={dashboardStatsPanelPref} />
                  ) : (
                    <PageSkeleton />
                  )
                }
              >
                <Outlet />
              </Suspense>
            </SectionErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}
