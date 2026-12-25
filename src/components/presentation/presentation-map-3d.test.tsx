import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { E3DLand } from '@/lib/e3d/load-e3d';

import { PresentationMap3D } from './presentation-map-3d';
import type { MapValue } from './presentation-scenes';

const land = {
  data: vi.fn(),
  fill: vi.fn(),
  fit: vi.fn(),
  pose: vi.fn(),
  theme: vi.fn(),
  scene: vi.fn(),
  wide: vi.fn(),
  rest: vi.fn(),
  turn: vi.fn(),
  zoom: vi.fn(),
  reset: vi.fn(),
  look: vi.fn(),
  hover: vi.fn(),
  pick: vi.fn(),
  freeze: vi.fn(),
} satisfies E3DLand;

const mocks = vi.hoisted(() => ({ webgl: true, ok: true }));

vi.mock('@/lib/e3d/load-e3d', () => ({
  hasWebGL2: () => mocks.webgl,
  loadE3D: () =>
    Promise.resolve({
      ok: mocks.ok,
      land: () => land,
      geo: {
        d: [{ n: 'Ko\u02BBkdala' }, { n: 'Qarshi sh.' }, { n: 'Qarshi t.' }, { n: 'Nishon' }],
      },
    }),
}));

class RO {
  observe() {}
  disconnect() {}
}

const values = new Map<string, MapValue>([
  ['kokdala', { name: "Ko'kdala t.", value: 3, label: '3' }],
  ['qarshi sh.', { name: 'Qarshi sh.', value: 5, label: '5' }],
  ['qarshi', { name: 'Qarshi t.', value: 1, label: '1' }],
]);

function renderMap(props: Partial<Parameters<typeof PresentationMap3D>[0]> = {}) {
  const anchorRef = createRef<HTMLElement>();
  const onUnavailable = vi.fn();
  const utils = render(
    <div>
      <section ref={anchorRef} />
      <PresentationMap3D
        values={values}
        highlight="Qarshi sh."
        night={false}
        anchorRef={anchorRef}
        backdrop="#07111f"
        onUnavailable={onUnavailable}
        {...props}
      />
    </div>,
  );
  return { ...utils, onUnavailable };
}

describe('PresentationMap3D', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.webgl = true;
    mocks.ok = true;
    vi.stubGlobal('ResizeObserver', RO);
  });

  it('feeds scene values to the 3D land matching geo names and highlights the district', async () => {
    const { unmount } = renderMap();
    await waitFor(() => expect(land.data).toHaveBeenCalled());
    expect(land.wide).toHaveBeenCalledWith(true);
    expect(land.scene).toHaveBeenCalledWith(0);
    expect(land.theme).toHaveBeenCalledWith(false);
    expect(land.data).toHaveBeenLastCalledWith(
      [
        { name: 'Ko\u02BBkdala', v: 3 },
        { name: 'Qarshi sh.', v: 5 },
        { name: 'Qarshi t.', v: 1 },
        { name: 'Nishon', v: 0 },
      ],
      'Qarshi sh.',
    );
    // Faqat qiymati bor tumanlar yorliq oladi
    expect(screen.getByText('Ko\u02BBkdala')).toBeInTheDocument();
    expect(screen.queryByText('Nishon')).not.toBeInTheDocument();

    unmount();
    expect(land.freeze).toHaveBeenCalled();
  });

  it('paints districts red / yellow / green like the dashboard map', async () => {
    renderMap();
    await waitFor(() => expect(land.fill).toHaveBeenCalled());
    const list = land.fill.mock.lastCall?.[0] as Array<{ name: string; color: number; w: number }>;
    const byName = Object.fromEntries(list.map((d) => [d.name, d]));
    // max = 5: Qarshi sh. 5 (100%) qizil, Ko'kdala 3 (60%) qizil, Qarshi t. 1 (20%) och sariq, Nishon 0 yashil
    expect(byName['Qarshi sh.'].color).toBe(0xdc2626);
    expect(byName['Ko\u02BBkdala'].color).toBe(0xdc2626);
    expect(byName['Qarshi t.'].color).toBe(0xfde047);
    expect(byName.Nishon.color).toBe(0x10b981);
    expect(byName.Nishon.w).toBeLessThan(byName['Qarshi sh.'].w);
  });

  it('selects the clicked district, ignores drags and clears on empty ground', async () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    const onSelect = vi.fn();
    const { container } = renderMap({ onSelect });
    await waitFor(() => expect(land.fill).toHaveBeenCalled());
    const anchor = container.querySelector('section')!;

    land.pick.mockReturnValue('Nishon');
    fireEvent.pointerDown(anchor, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(anchor, { clientX: 12, clientY: 11 });
    expect(onSelect).toHaveBeenLastCalledWith('Nishon');

    // Surib aylantirish — tanlov emas
    onSelect.mockClear();
    fireEvent.pointerDown(anchor, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(anchor, { clientX: 80, clientY: 10 });
    fireEvent.pointerUp(anchor, { clientX: 80, clientY: 10 });
    expect(onSelect).not.toHaveBeenCalled();

    land.pick.mockReturnValue('');
    fireEvent.pointerDown(anchor, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(anchor, { clientX: 10, clientY: 10 });
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it('does not select a district outside the officer scope', async () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    const onSelect = vi.fn();
    const { container } = renderMap({ onSelect, allowedDistrictNames: ['Qarshi sh.'] });
    await waitFor(() => expect(land.fill).toHaveBeenCalled());
    const anchor = container.querySelector('section')!;
    land.pick.mockReturnValue('Nishon');
    fireEvent.pointerDown(anchor, { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(anchor, { clientX: 10, clientY: 10 });
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it('keeps the selected district bright and dims the rest', async () => {
    renderMap({ selected: 'Qarshi t.' });
    await waitFor(() => expect(land.fill).toHaveBeenCalled());
    const list = land.fill.mock.lastCall?.[0] as Array<{ name: string; w: number }>;
    const w = Object.fromEntries(list.map((d) => [d.name, d.w]));
    expect(w['Qarshi t.']).toBeGreaterThan(w['Qarshi sh.']);
    expect(land.data.mock.lastCall?.[1]).toBe('Qarshi t.');
  });

  it('colours a rate scene green when high and leaves districts without data unpainted', async () => {
    const rates = new Map<string, MapValue>([
      ['qarshi sh.', { name: 'Qarshi sh.', value: 75, label: '75%' }],
      ['qarshi', { name: 'Qarshi t.', value: 40, label: '40%' }],
      ['nishon', { name: 'Nishon', value: 1, label: '1%' }],
    ]);
    renderMap({ values: rates, scale: 'rate', highlight: null });
    await waitFor(() => expect(land.fill).toHaveBeenCalled());
    const list = land.fill.mock.lastCall?.[0] as Array<{ name: string; color: number | null }>;
    const byName = Object.fromEntries(list.map((d) => [d.name, d.color]));
    expect(byName['Qarshi sh.']).toBe(0x10b981);
    expect(byName['Qarshi t.']).toBe(0xeab308);
    expect(byName.Nishon).toBe(0xdc2626);
    expect(byName['Ko\u02BBkdala']).toBeNull();
  });

  it('zeroes districts outside the officer scope', async () => {
    renderMap({ allowedDistrictNames: ['Qarshi sh.'], highlight: null });
    await waitFor(() => expect(land.data).toHaveBeenCalled());
    expect(land.data).toHaveBeenLastCalledWith(
      [
        { name: 'Ko\u02BBkdala', v: 0 },
        { name: 'Qarshi sh.', v: 5 },
        { name: 'Qarshi t.', v: 0 },
        { name: 'Nishon', v: 0 },
      ],
      '',
    );
    const filled = land.fill.mock.lastCall?.[0] as Array<{ name: string; color: number | null }>;
    expect(filled.find((d) => d.name === 'Nishon')?.color).toBeNull();
    expect(filled.find((d) => d.name === 'Qarshi sh.')?.color).toBe(0xdc2626);
  });

  it('falls back when WebGL2 is missing, without loading the module', async () => {
    mocks.webgl = false;
    const { onUnavailable } = renderMap();
    await waitFor(() => expect(onUnavailable).toHaveBeenCalled());
    expect(land.data).not.toHaveBeenCalled();
  });

  it('falls back when the module reports no WebGL support', async () => {
    mocks.ok = false;
    const { onUnavailable } = renderMap();
    await waitFor(() => expect(onUnavailable).toHaveBeenCalled());
  });
});
