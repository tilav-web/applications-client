import { act, cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';

import { listReturnPath, PageTrailTracker, usePageBack } from './page-trail';

function Page({ fallback, label }: { fallback: string; label?: string }) {
  const back = usePageBack(fallback, label);
  return (
    <button type="button" onClick={back.goBack}>
      {back.label}
    </button>
  );
}

function setup(url: string) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <PageTrailTracker />
            <Outlet />
          </>
        ),
        children: [
          {
            path: '/criminal-cases/:id',
            element: <Page fallback="/criminal-cases" label="Ish № 5" />,
          },
          { path: '/criminal-cases/:id/edit', element: <Page fallback="/criminal-cases" /> },
          { path: '/applications/:id', element: <Page fallback="/applications" /> },
          { path: '/applications/edit/:id', element: <Page fallback="/applications" /> },
          { path: '/citizens/:id', element: <Page fallback="/citizens" /> },
          { path: '*', element: null },
        ],
      },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return {
    go: (to: string | number) => act(() => router.navigate(to as string)),
    back: () => act(() => screen.getByRole('button').click()),
    label: () => screen.getByRole('button').textContent,
    url: () => router.state.location.pathname + router.state.location.search,
  };
}

describe('page-trail', () => {
  afterEach(cleanup);

  it('har bosishda bitta qadam qaytaradi, ro‘yxat filtri bilan ochiladi', async () => {
    const t = setup('/criminal-cases?district_id=7&page=3');
    await t.go('/criminal-cases/5');
    await t.go('/applications/1');
    await t.go('/citizens/9');
    t.back();
    expect(t.url()).toBe('/applications/1');
    expect(t.label()).toBe('Ish № 5');
    t.back();
    expect(t.url()).toBe('/criminal-cases/5');
    t.back();
    expect(t.url()).toBe('/criminal-cases?district_id=7&page=3');
  });

  it('xarita yoki o‘tkazmalardan ochilgan ariza o‘sha sahifaga qaytadi', async () => {
    const t = setup('/transfers?page=2');
    await t.go('/applications/1');
    t.back();
    expect(t.url()).toBe('/transfers?page=2');
    await t.go('/');
    await t.go('/applications/1');
    t.back();
    expect(t.url()).toBe('/');
  });

  it('tahrirlash formasi yo‘lga kirmaydi', async () => {
    const t = setup('/criminal-cases');
    await t.go('/criminal-cases/5');
    await t.go('/applications/1');
    await t.go('/applications/edit/1');
    expect(t.label()).toBe('Ariza');
    await t.go('/applications/1');
    t.back();
    expect(t.url()).toBe('/criminal-cases/5');
  });

  it('formani ro‘yxatdan ochib bekor qilganda ro‘yxatga qaytadi', async () => {
    const t = setup('/applications?page=4');
    await t.go('/applications/edit/1');
    t.back();
    expect(t.url()).toBe('/applications?page=4');
  });

  it('brauzerning "Ortga" tugmasidan keyin ham yo‘l to‘g‘ri', async () => {
    const t = setup('/criminal-cases?page=2');
    await t.go('/criminal-cases/5');
    await t.go('/applications/1');
    await t.go('/cards');
    await t.go(-1);
    expect(t.label()).toBe('Ish № 5');
    t.back();
    expect(t.url()).toBe('/criminal-cases/5');
  });

  it('tozalangan filtr qaytmaydi', async () => {
    const t = setup('/applications?district_id=7');
    expect(listReturnPath('/applications')).toBe('/applications?district_id=7');
    await t.go('/applications');
    await t.go('/applications/1');
    t.back();
    expect(t.url()).toBe('/applications');
  });
});
