import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderAt } from '@/test/url-router';

import { ComparisonPage } from './comparison-page';

const api = vi.hoisted(() => ({
  appMap: vi.fn(),
  ccMap: vi.fn(),
  dcMap: vi.fn(),
  report: vi.fn(),
  ccReport: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  applicationsApi: { getMapStats: api.appMap, getDistrictReport: api.report },
  criminalCasesApi: { getMapStats: api.ccMap, getDistrictReport: api.ccReport },
  detectedCrimesApi: { getMapStats: api.dcMap },
}));

// Yandex xaritasi testda yuklanmaydi — tanlashni oddiy tugmalar bilan almashtiramiz
vi.mock('@/components/comparison/comparison-map', () => ({
  ComparisonMap: ({ onSelect }: { onSelect: (n: string | null) => void }) => (
    <div data-testid="comparison-map">
      <button type="button" onClick={() => onSelect('Kitob')}>
        map:Kitob
      </button>
    </div>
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

/** startDate bo'yicha: joriy oy — 1-davr, oldingi oy — 2-davr */
function isPrimary(params?: { startDate?: string }) {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return params?.startDate?.startsWith(ym) ?? false;
}

function setup(overrides?: () => void) {
  api.appMap.mockImplementation(async (p?: { startDate?: string }) =>
    isPrimary(p)
      ? {
          byDistrict: [
            { id: 'd1', name: 'Kitob', count: 11, totalLoss: 77_100_000 },
            { id: 'd2', name: 'Koson', count: 5, totalLoss: 1_000_000 },
          ],
          unassignedCount: 0,
          scopedDistrictNames: null,
        }
      : {
          byDistrict: [
            { id: 'd1', name: 'Kitob', count: 7, totalLoss: 70_000_000 },
            { id: 'd2', name: 'Koson', count: 9, totalLoss: 2_000_000 },
          ],
          unassignedCount: 0,
          scopedDistrictNames: null,
        },
  );
  api.ccMap.mockResolvedValue({ byDistrict: [], unassignedCount: 0 });
  api.dcMap.mockResolvedValue({ byDistrict: [], unassignedCount: 0 });
  api.report.mockResolvedValue({
    summary: { resolutionRate: 0, slaOverdueCount: 0, awarenessRate: 0, methodCounts: {} },
    rows: [],
    crimeCatalog: [],
  });
  overrides?.();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ComparisonPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ComparisonPage', () => {
  it('compares this month with the previous one for the whole region', async () => {
    setup();
    const a = screen.getByTestId('period-hero-1');
    const b = screen.getByTestId('period-hero-2');
    expect(await within(a).findByText('16')).toBeInTheDocument();
    expect(await within(b).findByText('16')).toBeInTheDocument();
    expect(within(a).getByText('Arizalar · Viloyat')).toBeInTheDocument();
    expect(screen.getByTestId('comparison-summary')).toHaveTextContent(
      'Viloyat: arizalar soni o‘zgarmagan (16 ta)',
    );
    expect(screen.getByRole('button', { name: 'Oy' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('switches to one district from the map and links to its applications', async () => {
    setup();
    await within(screen.getByTestId('period-hero-1')).findByText('16');

    fireEvent.click(screen.getByRole('button', { name: 'map:Kitob' }));
    const a = screen.getByTestId('period-hero-1');
    expect(await within(a).findByText('11')).toBeInTheDocument();
    expect(within(screen.getByTestId('period-hero-2')).getByText('7')).toBeInTheDocument();
    expect(within(a).getByText('Viloyatdagi o‘rni')).toBeInTheDocument();
    expect(within(a).getByText('1-o‘rin')).toBeInTheDocument();
    expect(screen.getByTestId('comparison-summary')).toHaveTextContent(
      'Kitob: 1-davrda arizalar 4 ta ko‘p (+57%)',
    );
    expect(screen.getByRole('combobox', { name: 'Hudud' })).toHaveValue('Kitob');

    fireEvent.click(within(a).getByRole('button', { name: /Arizalarni ko‘rish/ }));
    expect(mockNavigate).toHaveBeenCalledWith(expect.stringMatching(/district_id=d1/));
  });

  it('compares criminal cases with their own damage, methods and list link', async () => {
    setup(() => {
      api.ccMap.mockImplementation(async (p?: { startDate?: string }) => ({
        byDistrict: [
          { id: 'd1', name: 'Kitob', count: isPrimary(p) ? 30 : 20, totalLoss: 5_000_000 },
        ],
        unassignedCount: 0,
      }));
      api.ccReport.mockImplementation(async (p?: { startDate?: string }) => ({
        summary: {
          solvedCount: 3,
          solvedRate: isPrimary(p) ? 10 : 15,
          sentToCourtCount: 2,
          methodCounts: { c1: { m1: isPrimary(p) ? 9 : 4, __unspecified: isPrimary(p) ? 21 : 1 } },
        },
        rows: [],
        crimeCatalog: [{ id: 'c1', methods: [{ id: 'm1', name: 'Onlayn savdo' }] }],
      }));
    });
    await within(screen.getByTestId('period-hero-1')).findByText('16');
    expect(api.ccReport).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Qo‘zg‘atilgan' }));
    const a = screen.getByTestId('period-hero-1');
    expect(await within(a).findByText('Fosh etilgan')).toBeInTheDocument();
    expect(within(a).getByText('10%')).toBeInTheDocument();
    expect(within(a).getByText('5 mln so‘m')).toBeInTheDocument();
    const methods = await screen.findByTestId('methods');
    expect(within(methods).getByText('Usuli ko‘rsatilmagan')).toBeInTheDocument();
    expect(screen.getByTestId('comparison-summary')).toHaveTextContent(
      'Eng ko‘p o‘sgan usul — Onlayn savdo (+5)',
    );
    fireEvent.click(within(a).getByRole('button', { name: /Jinoyat ishlarini ko‘rish/ }));
    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringMatching(/^\/criminal-cases\?date_from=/),
    );
  });

  it('swaps the two periods', async () => {
    setup();
    await within(screen.getByTestId('period-hero-1')).findByText('16');
    const before = api.appMap.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /O‘rnini almashtirish/ }));
    // Oldindan tanlash o'chadi: endi 1-davr — o'tgan oy (maxsus oraliq)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Oy' })).toHaveAttribute('aria-pressed', 'false'),
    );
    expect(api.appMap.mock.calls.length).toBeGreaterThanOrEqual(before);
  });

  it('reads the view from the URL, writes a choice and restores it on back', async () => {
    setup();
    cleanup();
    const view = renderAt(<ComparisonPage />, '/comparison?entity=criminal_cases&district=Kitob');
    expect(screen.getByRole('button', { name: 'Qo‘zg‘atilgan' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitFor(() => expect(api.ccReport).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: 'Aniqlangan' }));
    await waitFor(() => expect(view.params().get('entity')).toBe('detected_crimes'));
    await view.back();
    expect(view.params().get('entity')).toBe('criminal_cases');
    expect(view.params().get('district')).toBe('Kitob');
  });
});
