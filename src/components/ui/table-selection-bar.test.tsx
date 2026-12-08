import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import {
  TableActionSelect,
  TableSelectAllBanner,
  useTableSelection,
  type UseTableSelectionOptions,
} from './table-selection-bar';
import { parseRowColorDigitKey, type TableShortcutItem } from './table-shortcuts.utils';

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

describe('useTableSelection & TableSelectAllBanner (cross-page & Gmail-style excludedIds)', () => {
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

    act(() => {
      harness.state.toggleAll();
    });
    expect(harness.state.selectedIds).toEqual(['r1', 'r2']);
    expect(harness.state.allSelected).toBe(true);
    expect(harness.state.canSelectAllFiltered).toBe(true);
    expect(harness.state.getBulkPayload({ district_id: 'd1' })).toEqual({
      mode: 'ids',
      ids: ['r1', 'r2'],
    });

    // Navigate to Page 2 -> Page 1 selections remain intact
    harness.rerender(page2);
    expect(harness.state.selectedIds).toEqual(['r1', 'r2']);
    expect(harness.state.allSelected).toBe(false);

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

  it('supports unlimited all_filtered mode with Gmail-style excludedIds and infinite-scroll additions', () => {
    const batch1: MockRow[] = [
      { id: 'r1', label: 'Jinoyat 1' },
      { id: 'r2', label: 'Jinoyat 2' },
    ];

    const harness = createSelectionHarness(batch1, {
      persistAcrossPages: true,
      totalFilteredCount: 5319,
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
    expect(harness.state.effectiveCount).toBe(5319);
    expect(harness.state.excludedIds).toEqual([]);
    expect(harness.state.singleSelected).toBeNull();
    expect(harness.state.isSelected('unseen-row-id')).toBe(true);

    // Unchecking one row excludes it without dropping all_filtered mode
    act(() => {
      harness.state.toggleOne('r2');
    });
    expect(harness.state.selectionScope).toBe('all_filtered');
    expect(harness.state.excludedIds).toEqual(['r2']);
    expect(harness.state.effectiveCount).toBe(5318);
    expect(harness.state.isSelected('r1')).toBe(true);
    expect(harness.state.isSelected('r2')).toBe(false);
    expect(harness.state.allSelected).toBe(false);
    expect(harness.state.someSelected).toBe(true);

    // Infinite scroll appends r3 -> r3 is automatically checked
    harness.rerender([...batch1, { id: 'r3', label: 'Jinoyat 3' }]);
    expect(harness.state.isSelected('r3')).toBe(true);
    expect(harness.state.isSelected('r2')).toBe(false);
    expect(harness.state.getBulkPayload({ is_solved: 'false' })).toEqual({
      mode: 'filter',
      filters: { is_solved: 'false' },
      excluded_ids: ['r2'],
    });

    // Clear selection resets everything
    act(() => {
      harness.state.clearSelection();
    });
    expect(harness.state.selectionScope).toBe('ids');
    expect(harness.state.selectedIds).toEqual([]);
    expect(harness.state.excludedIds).toEqual([]);
    expect(harness.state.effectiveCount).toBe(0);

    harness.unmount();
  });

  it('renders TableSelectAllBanner with full filtered count and excluded count', () => {
    const onSelectAll = vi.fn();
    const onClear = vi.fn();
    const container = document.createElement('div');
    const root = createRoot(container);

    act(() => {
      root.render(
        <TableSelectAllBanner
          pageCount={100}
          selectedCount={100}
          totalFilteredCount={5319}
          selectionScope="ids"
          canSelectAllFiltered={true}
          entityPluralLabel="jinoyat ishi"
          onSelectAllFiltered={onSelectAll}
          onClear={onClear}
        />,
      );
    });

    expect(container.textContent).toContain('100 ta');
    expect(container.textContent).toContain('5,319');

    const buttons = container.querySelectorAll('button');
    expect(buttons.length).toBe(2);
    act(() => {
      buttons[0].click();
    });
    expect(onSelectAll).toHaveBeenCalledTimes(1);

    act(() => {
      root.render(
        <TableSelectAllBanner
          pageCount={100}
          selectedCount={5317}
          excludedCount={2}
          totalFilteredCount={5319}
          selectionScope="all_filtered"
          entityPluralLabel="jinoyat ishi"
          onSelectAllFiltered={onSelectAll}
          onClear={onClear}
        />,
      );
    });

    expect(container.textContent).toContain('5,317 ta');
    expect(container.textContent).toContain('2 tasi chiqarib tashlandi');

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

describe('TableActionSelect keyboard shortcuts', () => {
  it('triggers F2, Enter, layout-independent KeyW (Cyrillic), Digit/Numpad colors, Delete and Escape', () => {
    const onClear = vi.fn();
    const onView = vi.fn();
    const onEdit = vi.fn();
    const onWord = vi.fn();
    const onColor1 = vi.fn();
    const onColorClear = vi.fn();
    const onDelete = vi.fn();

    const shortcuts: TableShortcutItem[] = [
      { code: 'Enter', action: onView },
      { code: 'F2', action: onEdit },
      { code: 'KeyW', action: onWord },
      { code: 'Digit1', action: onColor1 },
      { code: 'Digit0', action: onColorClear },
      { code: 'Delete', action: onDelete },
    ];

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <TableActionSelect
          selectedCount={1}
          singleLabel="№ 101"
          onClear={onClear}
          shortcuts={shortcuts}
        >
          <div>Actions</div>
        </TableActionSelect>,
      );
    });

    // F2 -> edit
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', code: 'F2', bubbles: true }));
    });
    expect(onEdit).toHaveBeenCalledTimes(1);

    // Enter -> view
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }),
      );
    });
    expect(onView).toHaveBeenCalledTimes(1);

    // Russian layout 'ц' on physical KeyW -> triggers KeyW
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ц', code: 'KeyW', bubbles: true }));
    });
    expect(onWord).toHaveBeenCalledTimes(1);

    // Numpad1 -> Digit1 color shortcut
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', code: 'Numpad1', bubbles: true }),
      );
    });
    expect(onColor1).toHaveBeenCalledTimes(1);

    // Digit0 -> clear color
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: '0', code: 'Digit0', bubbles: true }),
      );
    });
    expect(onColorClear).toHaveBeenCalledTimes(1);

    // Delete -> delete
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Delete', code: 'Delete', bubbles: true }),
      );
    });
    expect(onDelete).toHaveBeenCalledTimes(1);

    // Ctrl+W should NOT trigger KeyW
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', ctrlKey: true, bubbles: true }),
      );
    });
    expect(onWord).toHaveBeenCalledTimes(1);

    // Escape -> clear selection
    act(() => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
      );
    });
    expect(onClear).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('ignores shortcuts while typing in an input or when a modal dialog is open', () => {
    const onClear = vi.fn();
    const onEdit = vi.fn();
    const onView = vi.fn();

    const container = document.createElement('div');
    document.body.appendChild(container);
    const input = document.createElement('input');
    input.type = 'text';
    document.body.appendChild(input);

    const root = createRoot(container);
    act(() => {
      root.render(
        <TableActionSelect
          selectedCount={1}
          onClear={onClear}
          shortcuts={[
            { code: 'F2', action: onEdit },
            { code: 'Enter', action: onView },
          ]}
        >
          <div>Actions</div>
        </TableActionSelect>,
      );
    });

    // Focused text input blocks shortcuts
    input.focus();
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', code: 'F2', bubbles: true }));
    });
    expect(onEdit).not.toHaveBeenCalled();
    input.blur();

    // Open modal dialog blocks shortcuts and Escape
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', code: 'F2', bubbles: true }));
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }),
      );
    });
    expect(onEdit).not.toHaveBeenCalled();
    expect(onClear).not.toHaveBeenCalled();

    dialog.remove();

    // Unrelated focused button outside table blocks Enter, but allows F2
    const externalBtn = document.createElement('button');
    document.body.appendChild(externalBtn);
    externalBtn.focus();
    act(() => {
      externalBtn.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }),
      );
      externalBtn.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'F2', code: 'F2', bubbles: true }),
      );
    });
    expect(onView).not.toHaveBeenCalled();
    expect(onEdit).toHaveBeenCalledTimes(1);

    externalBtn.remove();
    input.remove();
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('parses Digit1-9, Numpad1-9 and Digit0/Numpad0 for row colors', () => {
    expect(parseRowColorDigitKey({ code: 'Digit1', key: '1' })).toBe(0);
    expect(parseRowColorDigitKey({ code: 'Numpad6', key: '6' })).toBe(5);
    expect(parseRowColorDigitKey({ code: 'Digit0', key: '0' })).toBe(-1);
    expect(parseRowColorDigitKey({ code: 'Numpad0', key: '0' })).toBe(-1);
    expect(parseRowColorDigitKey({ code: 'KeyA', key: 'a' })).toBeNull();
  });
});
