import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ check: vi.fn(), forRecord: vi.fn(), decide: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<object>()),
  watchNotesApi: api,
}));
vi.mock('@/components/ui/sonner', () => ({ toast }));

import { useAuthStore } from '@/store/use-auth-store';
import { useWatchNotesStore } from '@/store/use-watch-notes-store';

import { worstRole } from './trace-types';
import { WatchHitBadge } from './watch-hit-badge';
import { WatchMatchStrip } from './watch-match-strip';

const head = {
  note_id: 'n1',
  reason: 'Oldindan pul so‘ragan',
  region_name: 'Samarqand viloyati',
  author_name: 'Namuna Muallif',
  created_at: '2026-12-20T05:00:00Z',
};
const match = {
  ...head,
  match_ids: ['m1', 'm2'],
  traces: [
    { type: 'card_number', value: '8600000000001234', role: 'FRAUDSTER' },
    { type: 'phone_number', value: '900001122', role: null },
  ],
};

const asRole = (role: string) => useAuthStore.setState({ user: { id: 'u', role } as never });
const show = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {ui}
    </QueryClientProvider>,
  );

beforeEach(() => {
  asRole('STAFF');
  useWatchNotesStore.setState({ view: null });
  api.decide.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('worstRole', () => {
  it('a victim-only trace never looks like a fraudster', () => {
    expect(worstRole(['VICTIM'])).toBe('VICTIM');
    expect(worstRole(['VICTIM', null])).toBe('SUSPICIOUS');
    expect(worstRole(['VICTIM', 'FRAUDSTER'])).toBe('FRAUDSTER');
  });
});

describe('WatchHitBadge', () => {
  it('shows who saved the value and why, and opens the note', async () => {
    api.check.mockResolvedValue([{ ...head, ...match.traces[0] }]);
    show(<WatchHitBadge type="card_number" value="8600000000001234" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Eslatmada bor' }));
    expect(screen.getByText('Oldindan pul so‘ragan')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ko‘rish' }));
    expect(useWatchNotesStore.getState().view).toEqual({ mode: 'view', id: 'n1' });
  });

  it('asks nothing for short values and for district officers', async () => {
    show(<WatchHitBadge type="phone_number" value="90" />);
    asRole('DISTRICT_OFFICER');
    show(<WatchHitBadge type="card_number" value="8600000000001234" />);
    await new Promise((r) => setTimeout(r, 450));
    expect(api.check).not.toHaveBeenCalled();
  });
});

describe('WatchMatchStrip', () => {
  it('disappears after the answer, which can be undone', async () => {
    api.forRecord.mockResolvedValueOnce([match]).mockResolvedValue([]);
    show(<WatchMatchStrip kind="APPLICATION" recordId="a1" />);
    expect(await screen.findByText(/8600 0000 0000 1234/)).toBeInTheDocument();
    expect(screen.getByText('va yana 1 ta iz')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Aloqasi yo‘q' }));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(api.decide).toHaveBeenCalledWith('n1', ['m1', 'm2'], 'REJECTED');

    toast.success.mock.calls[0][1].action.onClick();
    await waitFor(() => expect(api.decide).toHaveBeenLastCalledWith('n1', ['m1', 'm2'], 'NEW'));
  });

  it('a district officer can answer but not open the notebook', async () => {
    asRole('DISTRICT_OFFICER');
    api.forRecord.mockResolvedValue([match]);
    show(<WatchMatchStrip kind="CRIMINAL_CASE" recordId="c1" />);
    expect(await screen.findByRole('button', { name: 'Tasdiqlandi' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ko‘rish' })).toBeNull();
  });

  it('asks nothing for other roles', () => {
    asRole('USER');
    show(<WatchMatchStrip kind="APPLICATION" recordId="a1" />);
    expect(api.forRecord).not.toHaveBeenCalled();
  });
});
