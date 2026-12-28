import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useEffect, useRef, useState } from 'react';

import { applicationsApi } from '@/lib/api';
import { apiClient } from '@/lib/axios';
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

/** Zaxira: SSE hodisasi qandaydir sabab bilan kelmasa ham ko'rinib turgan dashboard shu oraliqda yangilanadi. */
export const DASHBOARD_FALLBACK_REFRESH_MS = 60_000;
const RECONNECT_BASE_MS = 2_000;
const RECONNECT_MAX_MS = 30_000;
/** EventSource.CLOSED — brauzer endi o'zi qayta ulanmaydi (masalan 401/502 javobdan keyin). */
const EVENT_SOURCE_CLOSED = 2;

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
  const [connectionAttempt, setConnectionAttempt] = useState(0);

  const jitterMin = options?.jitterMinMs ?? 250;
  const jitterMax = options?.jitterMaxMs ?? 950;

  const hadDisconnectRef = useRef(false);
  const pendingDomainsRef = useRef<Set<DashboardStatsDomain>>(new Set());
  const pendingBoundariesRef = useRef(false);
  const flushTimerRef = useRef<number | null>(null);
  const connectedRef = useRef(false);
  const reconnectDelayRef = useRef(RECONNECT_BASE_MS);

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

    let reconnectTimer: number | null = null;
    let probing = false;
    let disposed = false;

    // Qayta ochishdan oldin sessiya tekshiriladi (apiClient tokenni odatdagidek yangilaydi).
    // 401 bo'lsa sessiya tugagan: urinishlar to'xtaydi. Tarmoq/5xx xatosida kutib qayta tekshiramiz.
    const scheduleReconnect = () => {
      if (disposed || probing || reconnectTimer !== null) return;
      const delay = reconnectDelayRef.current;
      reconnectDelayRef.current = Math.min(delay * 2, RECONNECT_MAX_MS);
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        probing = true;
        apiClient.get('/auth/me').then(
          () => {
            probing = false;
            if (!disposed) setConnectionAttempt((n) => n + 1);
          },
          (error: unknown) => {
            probing = false;
            if (isAxiosError(error) && error.response?.status === 401) return;
            scheduleReconnect();
          },
        );
      }, delay);
    };

    const handleOpen = () => {
      connectedRef.current = true;
      reconnectDelayRef.current = RECONNECT_BASE_MS;
      setConnected(true);
      if (hadDisconnectRef.current) {
        hadDisconnectRef.current = false;
        scheduleDomains(ALL_DOMAINS);
      }
    };

    const handleError = () => {
      connectedRef.current = false;
      setConnected(false);
      hadDisconnectRef.current = true;
      // Brauzer CLOSED holatda o'zi qayta ulanmaydi — o'zimiz ortib boruvchi kechikish bilan ochamiz
      if ((es as { readyState?: number }).readyState === EVENT_SOURCE_CLOSED) {
        scheduleReconnect();
      }
    };

    // Zaxira: SSE uzilgan yoki hodisa yo'qolgan bo'lsa ham dashboard daqiqada bir marta yangilanadi
    // (server statistikasi versiyali Redis keshdan beriladi, shuning uchun so'rov arzon)
    const fallbackTimer = window.setInterval(() => {
      scheduleDomains(ALL_DOMAINS);
    }, DASHBOARD_FALLBACK_REFRESH_MS);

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
      disposed = true;
      es.removeEventListener('open', handleOpen);
      es.removeEventListener('error', handleError);
      es.removeEventListener('stats_updated', handleStatsUpdated as EventListener);
      es.close();
      connectedRef.current = false;
      window.clearInterval(fallbackTimer);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      pendingDomains.clear();
    };
  }, [isAuthenticated, jitterMax, jitterMin, queryClient, connectionAttempt]);

  return {
    isLiveConnected: isAuthenticated && connected,
    lastUpdatedAt,
  };
}
