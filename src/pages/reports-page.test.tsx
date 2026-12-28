import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { crimeMethodsApi, crimesApi, districtsApi, reportsApi } from '@/lib/api';
import { renderAt } from '@/test/url-router';

import { ReportsPage } from './reports-page';

const pending = () => new Promise<never>(() => undefined);

describe('ReportsPage URL', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(reportsApi, 'getRegistryReport').mockImplementation(pending);
    vi.spyOn(reportsApi, 'getOperationalMatrix').mockImplementation(pending);
    vi.spyOn(districtsApi, 'getAll').mockImplementation(pending);
    vi.spyOn(crimesApi, 'getAll').mockImplementation(pending);
    vi.spyOn(crimeMethodsApi, 'getAllActive').mockImplementation(pending);
  });
  afterEach(() => vi.restoreAllMocks());

  const lastRegistry = () => vi.mocked(reportsApi.getRegistryReport).mock.calls.at(-1)?.[0];

  it('sends the filters of the URL to the API', async () => {
    renderAt(<ReportsPage />, '/reports?tab=registry&q=abc&page=3&status=NEW&period=all');
    await waitFor(() => expect(reportsApi.getRegistryReport).toHaveBeenCalledTimes(1));
    expect(lastRegistry()).toMatchObject({ search: 'abc', page: 3, status: 'NEW' });
    expect(screen.getByLabelText('Reestr bo‘yicha qidirish')).toHaveValue('abc');
  });

  it('writes a filter choice, resets the page and restores both on back', async () => {
    const view = renderAt(<ReportsPage />, '/reports?tab=registry&page=3&period=all');
    fireEvent.click(screen.getByRole('button', { name: /Filtrlar/ }));
    fireEvent.change(screen.getByLabelText('Ariza holati'), { target: { value: 'RESOLVED' } });
    await waitFor(() => expect(view.params().get('status')).toBe('RESOLVED'));
    expect(view.params().has('page')).toBe(false);
    await view.back();
    expect(view.params().get('page')).toBe('3');
    expect(screen.getByLabelText('Ariza holati')).toHaveValue('');
  });

  it('clears all filters in one history entry', async () => {
    const url = '/reports?tab=registry&period=all&q=abc&status=NEW&app_num=T-1';
    const view = renderAt(<ReportsPage />, url);
    fireEvent.click(screen.getByRole('button', { name: /Tozalash/ }));
    await waitFor(() => expect(view.router.state.location.search).toBe('?tab=registry&period=all'));
    await view.back();
    expect(view.params().get('app_num')).toBe('T-1');
    expect(view.params().get('q')).toBe('abc');
  });
});
