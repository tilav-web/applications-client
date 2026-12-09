import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { applicationsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store';

export type DashboardStatsDomain = 'applications' | 'criminal_cases' | 'detected_crimes';

export interface StatsUpdatedEventPayload {
  type: 'stats_updated';
  domains: DashboardStatsDomain[];
  versions?: Partial<Record<DashboardStatsDomain, number>>;
  reason?: string;
  updated_at?: string;
}

const DOMAIN_QUERY_KEYS: Record<DashboardStatsDomain, ReadonlyArray<readonly unknown[]>> = {
  applications: [queryKeys.applications.dashboardStatistics, ['applications-district-report']],
  criminal_cases: [queryKeys.criminalCases.mapStats, ['criminal-cases-district-report']],
  detected_crimes: [queryKeys.detectedCrimes.mapStats],
};

const ALL_DOMAINS: DashboardStatsDomain[] = ['applications', 'criminal_cases', 'detected_crimes'];

export interface UseDashboardRealtimeOptions {
  /** Thundering herd oldini olish uchun client-side jitter oralig'i (ms) */
  jitterMinMs?: number;
  jitterMaxMs?: number;
}

/**
 * Dashboard statistikasi uchun real-vaqt SSE ulanishi.
 * - `stats_updated` hodisasi kelganda faqat o'zgargan domain(lar) queryKey larini yangilaydi.
 * - Tab yashirin (hidden) bo'lsa tarmoq so'rovi yubormaydi; tabga qaytganda 1 marta sinxronlaydi.
 * - 250-950ms kichik jitter orqali 30+ ochiq dashboard bir millisekundda serverga urilishining oldini oladi.
 */
export function useDashboardRealtime(options?: UseDashboardRealtimeOptions) {
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [connected, setConnected] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const jitterMin = options?.jitterMinMs ?? 250;
  const jitterMax = options?.jitterMaxMs ?? 950;

  const hadDisconnectRef = useRef(false);
  const pendingDomainsRef = useRef<Set<DashboardStatsDomain>>(new Set());
  const pendingBoundariesRef = useRef(false);
  const flushTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    const pendingDomains = pendingDomainsRef.current;

    const flushPendingDomains = (updatedAt?: string) => {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }

      const domains = Array.from(pendingDomains);
      const shouldRefreshBoundaries = pendingBoundariesRef.current;
      if (domains.length === 0 && !shouldRefreshBoundaries) return;
      pendingDomains.clear();
      pendingBoundariesRef.current = false;

      for (const domain of domains) {
        const keys = DOMAIN_QUERY_KEYS[domain];
        if (!keys) continue;
        for (const queryKey of keys) {
          void queryClient.invalidateQueries({
            queryKey: [...queryKey],
            refetchType: 'active',
          });
        }
      }

      if (shouldRefreshBoundaries) {
        void queryClient.invalidateQueries({
          queryKey: ['neighborhood-boundaries'],
          refetchType: 'active',
        });
      }

      setLastUpdatedAt(updatedAt || new Date().toISOString());
    };

    const scheduleDomains = (domains: DashboardStatsDomain[], updatedAt?: string) => {
      for (const d of domains) {
        if (d in DOMAIN_QUERY_KEYS) {
          pendingDomains.add(d);
        }
      }
      if (pendingDomains.size === 0) return;

      // Tab yashirin bo'lsa so'rov yubormaymiz — foydalanuvchi qaytganda flush qilinadi
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }

      if (flushTimerRef.current !== null) {
        return;
      }

      const span = Math.max(0, jitterMax - jitterMin);
      const delayMs = span > 0 ? jitterMin + Math.floor(Math.random() * span) : jitterMin;
      if (delayMs <= 0) {
        flushPendingDomains(updatedAt);
        return;
      }

      flushTimerRef.current = window.setTimeout(() => {
        flushTimerRef.current = null;
        flushPendingDomains(updatedAt);
      }, delayMs);
    };

    const handleVisibilityChange = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        pendingDomains.size > 0
      ) {
        flushPendingDomains();
      }
    };

    const url = applicationsApi.getEventsStreamUrl();
    const es = new EventSource(url, { withCredentials: true });

    const handleOpen = () => {
      setConnected(true);
      if (hadDisconnectRef.current) {
        hadDisconnectRef.current = false;
        scheduleDomains(ALL_DOMAINS);
      }
    };

    const handleError = () => {
      setConnected(false);
      hadDisconnectRef.current = true;
    };

    const handleStatsUpdated = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data) as StatsUpdatedEventPayload;
        if (payload.reason === 'boundary_update') {
          pendingBoundariesRef.current = true;
        }
        if (!Array.isArray(payload.domains) || payload.domains.length === 0) return;
        scheduleDomains(payload.domains, payload.updated_at);
      } catch {
        // ignore malformed stats_updated frame
      }
    };

    es.addEventListener('open', handleOpen);
    es.addEventListener('error', handleError);
    es.addEventListener('stats_updated', handleStatsUpdated as EventListener);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      es.removeEventListener('open', handleOpen);
      es.removeEventListener('error', handleError);
      es.removeEventListener('stats_updated', handleStatsUpdated as EventListener);
      es.close();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      pendingDomains.clear();
    };
  }, [isAuthenticated, jitterMax, jitterMin, queryClient]);

  return {
    isLiveConnected: isAuthenticated && connected,
    lastUpdatedAt,
  };
}
