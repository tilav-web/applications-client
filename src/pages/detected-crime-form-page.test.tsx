import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getOne: vi.fn(), update: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<object>()),
  detectedCrimesApi: {
    getOne: api.getOne,
    update: api.update,
    getOfficers: vi.fn().mockResolvedValue([]),
  },
  detectionSourcesApi: { getAll: vi.fn().mockResolvedValue([]) },
  detectedCrimeStatusesApi: { getAll: vi.fn().mockResolvedValue([]) },
}));

import { DetectedCrimeFormPage } from './detected-crime-form-page';

afterEach(cleanup);

describe('DetectedCrimeFormPage', () => {
  it('shows the case read-only and saves only the fields of the detected crime', async () => {
    api.getOne.mockResolvedValue({
      id: 'dc-1',
      criminal_case_id: 'cc-1',
      case_number: 'DC-2026-0001',
      decision_number: '12345',
      title: 'Sinov ishi',
      district: { id: 'd1', name: 'Sinov tumani' },
      detected_at: '2026-12-20T10:00:00Z',
      qualification_type: 'CRIMINAL',
      suspects: [],
      evidences: [],
    });
    api.update.mockResolvedValue({ id: 'dc-1' });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/detected-crimes/dc-1/edit']}>
          <Routes>
            <Route path="/detected-crimes/:id/edit" element={<DetectedCrimeFormPage />} />
            <Route path="/detected-crimes/:id" element={<p>kartochka</p>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const link = await screen.findByRole('link', { name: /Jinoyat ishini ochish/ });
    expect(link.getAttribute('href')).toBe('/criminal-cases/cc-1');
    expect(screen.getByText('Sinov tumani')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^Saqlash$/ }));
    await waitFor(() => expect(api.update).toHaveBeenCalledTimes(1));
    const payload = JSON.parse(JSON.stringify(api.update.mock.calls[0][1]));
    const allowed = [
      'report_number',
      'report_date',
      'kusp_number',
      'detected_at',
      'qualification_type',
      'mjtk_article',
      'detection_source_id',
      'channel_or_source_url',
      'crime_status_id',
      'measures',
      'decision_note',
      'detected_by_id',
      'suspects',
      'evidences',
    ];
    expect(Object.keys(payload).filter((key) => !allowed.includes(key))).toEqual([]);
  });
});
