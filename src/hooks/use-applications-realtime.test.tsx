import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store';
import type { Application } from '@/types/models';

import { useApplicationsRealtime } from './use-applications-realtime';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class MockEventSource {
  static instances: MockEventSource[] = [];
  listeners = new Map<string, Array<(ev: MessageEvent<string>) => void>>();
  url: string;
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (ev: MessageEvent<string>) => void) {
    const arr = this.listeners.get(type) || [];
    arr.push(listener);
    this.listeners.set(type, arr);
  }

  removeEventListener(type: string, listener: (ev: MessageEvent<string>) => void) {
    const arr = this.listeners.get(type) || [];
    this.listeners.set(
      type,
      arr.filter((fn) => fn !== listener),
    );
  }

  close() {
    this.closed = true;
  }

  emitRaw(type: string, rawData: string) {
    const arr = this.listeners.get(type) || [];
    const ev = { data: rawData } as MessageEvent<string>;
    arr.forEach((fn) => fn(ev));
  }

  emit(type: string, data: unknown) {
    this.emitRaw(type, JSON.stringify(data));
  }
}

describe('useApplicationsRealtime cache synchronization', () => {
  const originalEventSource = globalThis.EventSource;

  beforeEach(() => {
    MockEventSource.instances = [];
    (globalThis as unknown as { EventSource: unknown }).EventSource = MockEventSource;
    useAuthStore.setState({
      user: { id: 'u-me', username: 'officer', role: 'STAFF' } as never,
      isAuthenticated: true,
      token: 'tok',
      isLoading: false,
    });
  });

  afterEach(() => {
    (globalThis as unknown as { EventSource: unknown }).EventSource = originalEventSource;
    useAuthStore.setState({ user: null, isAuthenticated: false, token: null, isLoading: false });
    vi.restoreAllMocks();
  });

  it('patches detail, paginated list, and infinite list caches on row_color_updated and ignores self-echo flash', () => {
    const queryClient = new QueryClient();
    const baseApp = {
      id: 'app-42',
      row_color: null,
      row_color_by: null,
      row_color_updated_at: null,
    } as Application;

    queryClient.setQueryData<Application>(queryKeys.applications.detail('app-42'), baseApp);
    queryClient.setQueryData(['applications', { page: 1 }], {
      data: [baseApp],
      total: 1,
    });
    queryClient.setQueryData(['applications', 'infinite'], {
      pages: [{ items: [baseApp] }],
      pageParams: [1],
    });

    let latestState: ReturnType<typeof useApplicationsRealtime> | null = null;
    function Harness() {
      latestState = useApplicationsRealtime();
      return null;
    }

    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness />
        </QueryClientProvider>,
      );
    });

    expect(MockEventSource.instances).toHaveLength(1);
    const es = MockEventSource.instances[0];

    // 1. Remote user update patches detail + paginated + infinite caches and flashes recentlyUpdatedIds
    act(() => {
      es.emit('row_color_updated', {
        type: 'row_color_updated',
        actor_auth_id: 'u-other',
        actor_name: 'Ali Valiyev',
        items: [
          {
            id: 'app-42',
            row_color: 'green',
            row_color_by: 'Ali Valiyev',
            row_color_updated_at: '2026-11-30T10:00:00.000Z',
          },
        ],
      });
    });

    expect(
      queryClient.getQueryData<Application>(queryKeys.applications.detail('app-42'))?.row_color,
    ).toBe('green');
    const paginated = queryClient.getQueryData<{ data: Application[] }>([
      'applications',
      { page: 1 },
    ]);
    expect(paginated?.data[0]?.row_color).toBe('green');
    expect(paginated?.data[0]?.row_color_by).toBe('Ali Valiyev');
    const infinite = queryClient.getQueryData<{ pages: Array<{ items: Application[] }> }>([
      'applications',
      'infinite',
    ]);
    expect(infinite?.pages[0]?.items[0]?.row_color).toBe('green');
    expect(latestState!.recentlyUpdatedIds.has('app-42')).toBe(true);

    // 2. Self-echo update still patches cache, does NOT add new flash ID
    act(() => {
      es.emit('row_color_updated', {
        type: 'row_color_updated',
        actor_auth_id: 'u-me',
        actor_name: 'Self',
        items: [
          {
            id: 'app-self',
            row_color: 'yellow',
            row_color_by: 'Self',
            row_color_updated_at: '2026-11-30T10:01:00.000Z',
          },
        ],
      });
    });
    expect(latestState!.recentlyUpdatedIds.has('app-self')).toBe(false);

    // 3. Presence & malformed JSON frames handled safely
    act(() => {
      es.emit('presence', { type: 'presence', online_users: 7 });
      es.emitRaw('presence', '{broken');
      es.emitRaw('row_color_updated', '{broken');
    });
    expect(latestState!.onlineUsers).toBe(7);

    // 4. Error followed by reconnect invalidates ['applications'] cache
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue(undefined);
    act(() => {
      es.emitRaw('error', '');
      es.emitRaw('open', '');
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['applications'] });

    // 5. Unmount closes EventSource cleanly
    act(() => {
      root.unmount();
    });
    expect(es.closed).toBe(true);
  });

  it('does not open an EventSource connection when unauthenticated', () => {
    useAuthStore.setState({ user: null, isAuthenticated: false, token: null, isLoading: false });
    const queryClient = new QueryClient();

    function Harness() {
      useApplicationsRealtime();
      return null;
    }

    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness />
        </QueryClientProvider>,
      );
    });

    expect(MockEventSource.instances).toHaveLength(0);
    act(() => {
      root.unmount();
    });
  });
});
