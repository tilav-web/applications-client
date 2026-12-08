import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { QashqadaryoYandexMap } from './qashqadaryo-yandex-map';

const SAMPLE_DISTRICTS_GEO = {
  features: [
    {
      properties: { name: 'Qarshi sh.', center: [65.79, 38.86] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [65.75, 38.84],
            [65.83, 38.84],
            [65.83, 38.89],
            [65.75, 38.89],
            [65.75, 38.84],
          ],
        ],
      },
    },
    {
      properties: { name: "G'uzor t.", center: [66.25, 38.62] },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [66.2, 38.58],
            [66.3, 38.58],
            [66.3, 38.66],
            [66.2, 38.66],
            [66.2, 38.58],
          ],
        ],
      },
    },
  ],
};

const SAMPLE_PROVINCE_GEO = {
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [65.5, 38.4],
        [66.5, 38.4],
        [66.5, 39.0],
        [65.5, 39.0],
        [65.5, 38.4],
      ],
    ],
  },
};

describe('QashqadaryoYandexMap', () => {
  let destroySpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    destroySpy = vi.fn();

    class MockGeoObject {
      events = { add: vi.fn() };
      options = { set: vi.fn() };
      geometry = { getCoordinates: () => [38.86, 65.79] as [number, number] };
    }

    class MockMap {
      setBounds = vi.fn();
      getZoom = vi.fn(() => 8);
      setZoom = vi.fn();
      setType = vi.fn();
      behaviors = { enable: vi.fn() };
      events = { add: vi.fn() };
      geoObjects = { add: vi.fn(), remove: vi.fn() };
      container = { fitToViewport: vi.fn() };
      destroy = destroySpy;
    }

    window.ymaps = {
      ready: (cb: () => void) => cb(),
      Map: MockMap as never,
      Polygon: MockGeoObject as never,
      Placemark: MockGeoObject as never,
      templateLayoutFactory: { createClass: vi.fn(() => ({})) },
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('province')) {
        return Promise.resolve(new Response(JSON.stringify(SAMPLE_PROVINCE_GEO), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify(SAMPLE_DISTRICTS_GEO), { status: 200 }));
    });
  });

  afterEach(() => {
    delete window.ymaps;
    vi.restoreAllMocks();
  });

  const districtsData = [
    {
      id: 'dist-qarshi',
      name: 'Qarshi sh.',
      count: 16,
      totalLoss: 8_000_000,
      population: 280_000,
      crimeBreakdown: { fraud: 10, theft: 4, other: 2 },
      crimeLoss: { fraud: 5_000_000, theft: 2_000_000, other: 1_000_000 },
    },
    {
      id: 'dist-guzor',
      name: "G'uzor t.",
      count: 11,
      totalLoss: 4_000_000,
      population: 210_000,
      crimeBreakdown: { fraud: 2, theft: 8, other: 1 },
      crimeLoss: { fraud: 1_000_000, theft: 2_500_000, other: 500_000 },
    },
  ];

  const renderMap = (onDistrictSelect = vi.fn()) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <QashqadaryoYandexMap
          districtsData={districtsData}
          entityLabel="Arizalar"
          onDistrictSelect={onDistrictSelect}
        />
      </QueryClientProvider>,
    );
  };

  it('sorts districts by count, filters dynamically by crime type (Firibgarlik / O‘g‘rilik / Boshqa), and calls onDistrictSelect', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    renderMap(onSelect);

    // Wait for GeoJSON fetch and district list render
    await waitFor(() => {
      expect(screen.getByText('Qarshi sh.')).toBeInTheDocument();
      expect(screen.getByText("G'uzor t.")).toBeInTheDocument();
    });

    // Bottom crime-type bar shows aggregate counts: Barchasi 27, Firibgarlik 12, O‘g‘rilik 12, Boshqa 3
    expect(screen.getByRole('button', { name: /Barchasi\s*27/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Firibgarlik\s*12/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /O‘g‘rilik\s*12/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Boshqa\s*3/ })).toBeInTheDocument();

    // Initially Qarshi sh. (16) comes before G'uzor t. (11)
    const getOrder = () => {
      const qarshiBtn = screen.getByText('Qarshi sh.').closest('button')!;
      const guzorBtn = screen.getByText("G'uzor t.").closest('button')!;
      return qarshiBtn.compareDocumentPosition(guzorBtn) & Node.DOCUMENT_POSITION_FOLLOWING
        ? ['Qarshi sh.', "G'uzor t."]
        : ["G'uzor t.", 'Qarshi sh.'];
    };
    expect(getOrder()).toEqual(['Qarshi sh.', "G'uzor t."]);

    // Click O‘g‘rilik -> G'uzor t. (8) overtakes Qarshi sh. (4)!
    await user.click(screen.getByRole('button', { name: /O‘g‘rilik/ }));
    expect(getOrder()).toEqual(["G'uzor t.", 'Qarshi sh.']);
    expect(screen.getByText("G'uzor t.").closest('button')).toHaveTextContent('8');
    expect(screen.getByText('Qarshi sh.').closest('button')).toHaveTextContent('4');

    // Click O‘g‘rilik again -> toggles back to Barchasi
    await user.click(screen.getByRole('button', { name: /O‘g‘rilik/ }));
    expect(getOrder()).toEqual(['Qarshi sh.', "G'uzor t."]);

    // Click Qarshi sh. -> notifies parent via onDistrictSelect
    await user.click(screen.getByText('Qarshi sh.').closest('button')!);
    expect(onSelect).toHaveBeenCalledWith('Qarshi sh.');
  });

  it('toggles collapsible districts panel via localStorage and destroys Yandex Map asynchronously on unmount', async () => {
    const user = userEvent.setup();
    const { unmount } = renderMap();

    await waitFor(() => {
      expect(screen.getByText('Qarshi sh.')).toBeInTheDocument();
    });

    // Close left districts list
    const closeBtn = screen.getByTitle(/Tumanlar ro‘yxatini yopish|yopish/i);
    await user.click(closeBtn);
    expect(screen.getByRole('button', { name: /Tumanlar/i })).toBeInTheDocument();

    // Reopen districts list
    await user.click(screen.getByRole('button', { name: /Tumanlar/i }));
    expect(screen.getByText('Qarshi sh.')).toBeInTheDocument();

    // Unmount: AGENTS.md §2B.5 requires async setTimeout(..., 0) destroy instead of blocking unmount
    unmount();
    expect(destroySpy).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(destroySpy).toHaveBeenCalledTimes(1);
    });
  });
});
