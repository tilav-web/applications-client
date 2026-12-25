import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OccupationIconPicker } from './occupation-icon-picker';

const api = vi.hoisted(() => ({ getAll: vi.fn(), create: vi.fn(), delete: vi.fn() }));
vi.mock('@/lib/api', () => ({ customIconsApi: api }));

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h9"/></svg>';

function setup(value: string | null = null) {
  const onChange = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <OccupationIconPicker value={value} onChange={onChange} />
    </QueryClientProvider>,
  );
  return onChange;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('OccupationIconPicker', () => {
  it('uploads pasted SVG code and selects the new icon', async () => {
    api.getAll.mockResolvedValue([]);
    api.create.mockResolvedValue({ id: 'i1', name: 'Traktor', svg: SVG });
    const onChange = setup();
    fireEvent.click(screen.getByRole('button', { name: /Tanlanmagan/ }));
    fireEvent.click(screen.getByRole('button', { name: /SVG yuklash/ }));

    fireEvent.change(screen.getByLabelText('SVG kodi'), { target: { value: '<svg><path>' } });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Yuklash va tanlash/ })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('SVG kodi'), { target: { value: SVG } });
    fireEvent.change(screen.getByLabelText('Ikonka nomi'), { target: { value: 'Traktor' } });
    fireEvent.click(screen.getByRole('button', { name: /Yuklash va tanlash/ }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('svg:i1'));
    expect(api.create.mock.calls[0][0]).toMatchObject({ name: 'Traktor' });
  });

  it('shows uploaded icons by name and lets staff pick one', async () => {
    api.getAll.mockResolvedValue([{ id: 'i1', name: 'Traktor', svg: SVG }]);
    const onChange = setup('svg:i1');
    fireEvent.click(await screen.findByRole('button', { name: /Traktor/ }));
    fireEvent.click(screen.getByTitle('Traktor'));
    expect(onChange).toHaveBeenCalledWith('svg:i1');
  });
});
