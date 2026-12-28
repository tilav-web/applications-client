import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useUrlParam, useUrlText } from './use-url-param';

function setup<T>(hook: () => T, url = '/list') {
  let children: ReactNode = null;
  const Host = () => <>{children}</>;
  const router = createMemoryRouter([{ path: '*', element: <Host /> }], { initialEntries: [url] });
  const view = renderHook(hook, {
    wrapper: ({ children: node }) => {
      children = node;
      return <RouterProvider router={router} />;
    },
  });
  return { ...view, router, search: () => router.state.location.search };
}

const back = (router: { navigate: (delta: number) => Promise<void> }) =>
  act(async () => {
    await router.navigate(-1);
  });

afterEach(() => vi.useRealTimers());

describe('useUrlParam', () => {
  it('writes a choice to the URL and restores the previous one on back', async () => {
    const { result, router, search } = setup(() => useUrlParam('status', 'all'));
    await act(async () => result.current[1]('new'));
    await act(async () => result.current[1]('closed'));
    expect(search()).toBe('?status=closed');
    await back(router);
    expect(result.current[0]).toBe('new');
    await back(router);
    expect(result.current[0]).toBe('all');
    expect(search()).toBe('');
  });

  it('merges several setters of one event into one history entry', async () => {
    const { result, router, search } = setup(() => ({
      status: useUrlParam('status', ''),
      district: useUrlParam('district', ''),
    }));
    await act(async () => {
      result.current.status[1]('a');
      result.current.district[1]('b');
    });
    expect(search()).toBe('?status=a&district=b');
    await back(router);
    expect(search()).toBe('');
  });

  it('resets the page on a filter change and brings it back on back', async () => {
    const { result, router } = setup(
      () => ({
        page: useUrlParam('page', 1),
        status: useUrlParam('status', '', { resets: ['page'] }),
      }),
      '/list?page=3',
    );
    expect(result.current.page[0]).toBe(3);
    await act(async () => result.current.status[1]('a'));
    expect(result.current.page[0]).toBe(1);
    await back(router);
    expect(result.current.page[0]).toBe(3);
  });

  it('keeps foreign params, drops the default and adds nothing when unchanged', async () => {
    const { result, router, search } = setup(
      () => useUrlParam('mine', false),
      '/list?tab=x&mine=1',
    );
    await act(async () => result.current[1](false));
    expect(search()).toBe('?tab=x');
    const key = router.state.location.key;
    await act(async () => result.current[1](false));
    expect(router.state.location.key).toBe(key);
  });

  it('reads arrays with a stable reference and survives commas', async () => {
    const { result, rerender } = setup(() => useUrlParam('ids', [] as string[]));
    await act(async () => result.current[1](['a,b', 'c']));
    expect(result.current[0]).toEqual(['a,b', 'c']);
    const before = result.current[0];
    rerender();
    expect(result.current[0]).toBe(before);
  });

  it('falls back to the default for broken values and supports functional updates', async () => {
    const { result } = setup(
      () => ({
        page: useUrlParam('page', 1),
        sort: useUrlParam<'asc' | 'desc'>('sort', 'asc', {
          parse: (raw) => (raw === 'asc' || raw === 'desc' ? raw : undefined),
        }),
      }),
      '/list?page=abc&sort=hack',
    );
    expect(result.current.page[0]).toBe(1);
    expect(result.current.sort[0]).toBe('asc');
    await act(async () => {
      result.current.page[1]((p) => p + 1);
      result.current.page[1]((p) => p + 1);
    });
    expect(result.current.page[0]).toBe(3);
  });

  it('does not add a history entry with replace', async () => {
    const { result, router } = setup(() => useUrlParam('page', 1));
    await act(async () => result.current[1](5));
    await act(async () => result.current[1](2, { replace: true }));
    await back(router);
    expect(result.current[0]).toBe(1);
  });
});

describe('useUrlText', () => {
  it('shows text at once and stores one entry per typing', async () => {
    vi.useFakeTimers();
    const { result, router, search } = setup(() => useUrlText('q'));
    act(() => result.current.setText('a'));
    act(() => result.current.setText('al'));
    expect(result.current.text).toBe('al');
    expect(search()).toBe('');
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(result.current.committed).toBe('al');
    act(() => result.current.setText('ali'));
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(search()).toBe('?q=ali');

    await act(() => vi.advanceTimersByTimeAsync(3_000));
    act(() => result.current.setText('vali'));
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(search()).toBe('?q=vali');

    await back(router);
    expect(result.current.text).toBe('ali');
    await back(router);
    expect(result.current.text).toBe('');
  });

  it('drops an unfinished text when back changes the URL', async () => {
    vi.useFakeTimers();
    const { result, router } = setup(() => useUrlText('q'));
    act(() => result.current.setText('one'));
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    act(() => result.current.setText('two'));
    await back(router);
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(result.current.text).toBe('');
    expect(router.state.location.search).toBe('');
  });

  it('stores two texts set by one click as one entry', async () => {
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    const { result, router, search } = setup(() => ({
      min: useUrlText('min'),
      max: useUrlText('max'),
    }));
    act(() => {
      result.current.min.setText('1');
      result.current.max.setText('5');
    });
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(search()).toBe('?min=1&max=5');
    await back(router);
    expect(search()).toBe('');
  });

  it('does not overwrite the restored entry when typing right after back', async () => {
    vi.useFakeTimers({ now: Date.now() + 120_000 });
    const { result, router, search } = setup(() => useUrlText('q'), '/list?q=first');
    act(() => result.current.setText('second'));
    await act(() => vi.advanceTimersByTimeAsync(400));
    await back(router);
    act(() => result.current.setText('third'));
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(search()).toBe('?q=third');
    await back(router);
    expect(search()).toBe('?q=first');
  });
});
