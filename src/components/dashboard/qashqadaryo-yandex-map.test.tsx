import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { crimeMethodsActiveQueryOptions } from '@/lib/reference-queries';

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
    removed: boolean;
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
      propsData: Record<string, unknown> = {};
      trackedEntry?: { removed: boolean };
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
      properties = {
        get: vi.fn((key: string) => this.propsData[key]),
        set: vi.fn((keyOrProps: string | Record<string, unknown>, value?: unknown) => {
          if (typeof keyOrProps === 'string') {
            this.propsData[keyOrProps] = value;
          } else {
            Object.assign(this.propsData, keyOrProps);
          }
        }),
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
        this.propsData = properties;
        const entry = {
          coords,
          properties,
          options,
          removed: false,
          handlers: this.handlers,
        };
        this.trackedEntry = entry;
        createdPlacemarks.push(entry);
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
      geoObjects = {
        add: vi.fn(),
        remove: vi.fn((obj: MockGeoObject) => {
          if (obj?.trackedEntry) {
            obj.trackedEntry.removed = true;
          }
        }),
      };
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

  const renderMap = (onDistrictSelect = vi.fn(), unassignedCount?: number) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <QashqadaryoYandexMap
          districtsData={districtsData}
          entityLabel="Arizalar"
          unassignedCount={unassignedCount}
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

    // Click O‘g‘rilik -> G'uzor t. (8) overtakes Qarshi sh. (4), and the methods menu opens
    await user.click(screen.getByRole('button', { name: /O‘g‘rilik/ }));
    expect(getOrder()).toEqual(["G'uzor t.", 'Qarshi sh.']);
    expect(screen.getByRole('menu', { name: /O‘g‘rilik usullari/ })).toBeInTheDocument();
    expect(screen.getByText("G'uzor t.").closest('button')).toHaveTextContent('8');
    expect(screen.getByText('Qarshi sh.').closest('button')).toHaveTextContent('4');

    // Faol toifani qayta bosish faqat usullar menyusini yopadi (toifa filtri saqlanadi)
    await user.click(screen.getByRole('button', { name: /O‘g‘rilik/ }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(getOrder()).toEqual(["G'uzor t.", 'Qarshi sh.']);

    // Barchasi -> filtr va menyu yopiladi, tartib tiklanadi
    await user.click(screen.getByRole('button', { name: /Barchasi/ }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(getOrder()).toEqual(['Qarshi sh.', "G'uzor t."]);

    // Click Qarshi sh. -> notifies parent via onDistrictSelect
    await user.click(screen.getByText('Qarshi sh.').closest('button')!);
    expect(onSelect).toHaveBeenCalledWith('Qarshi sh.');
  });

  it('shows the "Hudud ko‘rsatilmagan" count in the province overview only when it is > 0', async () => {
    const { unmount } = renderMap(vi.fn(), 4);
    await waitFor(() => expect(screen.getByText('Qarshi sh.')).toBeInTheDocument());
    expect(screen.getByTestId('unassigned-count')).toHaveTextContent('Hudud ko‘rsatilmagan');
    expect(screen.getByTestId('unassigned-count')).toHaveTextContent('4 ta');
    unmount();

    renderMap(vi.fn(), 0);
    await waitFor(() => expect(screen.getByText('Qarshi sh.')).toBeInTheDocument());
    expect(screen.queryByTestId('unassigned-count')).not.toBeInTheDocument();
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
      expect(loadNeighborhoodItems).toHaveBeenCalledWith('mahalla-1', 'all', null);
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

  it('shows fabula on hover without clicking when mahalla has 1 record, but requires clicking when mahalla has 2+ records', async () => {
    const user = userEvent.setup();
    const onNavigateItem = vi.fn();
    const loadNeighborhoodItems = vi.fn().mockImplementation(async (neighborhoodId: string) => {
      if (neighborhoodId === 'mahalla-one') {
        return [
          {
            id: 'app-single-1',
            number: 'M0110233/2026-6435',
            title: 'Ibragimov Akmal Raxmonberdiyevich',
            fabula: "agro bank plastik kartasidan pul yo'qolib qolgani xxb",
            crimeArticle: '168-modda',
            amount: 4_600_000,
            date: '2026-12-08T10:00:00.000Z',
            statusName: 'Yangi',
            statusColor: '#2563eb',
            href: '/applications/app-single-1',
          },
        ];
      }
      return [
        {
          id: 'app-multi-1',
          number: 'M0110233/2026-7001',
          title: 'Karimov Bobur',
          fabula: 'Birinchi ariza fabulasi',
          crimeArticle: '168-modda',
          amount: 1_000_000,
          date: '2026-12-08T10:00:00.000Z',
          statusName: 'Yangi',
          statusColor: '#2563eb',
          href: '/applications/app-multi-1',
        },
        {
          id: 'app-multi-2',
          number: 'M0110233/2026-7002',
          title: 'Toshmatov Alisher',
          fabula: 'Ikkinchi ariza fabulasi',
          crimeArticle: '169-modda',
          amount: 2_000_000,
          date: '2026-12-09T10:00:00.000Z',
          statusName: 'Jarayonda',
          statusColor: '#f59e0b',
          href: '/applications/app-multi-2',
        },
      ];
    });

    const neighborhoodsData = [
      {
        id: 'mahalla-one',
        name: 'Chandir MFY',
        district_id: 'dist-qarshi',
        district_name: 'Qarshi sh.',
        latitude: 38.86,
        longitude: 65.79,
        count: 1,
        totalLoss: 4_600_000,
        crimeBreakdown: { fraud: 1, theft: 0, other: 0 },
        crimeLoss: { fraud: 4_600_000, theft: 0, other: 0 },
      },
      {
        id: 'mahalla-two',
        name: 'Jeynov MFY',
        district_id: 'dist-qarshi',
        district_name: 'Qarshi sh.',
        latitude: 38.87,
        longitude: 65.8,
        count: 2,
        totalLoss: 3_000_000,
        crimeBreakdown: { fraud: 1, theft: 1, other: 0 },
        crimeLoss: { fraud: 1_000_000, theft: 2_000_000, other: 0 },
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
          mapLayer="applications"
          onNavigateItem={onNavigateItem}
          loadNeighborhoodItems={loadNeighborhoodItems}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Qarshi sh.')).toBeInTheDocument();
    });

    // Select Qarshi sh. -> mahalla badges are rendered without clicking any mahalla
    await user.click(screen.getByText('Qarshi sh.').closest('button')!);
    await screen.findByText('Chandir MFY');
    expect(loadNeighborhoodItems).not.toHaveBeenCalled();

    const getActivePlacemark = (substr: string) =>
      [...createdPlacemarks]
        .reverse()
        .find((pm) => !pm.removed && String(pm.properties.hintContent ?? '').includes(substr));

    const chandirPin = getActivePlacemark('Chandir MFY')!;
    const jeynovPin = getActivePlacemark('Jeynov MFY')!;
    expect(chandirPin).toBeDefined();
    expect(jeynovPin).toBeDefined();
    expect(chandirPin.options.hintFitPane).toBe(true);

    // 1) Hover on 2-record mahalla (Jeynov MFY): must NOT fetch fabula; keeps summary hint
    act(() => {
      jeynovPin.handlers.mouseenter?.forEach((cb) => cb({ preventDefault: vi.fn() }));
    });
    expect(loadNeighborhoodItems).not.toHaveBeenCalled();
    expect(String(jeynovPin.properties.hintContent)).toContain('Jeynov MFY');
    expect(String(jeynovPin.properties.hintContent)).toContain('2 ta');
    expect(String(jeynovPin.properties.hintContent)).not.toContain('Birinchi ariza fabulasi');

    // 2) Hover on 1-record mahalla (Chandir MFY) WITHOUT clicking: loads & shows fabula in hint
    act(() => {
      chandirPin.handlers.mouseenter?.forEach((cb) => cb({ preventDefault: vi.fn() }));
    });
    await waitFor(() => {
      const latestChandirPin = createdPlacemarks
        .filter((pm) => !pm.removed)
        .find((pm) => String(pm.properties.hintContent ?? '').includes('M0110233/2026-6435'));
      expect(latestChandirPin).toBeDefined();
      const hintHtml = String(latestChandirPin?.properties.hintContent ?? '');
      expect(hintHtml).toContain('M0110233/2026-6435');
      expect(hintHtml).toContain('Ibragimov Akmal Raxmonberdiyevich');
      expect(hintHtml).toContain('4.6 mln UZS');
      expect(hintHtml).toContain('agro bank plastik kartasidan');
      expect(hintHtml).toContain('2 marta bosib ochish');
    });
    expect(loadNeighborhoodItems).toHaveBeenCalledTimes(1);
    expect(loadNeighborhoodItems).toHaveBeenCalledWith('mahalla-one', 'all', null);

    const activeChandirPin = createdPlacemarks
      .filter((pm) => !pm.removed)
      .find((pm) => String(pm.properties.hintContent ?? '').includes('M0110233/2026-6435'))!;

    // Re-hovering Chandir MFY uses cache (no duplicate API call)
    act(() => {
      activeChandirPin.handlers.mouseleave?.forEach((cb) => cb({ preventDefault: vi.fn() }));
      activeChandirPin.handlers.mouseenter?.forEach((cb) => cb({ preventDefault: vi.fn() }));
    });
    expect(loadNeighborhoodItems).toHaveBeenCalledTimes(1);

    // Double-clicking unclicked 1-record mahalla opens detail directly
    const preventDefault = vi.fn();
    const stopPropagation = vi.fn();
    act(() => {
      activeChandirPin.handlers.dblclick?.forEach((cb) => cb({ preventDefault, stopPropagation }));
    });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(stopPropagation).toHaveBeenCalledTimes(1);
    expect(onNavigateItem).toHaveBeenCalledWith('/applications/app-single-1');

    // 3) Clicking 2-record mahalla (Jeynov MFY) opens it and splits into individual record pins
    const activeJeynovPin = getActivePlacemark('Jeynov MFY')!;
    act(() => {
      activeJeynovPin.handlers.click?.forEach((cb) => cb({ preventDefault: vi.fn() }));
    });
    await waitFor(() => {
      expect(loadNeighborhoodItems).toHaveBeenCalledWith('mahalla-two', 'all', null);
      const splitPin1 = getActivePlacemark('M0110233/2026-7001');
      const splitPin2 = getActivePlacemark('M0110233/2026-7002');
      expect(splitPin1).toBeDefined();
      expect(splitPin2).toBeDefined();
    });
  });
  it('groups crime methods by server categories and shows the method-filtered count on the active category', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(crimeMethodsActiveQueryOptions().queryKey, [
      {
        id: 'm-telegram',
        name: 'Telegram havola',
        group_name: 'Internet',
        crime_categories: ['fraud'],
      },
      { id: 'm-pos', name: 'POS terminal', group_name: 'Karta', crime_categories: ['theft'] },
    ]);

    // Usul bo'yicha filtrlangan statistika (server javobi): Qarshi 3 ta firibgarlik, G'uzor 1 ta
    const methodFiltered = [
      { ...districtsData[0], count: 3, crimeBreakdown: { fraud: 3, theft: 0, other: 0 } },
      { ...districtsData[1], count: 1, crimeBreakdown: { fraud: 1, theft: 0, other: 0 } },
    ];

    function Harness() {
      const [methodId, setMethodId] = useState<string | null>(null);
      return (
        <QashqadaryoYandexMap
          districtsData={methodId ? methodFiltered : districtsData}
          baseDistrictsData={districtsData}
          crimeMethodId={methodId}
          onCrimeMethodChange={setMethodId}
          entityLabel="Arizalar"
        />
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <Harness />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Qarshi sh.')).toBeInTheDocument();
    });

    // Firibgarlik menyusida faqat server "fraud" deb belgilagan usul ko'rinadi
    await user.click(screen.getByRole('button', { name: /Firibgarlik\s*12/ }));
    const menu = screen.getByRole('menu', { name: /Firibgarlik usullari/ });
    expect(menu).toHaveTextContent('Telegram havola');
    expect(menu).not.toHaveTextContent('POS terminal');

    // Usul tanlanganda badge xarita bilan bir xil manbadan: 3 + 1 = 4 (toifa jami 12 emas)
    await user.click(screen.getByRole('button', { name: /^Telegram havola/ }));
    const fraudBtn = screen.getByRole('button', { name: /Firibgarlik · Telegram havola/ });
    expect(fraudBtn).toHaveTextContent('4');
    expect(
      screen.getByTitle(/Telegram havola: 4 ta \(toifa bo‘yicha jami: 12 ta\)/),
    ).toBeInTheDocument();
  });
});
