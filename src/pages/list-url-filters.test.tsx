import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AxiosRequestConfig } from 'axios';
import type { ComponentType } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';

import { apiClient } from '@/lib/axios';
import { useAuthStore } from '@/store';

import { ApplicationsPage } from './applications-page';
import { CardsPage } from './cards-page';
import { CitizensPage } from './citizens-page';
import { CriminalCasesPage } from './criminal-cases-page';
import { DetectedCrimesPage } from './detected-crimes-page';
import { TemplatesPage } from './templates-page';
import { TransfersPage } from './transfers-page';
import { UsersPage } from './users-page';

let requests: AxiosRequestConfig[] = [];

// Tarmoq o'rniga: javob ham massiv, ham `{ items, meta }` kutadigan so'rovlarga yaraydi
apiClient.defaults.adapter = async (config) => {
  requests.push(config);
  const data = Object.assign([], {
    items: [],
    meta: { total: 0, page: 1, limit: 25, totalPages: 1 },
  });
  return { data, status: 200, statusText: 'OK', headers: {}, config };
};

function open(Page: ComponentType, url: string) {
  const name = url.split('?')[0].slice(1);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: '*', element: <Page /> }], { initialEntries: [url] });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  // Yopiq filtr panelini ochish
  const toggle = document.querySelector('.lucide-funnel')?.closest('button');
  if (toggle && name !== 'applications') fireEvent.click(toggle);
  return {
    query: () => Object.fromEntries(new URLSearchParams(router.state.location.search)),
    back: () => act(() => router.navigate(-1)),
  };
}

const listCalls = (path: string) =>
  requests.filter((r) => r.url === path && r.params?.limit !== 100);
const lastParams = (path: string) =>
  listCalls(path).at(-1)?.params as Record<string, unknown> | undefined;

const PAGES = [
  ['applications', ApplicationsPage, 'application_number', 'Masalan: M0110224...'],
  ['criminal-cases', CriminalCasesPage, 'search', 'ЖИ raqami, eski ID, Kirill/Lotin...'],
  [
    'detected-crimes',
    DetectedCrimesPage,
    'search',
    'JI №, avvalgi ID, fabula, tergovchi, mahalla...',
  ],
  ['citizens', CitizensPage, 'full_name', 'Familiya yoki ism...'],
  ['cards', CardsPage, 'owner_name', 'Familiya yoki ism...'],
  ['transfers', TransfersPage, 'transaction_id', 'Chek / Tranzaksiya ID...'],
  ['users', UsersPage, 'full_name', 'Familiya yoki ism...'],
  ['templates', TemplatesPage, 'search', 'Shablon nomi, toifasi yoki tavsifini qidirish...'],
] as const;

beforeEach(() => {
  requests = [];
  useAuthStore.setState({ user: { id: 'u1', username: 'sinov', role: 'SUPER_ADMIN' } as never });
});

describe.each(PAGES)('%s: filtrlar URL da', (name, Page, key, placeholder) => {
  const path = `/${name}`;

  it('URL dan o‘qiydi, tanlovni URL ga yozadi, "Ortga" oldingisini qaytaradi', async () => {
    const page = open(Page, `${path}?${key}=sinov`);
    await waitFor(() => expect(lastParams(path)?.[key]).toBe('sinov'));
    expect(listCalls(path)).toHaveLength(1);

    const input = screen.getByPlaceholderText(placeholder);
    expect(input).toHaveValue('sinov');
    fireEvent.change(input, { target: { value: 'namuna' } });
    await waitFor(() => expect(page.query()).toEqual({ [key]: 'namuna' }));
    await waitFor(() => expect(lastParams(path)?.[key]).toBe('namuna'));

    await page.back();
    expect(page.query()).toEqual({ [key]: 'sinov' });
    await waitFor(() => expect(screen.getByPlaceholderText(placeholder)).toHaveValue('sinov'));
  });
});

describe('sahifa raqami va "Tozalash"', () => {
  it.each(PAGES.filter(([name]) => name !== 'templates'))(
    '%s: page URL dan olinadi va filtr o‘zgarsa olib tashlanadi',
    async (name, Page, key, placeholder) => {
      const path = `/${name}`;
      const page = open(Page, `${path}?page=3`);
      await waitFor(() => expect(lastParams(path)?.page).toBe(3));

      fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: 'sinov' } });
      await waitFor(() => expect(page.query()).toEqual({ [key]: 'sinov' }));
      await waitFor(() => expect(lastParams(path)?.page).toBe(1));

      await page.back();
      expect(page.query()).toEqual({ page: '3' });
      await waitFor(() => expect(lastParams(path)?.page).toBe(3));
    },
  );

  it.each([
    ['applications', ApplicationsPage, 'application_number=a&citizen_name=b&district_id=d1'],
    ['criminal-cases', CriminalCasesPage, 'search=a&min_amount=5&district_id=d1&mine=1'],
    ['citizens', CitizensPage, 'full_name=a&passport=b&gender=male'],
    ['cards', CardsPage, 'owner_name=a&card_number=0000&owner_state=attached'],
    ['transfers', TransfersPage, 'transaction_id=a&sender_card_number=0000&status=KUTILMOQDA'],
    ['users', UsersPage, 'full_name=a&username=b&role=STAFF'],
  ] as const)('%s: bitta tarix yozuvi', async (name, Page, search) => {
    const page = open(Page, `/${name}?${search}`);
    const before = page.query();
    fireEvent.click(await screen.findByText(/^Tozalash \(/));
    await waitFor(() => expect(page.query()).toEqual({}));
    await page.back();
    expect(page.query()).toEqual(before);
    cleanup();
  });
});
