import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BulkStatusDialog } from './bulk-status-dialog';

const api = vi.hoisted(() => ({ bulkUpdateStatus: vi.fn(), statuses: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('@/lib/api', () => ({
  applicationsApi: { bulkUpdateStatus: api.bulkUpdateStatus },
  applicationStatusesApi: { getAll: api.statuses },
}));
vi.mock('@/components/ui/sonner', () => ({ toast }));

function setup({ ids = ['a1', 'a2'], allByFilter = false } = {}) {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BulkStatusDialog
        ids={ids}
        count={ids.length}
        allByFilter={allByFilter}
        onClose={onClose}
        onSuccess={onSuccess}
      />
    </QueryClientProvider>,
  );
  return { onClose, onSuccess };
}

const confirmButton = (n = 2) =>
  screen.getByRole('button', { name: `${n} ta arizani o‘zgartirish` });

async function pickStatus() {
  await screen.findByRole('option', { name: 'Jarayonda' });
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 's1' } });
}

describe('BulkStatusDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.statuses.mockResolvedValue({
      items: [
        { id: 's1', name: 'Jarayonda' },
        { id: 's2', name: 'Hal qilindi', requires_decision: true },
        { id: 's3', name: 'Rad etildi', requires_rejection_reason: true },
      ],
    });
    api.bulkUpdateStatus.mockResolvedValue({ updated: 2, skipped: 0 });
  });

  it('qaror yoki rad etish sababi kerak holatlarni ko‘rsatmaydi', async () => {
    setup();
    await screen.findByRole('option', { name: 'Jarayonda' });
    expect(screen.queryByRole('option', { name: 'Hal qilindi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Rad etildi' })).not.toBeInTheDocument();
  });

  it('belgilangan ID, holat va izohni yuboradi', async () => {
    const { onSuccess } = setup();
    await pickStatus();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: ' sinov ' } });
    fireEvent.click(confirmButton());
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(api.bulkUpdateStatus).toHaveBeenCalledWith({
      ids: ['a1', 'a2'],
      status_id: 's1',
      note: 'sinov',
    });
    expect(toast.success).toHaveBeenCalledWith(
      '2 ta ariza o‘zgartirildi, 0 tasi o‘tkazib yuborildi',
    );
  });

  it('saqlanayotganda ikkinchi marta yuborilmaydi', async () => {
    api.bulkUpdateStatus.mockReturnValue(new Promise(() => {}));
    setup();
    await pickStatus();
    fireEvent.click(confirmButton());
    await waitFor(() => expect(confirmButton()).toBeDisabled());
    fireEvent.click(confirmButton());
    expect(api.bulkUpdateStatus).toHaveBeenCalledTimes(1);
  });

  it('filtr bo‘yicha hammasi tanlanganda o‘chirilgan', async () => {
    setup({ allByFilter: true });
    await pickStatus();
    expect(confirmButton()).toBeDisabled();
    expect(screen.getByText(/Filtr bo‘yicha hammasi tanlangan/)).toBeInTheDocument();
  });

  it('200 tadan ko‘p tanlanganda o‘chirilgan', async () => {
    setup({ ids: Array.from({ length: 201 }, (_, i) => `a${i}`) });
    await pickStatus();
    expect(confirmButton(201)).toBeDisabled();
    expect(screen.getByText(/ko‘pi bilan 200 ta/)).toBeInTheDocument();
  });

  it('xatoda server xabarini ko‘rsatadi va ochiq qoladi', async () => {
    api.bulkUpdateStatus.mockRejectedValue({
      response: { data: { message: 'Boshqa tuman arizasi' } },
    });
    const { onClose, onSuccess } = setup();
    await pickStatus();
    fireEvent.click(confirmButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Boshqa tuman arizasi');
    expect(onClose).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
