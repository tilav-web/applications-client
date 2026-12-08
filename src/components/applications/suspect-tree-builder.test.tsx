import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SuspectFieldItem } from '@/types/models';

import { hasSuspectItemContent, sanitizeSuspectTree } from './suspect-tree.utils';
import { SuspectTreeBuilder } from './suspect-tree-builder';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/lib/api', () => ({
  suspectFieldConfigsApi: {
    getAllActive: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/components/intelligence/live-radar-badge', () => ({
  LiveRadarBadge: () => null,
}));

function setNativeInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function setNativeSelectValue(select: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  setter?.call(select, value);
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('SuspectTreeBuilder', () => {
  let container: HTMLDivElement | null = null;
  let root: ReturnType<typeof createRoot> | null = null;

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
    }
    container?.remove();
    container = null;
    root = null;
  });

  function mountControlled(initial: SuspectFieldItem[] = []) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const onChangeSpy = vi.fn();

    function Wrapper() {
      const [items, setItems] = useState<SuspectFieldItem[]>(initial);
      return (
        <QueryClientProvider client={queryClient}>
          <SuspectTreeBuilder
            value={items}
            onChange={(next) => {
              onChangeSpy(next);
              setItems(next);
            }}
          />
        </QueryClientProvider>
      );
    }

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(<Wrapper />);
    });

    return { container, onChangeSpy };
  }

  it('renders 1 open input row by default even when value is empty', () => {
    const { container: host, onChangeSpy } = mountControlled([]);

    expect(host.querySelectorAll('select')).toHaveLength(1);
    expect(host.querySelectorAll('input[type="text"]')).toHaveLength(2);
    expect(host.textContent).toContain('Yangi qator qo‘shish');
    expect(host.textContent).not.toContain('Gumonlanuvchi maʼlumotini qo‘shish');
    expect(host.textContent).not.toContain('TA BELGI');
    expect(onChangeSpy).not.toHaveBeenCalled();
  });

  it('keeps the same input element focused when typing into the default row and preserves selected field', () => {
    const { container: host, onChangeSpy } = mountControlled([]);

    const select = host.querySelector('select') as HTMLSelectElement;
    act(() => {
      setNativeSelectValue(select, 'phone_number');
    });

    // Selecting a field type alone does not mark parent dirty
    expect(onChangeSpy).not.toHaveBeenCalled();

    const valueInput = host.querySelectorAll('input[type="text"]')[0] as HTMLInputElement;
    valueInput.focus();

    act(() => {
      setNativeInputValue(valueInput, '+998901234567');
    });

    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    const updatedItems = onChangeSpy.mock.calls[0][0] as SuspectFieldItem[];
    expect(updatedItems).toHaveLength(1);
    expect(updatedItems[0]).toMatchObject({
      field_key: 'phone_number',
      field_label: 'Telefon raqami',
      value: '+998901234567',
    });

    // DOM node stayed mounted (no focus loss)
    expect(host.querySelectorAll('input[type="text"]')[0]).toBe(valueInput);
    expect(host.textContent).toContain('1 TA BELGI');
  });

  it('adds a second row when clicking "+ Yangi qator qo‘shish" from the initial open row', () => {
    const { container: host, onChangeSpy } = mountControlled([]);

    const addBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Yangi qator qo‘shish'),
    );
    expect(addBtn).toBeTruthy();

    act(() => {
      addBtn?.click();
    });

    expect(onChangeSpy).toHaveBeenCalledTimes(1);
    expect(host.querySelectorAll('select')).toHaveLength(2);
  });

  it('clears the only filled row and keeps 1 empty row open when clicking trash', () => {
    const { container: host, onChangeSpy } = mountControlled([
      {
        id: 'row-1',
        field_key: 'telegram_username',
        field_label: 'Telegram Username',
        value: '@fraudster',
        note: '',
      },
    ]);

    const removeBtn = host.querySelector('button[title="Qatorni tozalash"]') as HTMLButtonElement;
    expect(removeBtn).toBeTruthy();
    expect(removeBtn.disabled).toBe(false);

    act(() => {
      removeBtn.click();
    });

    expect(onChangeSpy).toHaveBeenLastCalledWith([]);
    expect(host.querySelectorAll('select')).toHaveLength(1);
    expect((host.querySelectorAll('input[type="text"]')[0] as HTMLInputElement).value).toBe('');
  });

  it('keeps readOnly empty message unchanged when value is empty', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <QueryClientProvider client={queryClient}>
          <SuspectTreeBuilder value={[]} readOnly />
        </QueryClientProvider>,
      );
    });

    expect(container.textContent).toContain('Gumonlanuvchiga tegishli belgilar kiritilmagan');
    expect(container.querySelectorAll('input')).toHaveLength(0);
  });
});

describe('sanitizeSuspectTree & hasSuspectItemContent', () => {
  it('filters out blank rows while keeping rows with value, note, or legacy children', () => {
    const raw = [
      { id: '1', field_key: 'telegram_username', value: '   ', note: '' },
      { id: '2', field_key: 'telegram_username', value: '@suspect', note: '' },
      { id: '3', field_key: 'other_info', value: '', note: 'Qo‘shimcha izoh' },
      { id: '4', label: 'Legacy', children: [{ label: 'Child' }] },
      null,
    ];

    expect(hasSuspectItemContent(raw[0])).toBe(false);
    expect(hasSuspectItemContent(raw[1])).toBe(true);
    expect(hasSuspectItemContent(raw[2])).toBe(true);
    expect(hasSuspectItemContent(raw[3])).toBe(true);
    expect(sanitizeSuspectTree(raw)).toHaveLength(3);
  });
});
