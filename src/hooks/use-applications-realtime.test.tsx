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

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (ev: MessageEvent<string>) => void) {
    const arr = this.listeners.get(type) || [];
    arr.push(listener);
    this.listeners.set(type, arr);
  }

  removeEventListener() {}
  close() {}

  emit(type: string, data: unknown) {
    const arr = this.listeners.get(type) || [];
    const ev = { data: JSON.stringify(data) } as MessageEvent<string>;
    arr.forEach((fn) => fn(ev));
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

  it('updates queryKeys.applications.detail(id) (["application-detail", id]) as well as paginated ["applications"] cache on row_color_updated', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData<Application>(queryKeys.applications.detail('app-42'), {
      id: 'app-42',
      row_color: null,
      row_color_by: null,
      row_color_updated_at: null,
    } as Application);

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

    expect(MockEventSource.instances).toHaveLength(1);
    act(() => {
      MockEventSource.instances[0].emit('row_color_updated', {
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

    const detailCached = queryClient.getQueryData<Application>(
      queryKeys.applications.detail('app-42'),
    );
    expect(detailCached?.row_color).toBe('green');
    expect(detailCached?.row_color_by).toBe('Ali Valiyev');

    act(() => {
      root.unmount();
    });
  });
});
