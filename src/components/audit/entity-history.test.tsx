import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatDateTimeDMY } from '@/lib/date';

import { EntityChangeRow } from './entity-change-item';
import { EntityHistorySection } from './entity-history-section';

const apiMocks = vi.hoisted(() => ({ getChanges: vi.fn() }));

vi.mock('@/lib/api', () => ({
  auditApi: { getChanges: apiMocks.getChanges },
}));

const ITEM = {
  id: 'c1',
  created_at: '2026-03-04T10:15:00.000Z',
  entity_type: 'application',
  entity_id: 'a1',
  action: 'UPDATE' as const,
  changes: { status_id: { old: 'Yangi', new: 'Jarayonda' }, note: { old: null, new: 'izoh' } },
  user_id: 'u1',
  username: 'ali',
  role: 'ADMIN',
  request_id: 'req-1',
  source: 'HTTP' as const,
  summary: '12/3',
};

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  apiMocks.getChanges.mockReset();
});

describe('EntityChangeRow', () => {
  it('shows who/when and field old -> new with dd.mm.yyyy HH:mm date', () => {
    render(<EntityChangeRow item={ITEM} />);
    expect(screen.getByText('ali')).toBeTruthy();
    expect(screen.getByText(formatDateTimeDMY(ITEM.created_at))).toBeTruthy();
    expect(screen.getByText('Status:')).toBeTruthy();
    expect(screen.getByText('Yangi')).toBeTruthy();
    expect(screen.getByText('Jarayonda')).toBeTruthy();
    expect(screen.getByText('izoh')).toBeTruthy();
  });

  it('labels non-HTTP sources (import)', () => {
    render(<EntityChangeRow item={{ ...ITEM, source: 'IMPORT' }} />);
    expect(screen.getByText('Excel import')).toBeTruthy();
  });
});

describe('EntityHistorySection', () => {
  it('does not fetch until opened, then loads the entity history', async () => {
    apiMocks.getChanges.mockResolvedValue({
      items: [ITEM],
      meta: {
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });
    wrap(<EntityHistorySection entityType="application" entityId="a1" />);
    expect(apiMocks.getChanges).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Tarix/ }));
    await waitFor(() => expect(screen.getByText('ali')).toBeTruthy());
    expect(apiMocks.getChanges).toHaveBeenCalledWith(
      expect.objectContaining({ entity_type: 'application', entity_id: 'a1', page: 1 }),
    );
  });

  it('shows an empty state', async () => {
    apiMocks.getChanges.mockResolvedValue({
      items: [],
      meta: {
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });
    wrap(<EntityHistorySection entityType="citizen" entityId="c9" defaultOpen />);
    await waitFor(() => expect(screen.getByText(/o‘zgarishlar tarixi yo‘q/)).toBeTruthy());
  });
});
