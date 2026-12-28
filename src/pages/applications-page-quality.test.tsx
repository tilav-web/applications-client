import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/store';

import { ApplicationsPage } from './applications-page';

const api = vi.hoisted(() => ({ getAll: vi.fn(), exportExcel: vi.fn() }));

vi.mock('@/lib/api', () => {
  const empty = () => Promise.resolve({ items: [] });
  return {
    applicationsApi: { getAll: api.getAll, exportExcel: api.exportExcel },
    applicationStatusesApi: { getAll: empty },
    awarenessStatusesApi: { getAll: () => Promise.resolve([]) },
    crimeMethodsApi: { getAllActive: () => Promise.resolve([]) },
    crimesApi: { getAll: empty },
    districtsApi: { getAll: empty },
    documentsApi: {},
    externalSystemsApi: { getAll: () => Promise.resolve([]) },
    rowColorsApi: { getAll: () => Promise.resolve([]), getActive: () => Promise.resolve([]) },
  };
});
vi.mock('@/hooks/use-applications-realtime', () => ({
  useApplicationsRealtime: () => ({ recentlyUpdatedIds: new Set<string>() }),
  patchApplicationsCacheItems: (old: unknown) => old,
}));
vi.mock('@/components/applications/applications-stats-panel', () => ({
  ApplicationsStatsPanel: () => null,
}));
vi.mock('@/components/responsibilities/mine-filter', () => ({
  MineFilterToggle: () => null,
  MineFilterHint: () => null,
}));

function Location() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function setup(url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <ApplicationsPage />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const lastParams = () => api.getAll.mock.lastCall?.[0] as Record<string, unknown>;

describe('Arizalar: "Kamchiligi bor" filtri', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getAll.mockResolvedValue({ items: [], meta: { total: 0, page: 1, limit: 25 } });
    api.exportExcel.mockRejectedValue(new Error('test'));
    useAuthStore.setState({ user: { id: 'u1', username: 'sinov', role: 'ADMIN' } as never });
  });

  it('URL dan tiklanadi, ro‘yxat va Excel so‘roviga yuboriladi', async () => {
    setup('/applications?quality_issue=bad_card');
    await waitFor(() => expect(lastParams()?.quality_issue).toBe('bad_card'));
    expect(screen.getByDisplayValue('Karta raqami shubhali')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Excel'));
    await waitFor(() =>
      expect(api.exportExcel).toHaveBeenCalledWith(
        expect.objectContaining({ quality_issue: 'bad_card' }),
      ),
    );
  });

  it('noma’lum qiymat yuborilmaydi', async () => {
    setup('/applications?quality_issue=nimadir');
    await waitFor(() => expect(api.getAll).toHaveBeenCalled());
    expect(lastParams().quality_issue).toBeUndefined();
    expect(screen.queryByText(/Tozalash \(/)).not.toBeInTheDocument();
  });

  it('tanlanganda URL yangilanadi, tozalashda olib tashlanadi', async () => {
    setup('/applications?quality_issue=no_method');
    const select = await screen.findByDisplayValue('Jinoyat usuli yo‘q');
    fireEvent.change(select, { target: { value: 'no_damage' } });
    await waitFor(() =>
      expect(screen.getByTestId('search')).toHaveTextContent('quality_issue=no_damage'),
    );
    await waitFor(() => expect(lastParams().quality_issue).toBe('no_damage'));

    fireEvent.click(screen.getByText('Tozalash (1)'));
    await waitFor(() => expect(screen.getByTestId('search').textContent).toBe(''));
    await waitFor(() => expect(lastParams().quality_issue).toBeUndefined());
  });
});
