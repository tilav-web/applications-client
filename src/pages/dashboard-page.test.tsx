import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { applicationsApi, criminalCasesApi, detectedCrimesApi } from '@/lib/api';
import { renderAt } from '@/test/url-router';

import { DashboardPage } from './dashboard-page';

vi.mock('@/hooks/use-dashboard-realtime', () => ({ useDashboardRealtime: () => undefined }));
vi.mock('@/components/dashboard/qashqadaryo-yandex-map', () => ({
  QashqadaryoYandexMap: () => <div />,
}));

// Javob kelmaydi: faqat so'rov parametrlari tekshiriladi
const pending = () => new Promise<never>(() => undefined);

describe('DashboardPage URL', () => {
  beforeEach(() => {
    vi.spyOn(applicationsApi, 'getStatistics').mockImplementation(pending);
    vi.spyOn(applicationsApi, 'getMapStats').mockImplementation(pending);
    vi.spyOn(applicationsApi, 'getDistrictReport').mockImplementation(pending);
    vi.spyOn(criminalCasesApi, 'getMapStats').mockImplementation(pending);
    vi.spyOn(criminalCasesApi, 'getDistrictReport').mockImplementation(pending);
    vi.spyOn(detectedCrimesApi, 'getMapStats').mockImplementation(pending);
  });
  afterEach(() => vi.restoreAllMocks());

  it('reads the period from the URL, writes a choice and restores it on back', async () => {
    const view = renderAt(<DashboardPage />, '/?period=year&year=2025');
    const lastParams = () => vi.mocked(applicationsApi.getStatistics).mock.calls.at(-1)?.[0];
    await waitFor(() => expect(lastParams()?.startDate).toBe('2025-01-01'));

    fireEvent.click(screen.getByRole('button', { name: 'Barchasi' }));
    await waitFor(() => expect(view.params().get('period')).toBe('all'));
    await waitFor(() => expect(lastParams()?.startDate).toBeUndefined());

    await view.back();
    expect(view.params().get('period')).toBe('year');
    expect(screen.getByRole('button', { name: '2025' })).toHaveClass('bg-primary');
  });

  it('keeps the map tab in the URL and ignores broken values', async () => {
    const view = renderAt(<DashboardPage />, '/?period=nonsense&tab=hack');
    expect(screen.getByRole('button', { name: 'Bugun' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Aniqlangan jinoyatlar/ }));
    await waitFor(() => expect(view.params().get('tab')).toBe('detected_crimes'));
    await view.back();
    expect(view.params().get('tab')).toBe('hack');
  });
});
