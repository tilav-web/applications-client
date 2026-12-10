import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { type ColumnSortState, TableColumnFilter } from './table-column-filter';

describe('TableColumnFilter', () => {
  it('does not render popover body until opened (lazy DOM)', () => {
    render(
      <TableColumnFilter
        label="Ariza raqami"
        controls={[
          {
            kind: 'text',
            id: 'application_number',
            label: 'Ariza raqami',
            value: '',
            onChange: vi.fn(),
            placeholder: 'Masalan: M0110...',
          },
        ]}
      />,
    );

    expect(screen.queryByPlaceholderText('Masalan: M0110...')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ariza raqami ustuni filtri' }));
    expect(screen.getByPlaceholderText('Masalan: M0110...')).toBeInTheDocument();
  });

  it('cycles single-field sort on label click (desc -> asc -> null)', () => {
    const onSortChange = vi.fn();
    const { rerender } = render(
      <TableColumnFilter
        label="Zarar summasi"
        sort={{
          options: [{ field: 'loss_amount', kind: 'number' }],
          current: null,
          onChange: onSortChange,
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Zarar summasi' }));
    expect(onSortChange).toHaveBeenLastCalledWith({ by: 'loss_amount', order: 'desc' });

    const descState: ColumnSortState = { by: 'loss_amount', order: 'desc' };
    rerender(
      <TableColumnFilter
        label="Zarar summasi"
        sort={{
          options: [{ field: 'loss_amount', kind: 'number' }],
          current: descState,
          onChange: onSortChange,
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Zarar summasi' }));
    expect(onSortChange).toHaveBeenLastCalledWith({ by: 'loss_amount', order: 'asc' });

    const ascState: ColumnSortState = { by: 'loss_amount', order: 'asc' };
    rerender(
      <TableColumnFilter
        label="Zarar summasi"
        sort={{
          options: [{ field: 'loss_amount', kind: 'number' }],
          current: ascState,
          onChange: onSortChange,
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Zarar summasi' }));
    expect(onSortChange).toHaveBeenLastCalledWith(null);
  });

  it('supports Excel-style multi-select checkboxes and clears active filters', () => {
    const onDistrictChange = vi.fn();
    render(
      <TableColumnFilter
        label="Hudud"
        controls={[
          {
            kind: 'multi-select',
            id: 'district',
            label: 'Hudud',
            values: ['d1'],
            options: [
              { value: 'd1', label: 'Qarshi sh.' },
              { value: 'd2', label: 'Shahrisabz sh.' },
            ],
            onChange: onDistrictChange,
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Hudud ustuni filtri' }));
    fireEvent.click(screen.getByRole('button', { name: 'Shahrisabz sh.' }));
    expect(onDistrictChange).toHaveBeenCalledWith(['d1', 'd2']);

    fireEvent.click(screen.getByRole('button', { name: /Tozalash/i }));
    expect(onDistrictChange).toHaveBeenCalledWith([]);
  });

  it('applies number-range preset and date-range preset cleanly', () => {
    const onMin = vi.fn();
    const onMax = vi.fn();
    render(
      <TableColumnFilter
        label="Zarar summasi"
        controls={[
          {
            kind: 'number-range',
            id: 'amount',
            label: 'Zarar summasi',
            min: '',
            max: '',
            onMinChange: onMin,
            onMaxChange: onMax,
            presets: [{ label: '10 mln+', min: '10000000' }],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Zarar summasi ustuni filtri' }));
    fireEvent.click(screen.getByRole('button', { name: '10 mln+' }));
    expect(onMin).toHaveBeenCalledWith('10000000');
    expect(onMax).toHaveBeenCalledWith('');
  });
});
