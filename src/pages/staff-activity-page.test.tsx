import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { staffActivityApi } from '@/lib/api';
import { renderAt } from '@/test/url-router';

import { StaffActivityPage } from './staff-activity-page';

describe('StaffActivityPage URL', () => {
  beforeEach(() => {
    vi.spyOn(staffActivityApi, 'getOverview').mockImplementation(
      () => new Promise<never>(() => undefined),
    );
  });
  afterEach(() => vi.restoreAllMocks());

  const lastPeriod = () => vi.mocked(staffActivityApi.getOverview).mock.calls.at(-1)?.[0];

  it('reads the period and search from the URL, writes a choice and restores it on back', async () => {
    const view = renderAt(<StaffActivityPage />, '/staff-activity?period=week&q=abc');
    await waitFor(() => expect(staffActivityApi.getOverview).toHaveBeenCalledTimes(1));
    expect(lastPeriod()).toEqual({ period: 'week' });
    expect(screen.getByLabelText('Ism bo‘yicha qidirish')).toHaveValue('abc');

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Oy' }), { button: 0 });
    await waitFor(() => expect(view.params().get('period')).toBe('month'));
    expect(lastPeriod()).toEqual({ period: 'month' });
    await view.back();
    expect(view.params().get('period')).toBe('week');
    expect(view.params().get('q')).toBe('abc');
  });
});
