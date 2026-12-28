import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { banksApi, paymentProvidersApi } from '@/lib/api';
import { renderAt } from '@/test/url-router';

import { ReferencesPage } from './references-page';

const pending = () => new Promise<never>(() => undefined);

describe('ReferencesPage URL', () => {
  beforeEach(() => {
    vi.spyOn(banksApi, 'getAll').mockImplementation(pending);
    vi.spyOn(paymentProvidersApi, 'getAll').mockImplementation(pending);
  });
  afterEach(() => vi.restoreAllMocks());

  it('reads search and page, drops them on another tab and restores on back', async () => {
    const view = renderAt(<ReferencesPage />, '/references?tab=banks&search=abc&page=2');
    await waitFor(() => expect(banksApi.getAll).toHaveBeenCalledTimes(1));
    expect(vi.mocked(banksApi.getAll).mock.calls[0][0]).toMatchObject({ search: 'abc', page: 2 });

    fireEvent.click(screen.getAllByRole('button', { name: 'To‘lov Provayderlari' })[0]);
    await waitFor(() => expect(view.router.state.location.search).toBe('?tab=providers'));
    expect(vi.mocked(paymentProvidersApi.getAll).mock.calls.at(-1)?.[0]).toMatchObject({
      search: '',
      page: 1,
    });

    await view.back();
    expect(view.params().get('tab')).toBe('banks');
    expect(view.params().get('search')).toBe('abc');
    expect(view.params().get('page')).toBe('2');
  });
});
