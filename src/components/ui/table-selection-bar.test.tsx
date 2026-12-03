import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import {
  TableSelectAllBanner,
  useTableSelection,
  type UseTableSelectionOptions,
} from './table-selection-bar';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface MockRow {
  id: string;
  label: string;
}

function createSelectionHarness(
  initialItems: MockRow[],
  initialOptions?: UseTableSelectionOptions,
) {
  let latestState: ReturnType<typeof useTableSelection<MockRow>> | null = null;
  let currentItems = initialItems;
  let currentOptions = initialOptions;

  function Probe({ items, options }: { items: MockRow[]; options?: UseTableSelectionOptions }) {
    latestState = useTableSelection(items, options);
    return null;
  }

  const container = document.createElement('div');
  const root = createRoot(container);

  const rerender = (nextItems?: MockRow[], nextOptions?: UseTableSelectionOptions) => {
    if (nextItems !== undefined) currentItems = nextItems;
    if (nextOptions !== undefined) currentOptions = nextOptions;
    act(() => {
      root.render(<Probe items={currentItems} options={currentOptions} />);
    });
  };

  rerender(initialItems, initialOptions);

  return {
    get state() {
      return latestState!;
    },
    rerender,
    unmount: () => {
      act(() => {
        root.unmount();
      });
    },
  };
}

describe('useTableSelection & TableSelectAllBanner (cross-page bulk selection)', () => {
  it('retains selected IDs and cached items across pagination when persistAcrossPages=true', () => {
    const page1: MockRow[] = [
      { id: 'r1', label: 'Ariza 1' },
      { id: 'r2', label: 'Ariza 2' },
    ];
    const page2: MockRow[] = [
      { id: 'r3', label: 'Ariza 3' },
      { id: 'r4', label: 'Ariza 4' },
    ];

    const harness = createSelectionHarness(page1, {
      persistAcrossPages: true,
      totalFilteredCount: 40,
      maxBulkLimit: 500,
    });

    // Select all on Page 1
    act(() => {
      harness.state.toggleAll();
    });
    expect(harness.state.selectedIds).toEqual(['r1', 'r2']);
    expect(harness.state.allSelected).toBe(true);
    expect(harness.state.canSelectAllFiltered).toBe(true);

    // Navigate to Page 2 -> Page 1 selections remain intact!
    harness.rerender(page2);
    expect(harness.state.selectedIds).toEqual(['r1', 'r2']);
    expect(harness.state.allSelected).toBe(false);

    // Select one row on Page 2 -> total 3 rows across both pages
    act(() => {
      harness.state.toggleOne('r3');
    });
    expect(harness.state.selectedIds).toEqual(['r1', 'r2', 'r3']);
    expect(harness.state.selectedItems.map((i) => i.label)).toEqual([
      'Ariza 1',
      'Ariza 2',
      'Ariza 3',
    ]);
    expect(harness.state.effectiveSelectedCount).toBe(3);

    harness.unmount();
  });

  it('activates all_filtered mode capped at maxBulkLimit and resets cleanly on clearSelection', () => {
    const page1: MockRow[] = [
      { id: 'r1', label: 'Jinoyat 1' },
      { id: 'r2', label: 'Jinoyat 2' },
    ];

    const harness = createSelectionHarness(page1, {
      persistAcrossPages: true,
      totalFilteredCount: 720,
      maxBulkLimit: 500,
    });

    act(() => {
      harness.state.toggleAll();
    });
    expect(harness.state.canSelectAllFiltered).toBe(true);

    act(() => {
      harness.state.selectAllFiltered();
    });

    expect(harness.state.selectionScope).toBe('all_filtered');
    expect(harness.state.effectiveCount).toBe(500);
    expect(harness.state.effectiveSelectedCount).toBe(500);
    expect(harness.state.singleSelected).toBeNull();
    expect(harness.state.isSelected('unseen-row-id')).toBe(true);

    act(() => {
      harness.state.clearSelection();
    });

    expect(harness.state.selectionScope).toBe('ids');
    expect(harness.state.selectedIds).toEqual([]);
    expect(harness.state.effectiveCount).toBe(0);

    harness.unmount();
  });

  it('renders TableSelectAllBanner prompt and triggers onSelectAllFiltered / onClear callbacks', () => {
    const onSelectAll = vi.fn();
    const onClear = vi.fn();
    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(
        <TableSelectAllBanner
          pageCount={25}
          selectedCount={25}
          totalFilteredCount={120}
          maxBulkLimit={500}
          selectionScope="ids"
          canSelectAllFiltered={true}
          entityPluralLabel="ariza"
          onSelectAllFiltered={onSelectAll}
          onClear={onClear}
        />,
      );
    });

    expect(container.textContent).toContain('25 ta');
    expect(container.textContent).toContain('120 ta arizani tanlash');

    const buttons = container.querySelectorAll('button');
    expect(buttons.length).toBe(2);
    act(() => {
      buttons[0].click();
    });
    expect(onSelectAll).toHaveBeenCalledTimes(1);

    act(() => {
      root.render(
        <TableSelectAllBanner
          pageCount={25}
          selectedCount={25}
          totalFilteredCount={650}
          maxBulkLimit={500}
          selectionScope="all_filtered"
          entityPluralLabel="ariza"
          onSelectAllFiltered={onSelectAll}
          onClear={onClear}
        />,
      );
    });

    expect(container.textContent).toContain('500 ta');
    expect(container.textContent).toContain('650 tadan dastlabki 500 tasi');

    const clearBtn = container.querySelector('button')!;
    act(() => {
      clearBtn.click();
    });
    expect(onClear).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
  });
});
