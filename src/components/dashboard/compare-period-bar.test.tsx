import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ComparePeriodBar } from './compare-period-bar';

const controlProps = {
  period: 'month' as const,
  selectedYear: 2026,
  selectedMonth: 10,
  onPeriodChange: vi.fn(),
  onSelectMonth: vi.fn(),
  onSelectYear: vi.fn(),
};

function setup(overrides: Partial<Parameters<typeof ComparePeriodBar>[0]> = {}) {
  const onPreset = vi.fn();
  const onModeChange = vi.fn();
  render(
    <ComparePeriodBar
      primaryControl={<div>A-control</div>}
      compareControlProps={controlProps}
      mode="previous"
      onModeChange={onModeChange}
      activePreset="month"
      onPreset={onPreset}
      comparison={{
        primary: { startDate: '2026-12-01', endDate: '2026-12-14' },
        compare: { startDate: '2026-11-01', endDate: '2026-11-14' },
        clippedToToday: true,
      }}
      primaryIsAll={false}
      onClose={vi.fn()}
      {...overrides}
    />,
  );
  return { onPreset, onModeChange };
}

describe('ComparePeriodBar', () => {
  it('ikki davrni odam tilida ko‘rsatadi va tez tanlash ishlaydi', () => {
    const { onPreset } = setup();
    expect(screen.getByText('1–14 dekabr 2026')).toBeInTheDocument();
    expect(screen.getByText('1–14 noyabr 2026')).toBeInTheDocument();
    expect(screen.getByText(/bir xil kunlar soni/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Bugun.*Kecha/ }));
    expect(onPreset).toHaveBeenCalledWith('day');
  });

  it('"O‘zim tanlayman" rejimiga o‘tish', () => {
    const { onModeChange } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'O‘zim tanlayman' }));
    expect(onModeChange).toHaveBeenCalledWith('custom');
  });

  it('Barchasi davrida ogohlantirish', () => {
    setup({ comparison: null, primaryIsAll: true });
    expect(screen.getByText(/solishtirib bo‘lmaydi/)).toBeInTheDocument();
  });
});
