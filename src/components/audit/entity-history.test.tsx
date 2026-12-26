import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EntityChangeItem, HistoryBlock } from '@/lib/api';
import { formatDateTimeDMY } from '@/lib/date';
import { useAuthStore } from '@/store';

import { EntityChangeRow } from './entity-change-item';
import { EntityHistorySection } from './entity-history-section';

const apiMocks = vi.hoisted(() => ({ getHistory: vi.fn(), getRecordViews: vi.fn() }));

vi.mock('@/lib/api', () => ({
  auditApi: { getHistory: apiMocks.getHistory },
  staffActivityApi: { getRecordViews: apiMocks.getRecordViews },
}));

const block = (over: Partial<HistoryBlock> = {}): HistoryBlock => ({
  id: 'r1',
  at: '2026-12-20T10:15:00.000Z',
  actor: 'Karimov Ali',
  role: 'Navbatchi hodim',
  source: null,
  action: 'UPDATE',
  title: 'Jinoyat usuli, O‘tkazma: summa',
  changes: [
    {
      entity_type: 'application',
      entity: 'Murojaat',
      action: 'UPDATE',
      record: null,
      fields: [{ field: 'crime_method_id', label: 'Jinoyat usuli', old: null, new: 'Soxta bank' }],
    },
    {
      entity_type: 'transfer',
      entity: 'O‘tkazma',
      action: 'UPDATE',
      record: null,
      fields: [{ field: 'amount', label: 'Summa', old: '500 000', new: '700 000' }],
    },
  ],
  ...over,
});
const page = (
  items: HistoryBlock[],
  over: { next?: boolean; since?: string; n?: number } = {},
) => ({
  items,
  tracked_since: over.since ?? null,
  meta: {
    total: items.length,
    page: over.n ?? 1,
    limit: 10,
    totalPages: 1,
    hasNextPage: over.next ?? false,
    hasPreviousPage: false,
  },
});

function open(type: 'application' | 'citizen' = 'application', url = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <EntityHistorySection entityType={type} entityId="a1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const expand = () => fireEvent.click(screen.getByRole('button', { name: /Tarix/ }));
const setRole = (role: string) =>
  useAuthStore.setState({ user: { id: 'u', username: 'x', role } as never });

beforeEach(() => setRole('STAFF'));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('EntityHistorySection', () => {
  it('ochilmaguncha so‘ramaydi; xulosa ko‘rinadi, tafsilot bosilganda', async () => {
    apiMocks.getHistory.mockResolvedValue(page([block()]));
    open();
    expect(apiMocks.getHistory).not.toHaveBeenCalled();
    expand();

    const row = await screen.findByRole('button', { name: /Jinoyat usuli, O‘tkazma: summa/ });
    expect(screen.getByText('Karimov Ali')).toBeTruthy();
    expect(screen.queryByText('700 000')).toBeNull();
    fireEvent.click(row);
    expect(screen.getByText('500 000')).toBeTruthy();
    expect(screen.getByText('700 000')).toBeTruthy();
    expect(screen.getByText(/O‘tkazma tahrirlandi/)).toBeTruthy();
  });

  it('keyingi sahifa qo‘shiladi, takror kelgan blok bir marta chiqadi', async () => {
    apiMocks.getHistory
      .mockResolvedValueOnce(page([block()], { next: true }))
      .mockResolvedValueOnce(
        page([block(), block({ id: 'r2', title: 'Murojaat kiritildi' })], { n: 2 }),
      );
    open();
    expand();
    fireEvent.click(await screen.findByRole('button', { name: 'Oldingilarini ko‘rsatish' }));
    await screen.findByText('Murojaat kiritildi');
    expect(screen.getAllByText('Jinoyat usuli, O‘tkazma: summa')).toHaveLength(1);
    expect(apiMocks.getHistory).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('xabardan kelganda kerakli o‘zgarish topilib, ochiq holda ko‘rsatiladi', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    apiMocks.getHistory
      .mockResolvedValueOnce(page([block({ id: 'yangi', title: 'Muddat' })], { next: true }))
      .mockResolvedValueOnce(page([block()], { n: 2 }));
    open('application', '/?change=r1');
    expect(await screen.findByText('700 000')).toBeTruthy();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(apiMocks.getHistory).toHaveBeenCalledTimes(2);
  });

  it('bo‘sh holat va jurnal boshlangan sana', async () => {
    apiMocks.getHistory.mockResolvedValue(page([], { since: '2026-12-12T14:22:55.000Z' }));
    open('citizen');
    expand();
    expect(await screen.findByText(/o‘zgarishlar tarixi yo‘q/)).toBeTruthy();
    expect(screen.getByText(/Tarix 12.12.2026 dan yuritiladi/)).toBeTruthy();
  });

  it('«Kim ko‘rgan» oddiy hodimga ko‘rinmaydi', async () => {
    apiMocks.getHistory.mockResolvedValue(page([block()]));
    open();
    expand();
    await screen.findByText('Karimov Ali');
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('rahbar «Kim ko‘rgan»ni ko‘radi, ro‘yxat faqat ochilganda so‘raladi', async () => {
    setRole('BOSS');
    apiMocks.getHistory.mockResolvedValue(page([block()]));
    apiMocks.getRecordViews.mockResolvedValue([
      {
        user_id: 'u2',
        name: 'Olimov Vali',
        role: 'Hududiy hodim',
        views: 3,
        first_at: '2026-12-20T05:00:00Z',
        last_at: '2026-12-21T05:00:00Z',
      },
    ]);
    open();
    expand();
    const tab = await screen.findByRole('tab', { name: 'Kim ko‘rgan' });
    expect(apiMocks.getRecordViews).not.toHaveBeenCalled();
    fireEvent.mouseDown(tab, { button: 0 });
    await waitFor(() => expect(screen.getByText('Olimov Vali')).toBeTruthy());
    expect(screen.getByText('3')).toBeTruthy();
  });
});

describe('EntityChangeRow (audit sahifasi)', () => {
  it('ism, yozuv va eski → yangi qiymat tayyor nom bilan', () => {
    const item = {
      id: 'c1',
      created_at: '2026-12-20T10:15:00.000Z',
      source: 'IMPORT',
      display: {
        actor: 'Karimov Ali',
        role: 'Admin',
        entity: 'Murojaat',
        record: '12/3',
        action: 'Tahrirlandi',
        source: 'Excel import',
        fields: [{ field: 'status_id', label: 'Status', old: 'Yangi', new: 'Jarayonda' }],
      },
    } as EntityChangeItem;
    render(<EntityChangeRow item={item} />);
    for (const text of ['Karimov Ali', 'Excel import', 'Status', 'Yangi', 'Jarayonda']) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByText(formatDateTimeDMY(item.created_at))).toBeTruthy();
    expect(screen.getByText('Murojaat · 12/3')).toBeTruthy();
  });
});
