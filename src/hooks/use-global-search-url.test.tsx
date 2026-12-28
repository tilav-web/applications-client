import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { expect, it } from 'vitest';

import { useGlobalSearchUrl } from './use-global-search-url';

function setup(url: string) {
  window.history.replaceState(null, '', url);
  let children: ReactNode = null;
  const Host = () => <>{children}</>;
  const router = createBrowserRouter([{ path: '*', element: <Host /> }]);
  const view = renderHook(() => useGlobalSearchUrl(), {
    wrapper: ({ children: node }) => {
      children = node;
      return <RouterProvider router={router} />;
    },
  });
  const at = () => router.state.location.pathname + router.state.location.search;
  return { ...view, router, at };
}

it('restores the search on back after opening a result, then closes without a leftover step', async () => {
  const { result, router, at } = setup('/list?status=a');
  act(() => result.current.setOpen(true));
  act(() => result.current.setQuery('test'));
  expect(result.current.query).toBe('test');
  await waitFor(() => expect(at()).toBe('/list?status=a&gs=test'));
  act(() => result.current.setCategory('cards'));
  expect(at()).toBe('/list?status=a&gs=test&gs_cat=cards');

  await act(() => router.navigate('/item'));
  expect(result.current.open).toBe(false);
  act(() => window.history.back());
  await waitFor(() => expect(result.current.open).toBe(true));
  expect([result.current.query, result.current.category]).toEqual(['test', 'cards']);
  act(() => window.history.back());
  await waitFor(() => expect(result.current.category).toBe('all'));

  act(() => result.current.setOpen(false));
  await waitFor(() => expect(at()).toBe('/list?status=a'));
});

it('closes in place when it was opened by a link', () => {
  const { result, at } = setup('/list?status=a&gs=x&gs_cat=cards');
  expect(result.current.open).toBe(true);
  act(() => result.current.setOpen(false));
  expect(at()).toBe('/list?status=a');
});
