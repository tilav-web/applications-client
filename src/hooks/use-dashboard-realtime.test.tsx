import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '@/lib/axios';
import { useAuthStore } from '@/store';

import { useDashboardRealtime } from './use-dashboard-realtime';

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  options: EventSourceInit | undefined;
  closed = false;
  readyState = 0;
  private listeners = new Map<string, Set<EventListener>>();

  constructor(url: string, options?: EventSourceInit) {
    this.url = url;
    this.options = options;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventListener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: EventListener) {
    this.listeners.get(type)?.delete(listener);
  }

  emit(type: string, data?: unknown) {
    const event =
      data === undefined
        ? new Event(type)
        : new MessageEvent(type, { data: typeof data === 'string' ? data : JSON.stringify(data) });
    for (const fn of this.listeners.get(type) || []) {
      fn(event);
    }
  }

  close() {
    this.closed = true;
    this.readyState = 2;
  }
}

function setDocumentVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
}

describe('useDashboardRealtime', () => {
  const originalEventSource = globalThis.EventSource;
  let queryClient: QueryClient;

  beforeEach(() => {
    MockEventSource.instances = [];
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockEventSource;
    setDocumentVisibility('visible');
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    useAuthStore.setState({ isAuthenticated: true });
  });

  afterEach(() => {
    cleanup();
    (globalThis as unknown as { EventSource: unknown }).EventSource = originalEventSource;
    useAuthStore.setState({ isAuthenticated: false });
    queryClient.clear();
  });

  function Harness({
    onState,
  }: {
    onState?: (s: ReturnType<typeof useDashboardRealtime>) => void;
  }) {
    const state = useDashboardRealtime({ jitterMinMs: 0, jitterMaxMs: 0 });
    onState?.(state);
    return null;
  }

  function renderHarness(onState?: (s: ReturnType<typeof useDashboardRealtime>) => void) {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return render(<Harness onState={onState} />, { wrapper });
  }

  it('invalidates only the affected domain query keys on stats_updated', () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    let latest: ReturnType<typeof useDashboardRealtime> | null = null;

    const { unmount } = renderHarness((s) => {
      latest = s;
    });

    expect(MockEventSource.instances).toHaveLength(1);
    const es = MockEventSource.instances[0];
    expect(es.options?.withCredentials).toBe(true);

    act(() => {
      es.emit('open');
    });
    expect(latest!.isLiveConnected).toBe(true);

    act(() => {
      es.emit('stats_updated', {
        type: 'stats_updated',
        domains: ['applications'],
        reason: 'mutation',
        updated_at: '2026-12-09T11:00:00.000Z',
      });
    });

    const invalidatedKeys = invalidateSpy.mock.calls.map((c) => c[0]?.queryKey);
    expect(invalidatedKeys).toEqual([['dashboard-statistics'], ['applications-district-report']]);
    expect(latest!.lastUpdatedAt).toBe('2026-12-09T11:00:00.000Z');

    unmount();
    expect(es.closed).toBe(true);
  });

  it('defers invalidation while tab is hidden and flushes once when visible again', () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    setDocumentVisibility('hidden');

    renderHarness();
    const es = MockEventSource.instances[0];

    act(() => {
      es.emit('stats_updated', {
        type: 'stats_updated',
        domains: ['criminal_cases'],
        reason: 'excel_import',
      });
    });

    // Hidden tab must NOT trigger network invalidations
    expect(invalidateSpy).not.toHaveBeenCalled();

    // Returning to tab flushes pending domains once
    setDocumentVisibility('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const invalidatedKeys = invalidateSpy.mock.calls.map((c) => c[0]?.queryKey);
    expect(invalidatedKeys).toEqual([
      ['criminal-cases-map-stats'],
      ['criminal-cases-district-report'],
    ]);
  });

  it('reopens the stream after the browser gives up (CLOSED) and resyncs on open', async () => {
    vi.useFakeTimers();
    const probe = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: {} });
    try {
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      renderHarness();
      const first = MockEventSource.instances[0];
      act(() => {
        first.emit('open');
      });

      act(() => {
        first.readyState = 2;
        first.emit('error');
      });
      expect(MockEventSource.instances).toHaveLength(1);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(probe).toHaveBeenCalledWith('/auth/me');
      expect(MockEventSource.instances).toHaveLength(2);
      expect(first.closed).toBe(true);

      act(() => {
        MockEventSource.instances[1].emit('open');
        vi.advanceTimersByTime(1_000);
      });
      const keys = invalidateSpy.mock.calls.map((c) => c[0]?.queryKey?.[0]);
      expect(keys).toContain('dashboard-statistics');
      expect(keys).toContain('criminal-cases-map-stats');
      expect(keys).toContain('detected-crimes-map-stats');
    } finally {
      probe.mockRestore();
      vi.useRealTimers();
    }
  });

  function closeStream() {
    act(() => {
      const es = MockEventSource.instances[0];
      es.readyState = 2;
      es.emit('error');
    });
  }

  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });

  const httpError = (status?: number) =>
    new AxiosError(
      'xato',
      undefined,
      undefined,
      undefined,
      status ? ({ status } as AxiosResponse) : undefined,
    );

  it('stops reconnecting when the session probe returns 401', async () => {
    vi.useFakeTimers();
    const probe = vi.spyOn(apiClient, 'get').mockRejectedValue(httpError(401));
    try {
      renderHarness();
      closeStream();
      await advance(120_000);
      expect(probe).toHaveBeenCalledTimes(1);
      expect(MockEventSource.instances).toHaveLength(1);
    } finally {
      probe.mockRestore();
      vi.useRealTimers();
    }
  });

  it.each([
    ['network error', undefined],
    ['5xx', 503],
  ])('keeps backing off after a %s and then reopens', async (_name, status) => {
    vi.useFakeTimers();
    const probe = vi
      .spyOn(apiClient, 'get')
      .mockRejectedValueOnce(httpError(status))
      .mockResolvedValue({ data: {} });
    try {
      renderHarness();
      closeStream();
      await advance(2_000);
      expect(MockEventSource.instances).toHaveLength(1);
      await advance(3_999);
      expect(probe).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(probe).toHaveBeenCalledTimes(2);
      expect(MockEventSource.instances).toHaveLength(2);
    } finally {
      probe.mockRestore();
      vi.useRealTimers();
    }
  });

  it('ignores a probe that resolves after unmount', async () => {
    vi.useFakeTimers();
    let resolve: (value: unknown) => void = () => {};
    const probe = vi.spyOn(apiClient, 'get').mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    try {
      const { unmount } = renderHarness();
      closeStream();
      await advance(2_000);
      unmount();
      await act(async () => resolve({ data: {} }));
      await advance(60_000);
      expect(MockEventSource.instances).toHaveLength(1);
    } finally {
      probe.mockRestore();
      vi.useRealTimers();
    }
  });

  it('refreshes once a minute as a safety net, but not while the tab is hidden', () => {
    vi.useFakeTimers();
    try {
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      renderHarness();
      act(() => {
        MockEventSource.instances[0].emit('open');
        vi.advanceTimersByTime(60_000 + 1_000);
      });
      expect(invalidateSpy).toHaveBeenCalled();

      invalidateSpy.mockClear();
      setDocumentVisibility('hidden');
      act(() => {
        vi.advanceTimersByTime(60_000 + 1_000);
      });
      expect(invalidateSpy).not.toHaveBeenCalled();
      setDocumentVisibility('visible');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not open EventSource when unauthenticated', () => {
    useAuthStore.setState({ isAuthenticated: false });
    renderHarness();
    expect(MockEventSource.instances).toHaveLength(0);
  });
});
