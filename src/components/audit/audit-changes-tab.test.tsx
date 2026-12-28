import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AuditChangesTab from './audit-changes-tab';

const api = vi.hoisted(() => ({ getChanges: vi.fn(), exportChangesExcel: vi.fn() }));
vi.mock('@/lib/api', () => ({ auditApi: api }));
vi.mock('sonner', () => ({ toast: { warning: vi.fn(), error: vi.fn(), success: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function mount() {
  api.getChanges.mockResolvedValue({
    items: [],
    meta: {
      total: 0,
      page: 1,
      limit: 25,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AuditChangesTab />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AuditChangesTab Excel export', () => {
  it('exports with current filters and shows a note when the 50k cap is hit', async () => {
    api.exportChangesExcel.mockResolvedValue({ truncated: true, rows: 50000 });
    mount();
    fireEvent.change(screen.getByPlaceholderText('Xodim (login)'), { target: { value: 'ali' } });
    fireEvent.click(screen.getByRole('button', { name: /Excel/ }));
    await waitFor(() => expect(api.exportChangesExcel).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText(/cheklandi/)).toBeTruthy());
  });

  it('shows no cap note for a complete export', async () => {
    api.exportChangesExcel.mockResolvedValue({ truncated: false, rows: 10 });
    mount();
    fireEvent.click(screen.getByRole('button', { name: /Excel/ }));
    await waitFor(() => expect(api.exportChangesExcel).toHaveBeenCalled());
    expect(screen.queryByText(/cheklandi/)).toBeNull();
  });
});
