import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { formatLocalDateISO } from '@/lib/date';

import { PresentationPage } from './presentation-page';

const api = vi.hoisted(() => ({
  appMap: vi.fn(),
  ccMap: vi.fn(),
  dcMap: vi.fn(),
  report: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  applicationsApi: { getMapStats: api.appMap, getDistrictReport: api.report },
  criminalCasesApi: { getMapStats: api.ccMap },
  detectedCrimesApi: { getMapStats: api.dcMap },
}));

// Yandex xaritasi testda yuklanmaydi
vi.mock('@/components/presentation/presentation-map', () => ({
  PresentationMap: ({ highlight }: { highlight?: string | null }) => (
    <div data-testid="presentation-map">{highlight ?? ''}</div>
  ),
}));

const mockNavigate = vi.fn();
// Sahifadan chiqish ushlanadi; filtrlar URL'ga haqiqiy router orqali yoziladi
vi.mock('react-router-dom', async (orig) => {
  const actual = await orig<typeof import('react-router-dom')>();
  return {
    ...actual,
    useNavigate: () => {
      const navigate = actual.useNavigate();
      return (...args: Parameters<typeof navigate>) =>
        typeof args[0] === 'string' ? mockNavigate(args[0]) : navigate(...args);
    },
  };
});

function setup(cases: object = { byDistrict: [], unassignedCount: 0 }) {
  const today = formatLocalDateISO();
  api.appMap.mockImplementation(async (p?: { startDate?: string; endDate?: string }) =>
    p?.endDate === today
      ? {
          byDistrict: [
            { id: 'd1', name: 'Nishon t.', count: 3, totalLoss: 0 },
            { id: 'd2', name: 'Kitob t.', count: 1, totalLoss: 0 },
          ],
          unassignedCount: 0,
          scopedDistrictNames: null,
        }
      : {
          byDistrict: [
            { id: 'd1', name: 'Nishon t.', count: 1, totalLoss: 0 },
            { id: 'd2', name: 'Kitob t.', count: 1, totalLoss: 0 },
          ],
          unassignedCount: 0,
          scopedDistrictNames: null,
        },
  );
  api.ccMap.mockResolvedValue(cases);
  api.dcMap.mockResolvedValue({ byDistrict: [], unassignedCount: 0 });
  api.report.mockResolvedValue({
    summary: { totalCount: 0, resolutionRate: 0, slaOverdueCount: 0, methodCounts: {} },
    rows: [],
    crimeCatalog: [],
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <PresentationPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PresentationPage', () => {
  it('shows today’s applications and moves between scenes', async () => {
    setup();
    expect(await screen.findByText('Bugun tushgan murojaatlar')).toBeInTheDocument();
    expect(await screen.findByText('4')).toBeInTheDocument();
    expect(screen.getByText('Kechagidan 2 ta ko‘p (+100%).')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Keyingi sahna/ }));
    expect(await screen.findByText('Takroriy murojaatlar')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(await screen.findByText('Bugun tushgan murojaatlar')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tumanlar/ }));
    expect(await screen.findByText('Tumanlar bo‘yicha murojaatlar')).toBeInTheDocument();
    expect(screen.getByText('Barcha tumanlar')).toBeInTheDocument();
    expect(screen.getByTestId('presentation-map')).toHaveTextContent('Nishon t.');
  });

  it('shows case statuses with their results after the crimes scene', async () => {
    setup({
      byDistrict: [{ id: 'd1', name: 'Nishon t.', count: 5, totalLoss: 0 }],
      unassignedCount: 0,
      byOutcome: [
        {
          status: "To'xtatilgan",
          result: 'JPKning 364-moddasi 1-qismi 1-bandi (ayblanuvchi nomalum)',
          district_id: 'd1',
          count: 5,
        },
        { status: 'Yangi', result: null, district_id: 'd1', count: 5 },
      ],
    });
    await screen.findByText('Bugun tushgan murojaatlar');
    fireEvent.click(screen.getByRole('button', { name: /Ishlar holati/ }));
    expect(await screen.findByText('To‘xtatilgan')).toBeInTheDocument();
    expect(screen.queryByText(/Ayblanuvchi noma’lum/)).not.toBeInTheDocument();
    expect(screen.getByText('— JPK 364\u2011modda 1\u2011qism 1\u2011band')).toBeInTheDocument();
    expect(screen.getAllByText('50%')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Yangi' })).toBeInTheDocument();
    expect(screen.getByText('Natija kiritilmagan')).toBeInTheDocument();
    expect(screen.getByTestId('presentation-value')).toHaveTextContent('5');
  });

  it('switches the period but always opens on today', async () => {
    localStorage.setItem('uvd_presentation_prefs', JSON.stringify({ preset: 'week', dur: 10 }));
    setup();
    await screen.findByText('Bugun tushgan murojaatlar');
    expect(screen.getByRole('button', { name: 'Kun' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Hafta' }));
    expect(await screen.findByText('Shu hafta tushgan murojaatlar')).toBeInTheDocument();
    // "Oy" / "Yil" o'rnida aniq oy nomi va yil
    const now = new Date();
    expect(screen.getByRole('button', { name: String(now.getFullYear()) })).toBeInTheDocument();
    expect(
      screen.getByRole('group', { name: 'Davr' }).querySelectorAll('button')[2].textContent,
    ).toMatch(/^[A-Z][a-z]+$/);
    expect(screen.queryByRole('button', { name: 'Oy' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hafta' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('stays on the current scene when the period changes', async () => {
    setup();
    await screen.findByText('Bugun tushgan murojaatlar');
    fireEvent.click(screen.getByRole('button', { name: /Keyingi sahna/ }));
    expect(await screen.findByText('Takroriy murojaatlar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Hafta' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Hafta' })).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(screen.getByText('Takroriy murojaatlar')).toBeInTheDocument();
    expect(screen.queryByText('Shu hafta tushgan murojaatlar')).not.toBeInTheDocument();
  });

  it('moves to the next period after the last scene and back', async () => {
    setup();
    await screen.findByText('Bugun tushgan murojaatlar');
    const steps = screen
      .getAllByRole('button', { name: /./ })
      .filter((b) => b.closest('nav[aria-label="Sahnalar"]')).length;
    // Har bosish alohida hodisa: sahna URL'ga yozilib ulguradi
    for (let i = 0; i < steps; i += 1) {
      await act(async () => {
        fireEvent.keyDown(window, { key: 'ArrowRight' });
      });
    }
    expect(await screen.findByText('Shu hafta tushgan murojaatlar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hafta' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Kun' })).toHaveAttribute('aria-pressed', 'true'),
    );
  });

  it('starts paused, plays with Space and exits with Escape', async () => {
    setup();
    await screen.findByText('Bugun tushgan murojaatlar');
    expect(screen.getByRole('button', { name: /Davom ettirish/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Batafsil/ })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: ' ' });
    expect(screen.getByRole('button', { name: /To‘xtatish/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });
});
