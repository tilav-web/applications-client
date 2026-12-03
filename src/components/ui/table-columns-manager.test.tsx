import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type TableFilterDef, TableFiltersManager, useTableFilters } from './table-columns-manager';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_FILTERS: readonly TableFilterDef[] = [
  { id: 'application_number', label: 'Ariza raqami', defaultVisible: true },
  { id: 'citizen_name', label: 'Arizachi F.I.SH', defaultVisible: true },
  {
    id: 'date_range',
    label: 'Sana oralig‘i',
    hint: 'Juft: Sanadan + Sanagacha',
    defaultVisible: true,
  },
  { id: 'row_color', label: 'Qator rangi', defaultVisible: false },
];

describe('useTableFilters & TableFiltersManager', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('persists filter visibility, arrow move, and drag-and-drop reorderFilter in localStorage', () => {
    let state: ReturnType<typeof useTableFilters<TableFilterDef>> | null = null;
    function Probe() {
      state = useTableFilters('applications-test', SAMPLE_FILTERS);
      return null;
    }

    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(<Probe />);
    });

    expect(state!.visibleFilters.map((f) => f.id)).toEqual([
      'application_number',
      'citizen_name',
      'date_range',
    ]);
    expect(state!.isCustomized).toBe(false);

    // Enable row_color and drag it before citizen_name
    act(() => {
      state!.toggleFilter('row_color');
    });
    act(() => {
      state!.reorderFilter('row_color', 'citizen_name');
    });

    expect(state!.visibleFilters.map((f) => f.id)).toEqual([
      'application_number',
      'row_color',
      'citizen_name',
      'date_range',
    ]);
    expect(state!.isCustomized).toBe(true);

    // Verify localStorage persistence on re-mount
    act(() => {
      root.unmount();
    });
    const root2 = createRoot(container);
    act(() => {
      root2.render(<Probe />);
    });
    expect(state!.visibleFilters.map((f) => f.id)).toEqual([
      'application_number',
      'row_color',
      'citizen_name',
      'date_range',
    ]);

    act(() => {
      state!.resetDefaults();
    });
    expect(state!.visibleFilters.map((f) => f.id)).toEqual([
      'application_number',
      'citizen_name',
      'date_range',
    ]);
    expect(state!.isCustomized).toBe(false);

    act(() => {
      root2.unmount();
    });
  });

  it('migrates legacy date_from/date_to filter IDs into paired date_range without duplicates', () => {
    localStorage.setItem(
      'uvd_table_filters:applications-migrated',
      JSON.stringify({
        visibleIds: ['date_from', 'date_to', 'application_number'],
        order: ['date_from', 'date_to', 'application_number', 'citizen_name', 'row_color'],
      }),
    );

    let state: ReturnType<typeof useTableFilters<TableFilterDef>> | null = null;
    function Probe() {
      state = useTableFilters('applications-migrated', SAMPLE_FILTERS, {
        legacyIdMap: { date_from: 'date_range', date_to: 'date_range' },
      });
      return null;
    }

    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => {
      root.render(<Probe />);
    });

    expect(state!.visibleFilters.map((f) => f.id)).toEqual(['date_range', 'application_number']);

    act(() => {
      root.unmount();
    });
  });

  it('renders paired filter hints, position numbers (#1, #2), and opens drag-capable popover', () => {
    const onToggle = vi.fn();
    const onReorder = vi.fn();
    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(
        <TableFiltersManager
          orderedFilters={SAMPLE_FILTERS}
          visibleSet={new Set(['application_number', 'date_range'])}
          isCustomized={false}
          onToggle={onToggle}
          onMove={vi.fn()}
          onReorder={onReorder}
          onShowAll={vi.fn()}
          onReset={vi.fn()}
        />,
      );
    });

    expect(container.textContent).toContain('Filtrlar');
    expect(container.textContent).toContain('2/4');

    const trigger = container.querySelector('button')!;
    act(() => {
      trigger.click();
    });

    expect(container.textContent).toContain('Qidiruv filtrlari');
    expect(container.textContent).toContain('Juft: Sanadan + Sanagacha');
    expect(container.textContent).toContain('#1');
    expect(container.textContent).toContain('#2');

    act(() => {
      root.unmount();
    });
  });
});
