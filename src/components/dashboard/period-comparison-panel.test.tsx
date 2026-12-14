import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PeriodComparisonPanel from './period-comparison-panel';

const primary = {
  applications: {
    byDistrict: [
      {
        name: 'Qarshi',
        count: 12,
        totalLoss: 1000,
        crimeBreakdown: { fraud: 10, theft: 2, other: 0 },
      },
      {
        name: 'Shahrisabz',
        count: 3,
        totalLoss: 300,
        crimeBreakdown: { fraud: 1, theft: 2, other: 0 },
      },
    ],
    unassignedCount: 1,
  },
  criminal_cases: { byDistrict: [], total: 5, totalDamage: 500 },
};
const compare = {
  applications: {
    byDistrict: [
      {
        name: 'Qarshi',
        count: 8,
        totalLoss: 800,
        crimeBreakdown: { fraud: 5, theft: 3, other: 0 },
      },
      {
        name: 'Shahrisabz',
        count: 6,
        totalLoss: 600,
        crimeBreakdown: { fraud: 6, theft: 0, other: 0 },
      },
    ],
    unassignedCount: 0,
  },
  criminal_cases: { byDistrict: [], total: 5, totalDamage: 400 },
};

function setup(selectedDistrictName: string | null = null) {
  const onDistrictSelect = vi.fn();
  render(
    <PeriodComparisonPanel
      primary={primary}
      compare={compare}
      primaryLabel="01.12.2026 — 14.12.2026"
      compareLabel="01.11.2026 — 14.11.2026"
      activeEntity="applications"
      onEntityChange={vi.fn()}
      selectedDistrictName={selectedDistrictName}
      onDistrictSelect={onDistrictSelect}
    />,
  );
  return { onDistrictSelect };
}

describe('PeriodComparisonPanel', () => {
  it('jami: tumanlar + hududsiz (16 vs 14) va foiz', () => {
    setup();
    const card = screen.getByText('Arizalar').closest('button')!;
    expect(within(card).getByText('16')).toBeInTheDocument();
    expect(within(card).getByText('14')).toBeInTheDocument();
    expect(within(card).getByText('2-davrga nisbatan 2 ta ko‘p (+14.3%)')).toBeInTheDocument();
  });

  it('toifa filtri (Firibgarlik): 11 vs 11 → 0%', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Firibgarlik' }));
    const card = screen.getByText('Arizalar').closest('button')!;
    expect(within(card).getAllByText('11')).toHaveLength(2);
    expect(within(card).getByText('2-davrga nisbatan o‘zgarmagan')).toBeInTheDocument();
  });

  it('tanlangan tuman bo‘yicha KPI va eng ko‘p o‘sgan/kamaygan', () => {
    const { onDistrictSelect } = setup('Qarshi');
    const card = screen.getByText('Arizalar').closest('button')!;
    expect(within(card).getByText('12')).toBeInTheDocument();
    expect(within(card).getByText('8')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Shahrisabz'));
    expect(onDistrictSelect).toHaveBeenCalledWith('Shahrisabz');
  });
});
