import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CitizenAddressFields, type CitizenAddressValue } from './citizen-address-fields';

const api = vi.hoisted(() => ({ regions: vi.fn(), districts: vi.fn(), mahallas: vi.fn() }));

vi.mock('@/lib/api', () => ({
  regionsApi: { getAll: api.regions },
  districtsApi: { getAll: api.districts },
  neighborhoodsApi: { getAll: api.mahallas },
}));
vi.mock('@/hooks/use-permissions', () => ({ usePermissions: () => ({ canWrite: true }) }));

const changes = vi.fn();

function Host({ initial }: { initial: CitizenAddressValue }) {
  const [value, setValue] = useState(initial);
  return (
    <CitizenAddressFields
      value={value}
      onChange={(patch) => {
        changes(patch);
        setValue((prev) => ({ ...prev, ...patch }));
      }}
    />
  );
}

function setup(initial: CitizenAddressValue = {}) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Host initial={initial} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.regions.mockResolvedValue({
    items: [
      { id: 'r1', name: 'Qashqadaryo viloyati', code: 'QASHQADARYO' },
      { id: 'r2', name: 'Buxoro viloyati', code: 'BUXORO' },
    ],
  });
  api.districts.mockResolvedValue({
    items: [
      { id: 'd1', name: 'Koson t.', region_id: 'r1' },
      { id: 'd2', name: 'Vobkent t.', region_id: 'r2' },
    ],
  });
  api.mahallas.mockResolvedValue({
    items: [{ id: 'm1', name: 'Namuna MFY', district_id: 'd1' }],
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('CitizenAddressFields', () => {
  it('narrows districts by region and picks district and mahalla by id', async () => {
    setup();
    await screen.findByRole('option', { name: 'Qashqadaryo viloyati' });
    fireEvent.change(screen.getByLabelText('Viloyat'), { target: { value: 'r1' } });

    fireEvent.click(screen.getByRole('button', { name: /TUMANNI TANLANG --/ }));
    expect(screen.queryByText('Vobkent t.')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByText('Koson t.'));
    expect(changes).toHaveBeenLastCalledWith({ district_id: 'd1', neighborhood_id: null });

    fireEvent.click(await screen.findByRole('button', { name: /MAHALLANI TANLANG/ }));
    fireEvent.click(await screen.findByText('Namuna MFY'));
    expect(changes).toHaveBeenLastCalledWith({ neighborhood_id: 'm1' });
    expect(api.mahallas).toHaveBeenCalledWith({ district_id: 'd1', limit: 200 });
  });

  it('shows the region of a saved district and clears both when the region changes', async () => {
    setup({ district_id: 'd1', neighborhood_id: 'm1' });
    await screen.findByText('Namuna MFY');
    expect(screen.getByLabelText('Viloyat')).toHaveValue('r1');
    fireEvent.change(screen.getByLabelText('Viloyat'), { target: { value: 'r2' } });
    expect(changes).toHaveBeenLastCalledWith({ district_id: null, neighborhood_id: null });
    expect(screen.getByLabelText('Viloyat')).toHaveValue('r2');
  });
});
