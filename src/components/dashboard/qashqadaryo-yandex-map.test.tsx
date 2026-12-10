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
  let createdPlacemarks: Array<{
    coords: [number, number];
    properties: Record<string, unknown>;
    options: Record<string, unknown>;
    handlers: Record<
      string,
      Array<(e: { preventDefault: () => void; stopPropagation?: () => void }) => void>
    >;
  }>;

  beforeEach(() => {
    destroySpy = vi.fn();
    createdPlacemarks = [];

    class MockGeoObject {
      handlers: Record<
        string,
        Array<(e: { preventDefault: () => void; stopPropagation?: () => void }) => void>
      > = {};
      events = {
        add: vi.fn(
          (
            event: string,
            cb: (e: { preventDefault: () => void; stopPropagation?: () => void }) => void,
          ) => {
            if (!this.handlers[event]) this.handlers[event] = [];
            this.handlers[event].push(cb);
          },
        ),
      };
      options = { set: vi.fn() };
      geometry = { getCoordinates: () => [38.86, 65.79] as [number, number] };
    }

    class MockPlacemark extends MockGeoObject {
      constructor(
        coords: [number, number],
        properties: Record<string, unknown> = {},
        options: Record<string, unknown> = {},
      ) {
        super();
        createdPlacemarks.push({ coords, properties, options, handlers: this.handlers });
      }
    }

    class MockMap {
      setBounds = vi.fn();
      setCenter = vi.fn();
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
      Placemark: MockPlacemark as never,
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

  it('expands selected district as accordion showing mahallas, shows fabula in title, hides status, and navigates only on double click', async () => {
    const user = userEvent.setup();
    const onNavigateItem = vi.fn();
    const loadNeighborhoodItems = vi.fn().mockResolvedValue([
      {
        id: 'app-1',
        number: 'AR-2026-001',
        title: 'Alimov Sardor',
        fabula: 'Telegram orqali soxta havola yuborib 5 mln so‘m yechib olingan',
        crimeArticle: 'Firibgarlik',
        amount: 5_000_000,
        date: '2026-12-08T10:00:00.000Z',
        statusName: 'Yangi (Qabul qilindi)',
        statusColor: 'blue',
        href: '/applications/app-1',
      },
    ]);

    const neighborhoodsData = [
      {
        id: 'mahalla-1',
        name: 'Navo MFY',
        district_id: 'dist-qarshi',
        district_name: 'Qarshi sh.',
        count: 5,
        totalLoss: 5_000_000,
        crimeBreakdown: { fraud: 4, theft: 1, other: 0 },
        crimeLoss: { fraud: 4_000_000, theft: 1_000_000, other: 0 },
      },
      {
        id: 'mahalla-2',
        name: 'Mustaqillik MFY',
        district_id: 'dist-qarshi',
        district_name: 'Qarshi sh.',
        count: 0,
        totalLoss: 0,
        crimeBreakdown: { fraud: 0, theft: 0, other: 0 },
        crimeLoss: { fraud: 0, theft: 0, other: 0 },
      },
      {
        id: 'mahalla-3',
        name: 'Guzor Markaz MFY',
        district_id: 'dist-guzor',
        district_name: "G'uzor t.",
        count: 3,
        totalLoss: 2_000_000,
        crimeBreakdown: { fraud: 1, theft: 2, other: 0 },
        crimeLoss: { fraud: 500_000, theft: 1_500_000, other: 0 },
      },
    ];

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <QashqadaryoYandexMap
          districtsData={districtsData}
          neighborhoodsData={neighborhoodsData}
          entityLabel="Arizalar"
          onNavigateItem={onNavigateItem}
          loadNeighborhoodItems={loadNeighborhoodItems}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Qarshi sh.')).toBeInTheDocument();
    });

    // Initially no mahallas are rendered (collapsed accordion)
    expect(screen.queryByText('Navo MFY')).not.toBeInTheDocument();
    expect(loadNeighborhoodItems).not.toHaveBeenCalled();

    // Click Qarshi sh. -> opens district accordion, shows only mahallas with count > 0 in Qarshi sh.
    await user.click(screen.getByText('Qarshi sh.').closest('button')!);
    expect(screen.getByText('Navo MFY')).toBeInTheDocument();
    expect(screen.queryByText('Mustaqillik MFY')).not.toBeInTheDocument();
    expect(screen.queryByText('Guzor Markaz MFY')).not.toBeInTheDocument();
    expect(loadNeighborhoodItems).not.toHaveBeenCalled();

    // Hovering Navo MFY updates top summary card damage (8.0 mln -> 5.0 mln UZS) & count (16 ta -> 5 ta)
    const navoBtn = screen.getByText('Navo MFY').closest('button')!;
    expect(screen.getByText(/8\.0 mln UZS/i)).toBeInTheDocument();
    await user.hover(navoBtn);
    expect(screen.getByText(/5\.0 mln UZS/i)).toBeInTheDocument();
    expect(screen.getByText('5 ta')).toBeInTheDocument();

    // Unhovering Navo MFY restores Qarshi sh. totals (8.0 mln UZS)
    await user.unhover(navoBtn);
    expect(screen.getByText(/8\.0 mln UZS/i)).toBeInTheDocument();

    // Click Navo MFY -> opens mahalla accordion and fetches applications lazily
    await user.click(navoBtn);
    await waitFor(() => {
      expect(loadNeighborhoodItems).toHaveBeenCalledWith('mahalla-1', 'all');
      expect(screen.getByText('AR-2026-001')).toBeInTheDocument();
      expect(screen.getByText('Alimov Sardor')).toBeInTheDocument();
    });

    // Hover title shows fabula, status is hidden, crime category is visible
    const appCard = screen.getByText('AR-2026-001').closest('[data-nav-to]')!;
    expect(appCard).toHaveAttribute(
      'title',
      'Telegram orqali soxta havola yuborib 5 mln so‘m yechib olingan',
    );
    expect(screen.queryByText('Yangi (Qabul qilindi)')).not.toBeInTheDocument();
    expect(appCard).toHaveTextContent('Firibgarlik');

    // Single click must NOT navigate (prevents accidental clicks)
    await user.click(appCard);
    expect(onNavigateItem).not.toHaveBeenCalled();

    // Double click navigates to detail page
    await user.dblClick(appCard);
    expect(onNavigateItem).toHaveBeenCalledWith('/applications/app-1');
  });

  it('renders custom period filter toolbar inside map only when fullscreen is active', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <QashqadaryoYandexMap
          districtsData={districtsData}
          entityLabel="Arizalar"
          renderFullscreenFilter={() => <div>FS_PERIOD_FILTER</div>}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Qarshi sh.')).toBeInTheDocument();
    });

    // Not visible in normal mode
    expect(screen.queryByText('FS_PERIOD_FILTER')).not.toBeInTheDocument();

    // Toggle fullscreen -> filter appears inside map toolbar
    await user.click(screen.getByTitle(/To'liq ekranga/i));
    expect(await screen.findByText('FS_PERIOD_FILTER')).toBeInTheDocument();

    // Toggle exit fullscreen -> filter hides again
    await user.click(screen.getByTitle('Kichraytirish'));
    expect(screen.queryByText('FS_PERIOD_FILTER')).not.toBeInTheDocument();
  });

  it('renders a record pin with wrapped fabula hint and opens on double click even when mahalla has only 1 record', async () => {
    const user = userEvent.setup();
    const onNavigateItem = vi.fn();
    const longFabula =
      'Noma’lum shaxs o‘zganing mulkini aldash yo‘li bilan qo‘lga kiritish maqsadida telegram ijtimoiy tarmog‘i orqali soxta havola yuborib mablag‘ni yechib olgan';
    const loadNeighborhoodItems = vi.fn().mockResolvedValue([
      {
        id: 'case-single-1',
        number: 'ID1153748',
        title: 'Nuraliyev Azamat',
        fabula: longFabula,
        crimeArticle: 'Firibgarlik',
        amount: 5_000_000,
        date: '2026-12-08T10:00:00.000Z',
        statusName: 'Tergovda',
        statusColor: '#f59e0b',
        href: '/criminal-cases/case-single-1',
      },
    ]);

    const neighborhoodsData = [
      {
        id: 'mahalla-single',
        name: 'Gulshan MFY',
        district_id: 'dist-qarshi',
        district_name: 'Qarshi sh.',
        latitude: 38.86,
        longitude: 65.79,
        count: 1,
        totalLoss: 5_000_000,
        crimeBreakdown: { fraud: 1, theft: 0, other: 0 },
        crimeLoss: { fraud: 5_000_000, theft: 0, other: 0 },
      },
    ];

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <QashqadaryoYandexMap
          districtsData={districtsData}
          neighborhoodsData={neighborhoodsData}
          entityLabel="Qo‘zg‘atilgan jinoyatlar"
          mapLayer="criminal_cases"
          onNavigateItem={onNavigateItem}
          loadNeighborhoodItems={loadNeighborhoodItems}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Qarshi sh.')).toBeInTheDocument();
    });

    await user.click(screen.getByText('Qarshi sh.').closest('button')!);
    const gulshanBtn = await screen.findByText('Gulshan MFY');
    await user.click(gulshanBtn.closest('button')!);

    await waitFor(() => {
      const recordPin = createdPlacemarks.find((pm) =>
        String(pm.properties.hintContent ?? '').includes('ID1153748'),
      );
      expect(recordPin).toBeDefined();
      const hintHtml = String(recordPin?.properties.hintContent ?? '');
      expect(hintHtml).toContain('width:max-content');
      expect(hintHtml).toContain('max-width:260px');
      expect(hintHtml).toContain('white-space:normal');
      expect(hintHtml).not.toContain('overflow-wrap:anywhere');
      expect(hintHtml).toContain('Noma’lum shaxs');
      expect(hintHtml).toContain('2 marta bosib ochish');
      expect(recordPin?.options.hintFitPane).toBe(true);
    });

    const recordPin = createdPlacemarks.find((pm) =>
      String(pm.properties.hintContent ?? '').includes('ID1153748'),
    )!;
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    recordPin.handlers.dblclick?.forEach((cb) => cb({ preventDefault, stopPropagation }));

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(onNavigateItem).toHaveBeenCalledWith('/criminal-cases/case-single-1');
  });
});
