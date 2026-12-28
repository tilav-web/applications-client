import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

/** URL holatini tekshirish: sahifa xotiradagi router bilan, "Ortga" va joriy parametrlar. */
export function renderAt(ui: ReactNode, url = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '*', element: ui }], { initialEntries: [url] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return {
    router,
    params: () => new URLSearchParams(router.state.location.search),
    back: () =>
      act(async () => {
        await router.navigate(-1);
      }),
  };
}
