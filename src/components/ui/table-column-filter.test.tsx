import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { type ColumnSortState, TableColumnFilter } from './table-column-filter';

describe('TableColumnFilter', () => {
  it('does not render popover body until filter icon is clicked, and clicking label does nothing', () => {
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

    fireEvent.click(screen.getByText('Ariza raqami'));
    expect(screen.queryByPlaceholderText('Masalan: M0110...')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Ariza raqami ustuni filtri' }));
    expect(screen.getByPlaceholderText('Masalan: M0110...')).toBeInTheDocument();
  });

  it('places sort icon on the LEFT of label and toggles sort ONLY when clicking the sort icon', () => {
    const onSortChange = vi.fn();
    const { container, rerender } = render(
      <TableColumnFilter
        label="Zarar summasi"
        sort={{
          field: 'loss_amount',
          kind: 'number',
          current: null,
          onChange: onSortChange,
        }}
      />,
    );

    const sortBtn = screen.getByRole('button', { name: 'Zarar summasi ustunini saralash' });
    const labelEl = screen.getByText('Zarar summasi');
    // Sort button must appear BEFORE label in DOM (left side of th)
    expect(
      sortBtn.compareDocumentPosition(labelEl) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(container.querySelectorAll('button')).toHaveLength(1);

    // Clicking label text must NOT trigger sort
    fireEvent.click(labelEl);
    expect(onSortChange).not.toHaveBeenCalled();

    // Clicking sort icon cycles desc -> asc -> null
    fireEvent.click(sortBtn);
    expect(onSortChange).toHaveBeenLastCalledWith({ by: 'loss_amount', order: 'desc' });

    const descState: ColumnSortState = { by: 'loss_amount', order: 'desc' };
    rerender(
      <TableColumnFilter
        label="Zarar summasi"
        sort={{
          field: 'loss_amount',
          kind: 'number',
          current: descState,
          onChange: onSortChange,
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Zarar summasi ustunini saralash' }));
    expect(onSortChange).toHaveBeenLastCalledWith({ by: 'loss_amount', order: 'asc' });

    const ascState: ColumnSortState = { by: 'loss_amount', order: 'asc' };
    rerender(
      <TableColumnFilter
        label="Zarar summasi"
        sort={{
          field: 'loss_amount',
          kind: 'number',
          current: ascState,
          onChange: onSortChange,
        }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Zarar summasi ustunini saralash' }));
    expect(onSortChange).toHaveBeenLastCalledWith(null);
  });

  it('supports Excel-style multi-select checkboxes without sort clutter in popover', () => {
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
    expect(screen.queryByText(/bo‘yicha saralash/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Shahrisabz sh.' }));
    expect(onDistrictChange).toHaveBeenCalledWith(['d1', 'd2']);

    fireEvent.click(screen.getByRole('button', { name: /Tozalash/i }));
    expect(onDistrictChange).toHaveBeenCalledWith([]);
  });

  it('applies number-range preset cleanly', () => {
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
