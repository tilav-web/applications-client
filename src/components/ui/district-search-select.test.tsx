import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { District } from '@/types/models';

import { DistrictSearchSelect } from './district-search-select';

const MOCK_DISTRICTS: District[] = [
  {
    id: 'd-chiroqchi',
    name: 'Chiroqchi t.',
    region: { id: 'r-qash', name: 'Qashqadaryo viloyati', code: 'QASHQADARYO' },
  },
  {
    id: 'd-qarshi',
    name: 'Qarshi sh.',
    region: { id: 'r-qash', name: 'Qashqadaryo viloyati', code: 'QASHQADARYO' },
  },
  {
    id: 'd-chilonzor',
    name: 'Chilonzor t.',
    region: { id: 'r-tash', name: 'Toshkent shahri', code: 'TOSHKENT' },
  },
];

describe('DistrictSearchSelect keyboard selection', () => {
  it('highlights the first item by default and selects it on Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <DistrictSearchSelect
        districts={MOCK_DISTRICTS}
        value={null}
        onChange={onChange}
        groupedByRegion
      />,
    );

    await user.click(screen.getByRole('button', { name: /tuman/i }));

    const firstOption = screen.getByRole('button', { name: /chiroqchi t\./i });
    expect(firstOption.className).toContain('bg-muted');

    const searchInput = screen.getByPlaceholderText(/tuman yoki viloyat/i);
    await user.click(searchInput);
    await user.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('d-chiroqchi', MOCK_DISTRICTS[0]);
  });

  it('navigates across grouped districts with ArrowDown/ArrowUp and selects on Enter', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <DistrictSearchSelect
        districts={MOCK_DISTRICTS}
        value={null}
        onChange={onChange}
        groupedByRegion
      />,
    );

    await user.click(screen.getByRole('button', { name: /tuman/i }));
    const searchInput = screen.getByPlaceholderText(/tuman yoki viloyat/i);
    await user.type(searchInput, 'ch');

    // Qashqadaryo group comes first: index 0 = Chiroqchi t., index 1 = Chilonzor t.
    expect(screen.getByRole('button', { name: /chiroqchi t\./i }).className).toContain('bg-muted');

    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: /chilonzor t\./i }).className).toContain('bg-muted');

    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('d-chilonzor', MOCK_DISTRICTS[2]);
  });
});
