import { act, cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type DossierTrailItem, useDossierTrail } from './dossier-navigation';
import { listReturnPath, ListReturnTracker } from './list-return';

const ROOT: DossierTrailItem = { label: 'Ro‘yxat', to: '/applications', kind: 'applications' };
const CURRENT: DossierTrailItem = { label: 'Ariza', to: '/applications/1', kind: 'application' };

function Detail() {
  const { goBack, previousItem } = useDossierTrail(ROOT, CURRENT);
  return (
    <button type="button" data-nav-to={previousItem.to} onClick={goBack}>
      Orqaga
    </button>
  );
}

function setup(url: string) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <ListReturnTracker />
            <Outlet />
          </>
        ),
        children: [
          { path: '/applications', element: <p>list</p> },
          { path: '/applications/:id', element: <Detail /> },
          { path: '*', element: null },
        ],
      },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe('list-return', () => {
  beforeEach(() => window.sessionStorage.clear());
  afterEach(cleanup);

  it('"Orqaga" ro‘yxatni filtri va sahifasi bilan ochadi', async () => {
    const router = setup('/applications?district_id=7&page=3');
    await act(() => router.navigate('/applications/1'));
    const back = screen.getByRole('button');
    expect(back.getAttribute('data-nav-to')).toBe('/applications?district_id=7&page=3');
    act(() => back.click());
    expect(router.state.location.pathname).toBe('/applications');
    expect(router.state.location.search).toBe('?district_id=7&page=3');
  });

  it('filtr tozalangan bo‘lsa eskisini qaytarmaydi', async () => {
    const router = setup('/applications?district_id=7');
    await act(() => router.navigate('/applications'));
    await act(() => router.navigate('/applications/1'));
    expect(listReturnPath('/applications')).toBe('/applications');
  });

  it('ro‘yxat ochilmagan bo‘lsa oddiy manzil, boshqa yo‘llar o‘zgarmaydi', () => {
    setup('/applications/1?focus=x');
    expect(listReturnPath('/applications')).toBe('/applications');
    expect(listReturnPath('/users')).toBe('/users');
  });
});
