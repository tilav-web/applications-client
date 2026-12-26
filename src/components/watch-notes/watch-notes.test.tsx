import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ list: vi.fn(), getOne: vi.fn(), save: vi.fn(), remove: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<object>()),
  watchNotesApi: api,
  suspectFieldConfigsApi: { getAllActive: vi.fn().mockResolvedValue([]) },
  regionsApi: { getAll: vi.fn().mockResolvedValue({ items: [] }) },
  intelligenceApi: { checkRadar: vi.fn().mockResolvedValue({ found: false }) },
}));

import { WatchNoteEditPage, WatchNotePage, WatchNotesPage } from '@/pages/watch-notes-page';
import { useAuthStore } from '@/store/use-auth-store';

import { amountFromInput, buildPayload, emptyDraft, newItem, removeBranch } from './note-draft';
import { detectTraceType, formatTraceValue } from './trace-types';

describe('detectTraceType', () => {
  it.each([
    ['8600 0000 0000 1234', 'card_number'],
    ['8600 00** **** 1234', 'card_number'],
    ['+998 90 000 11 22', 'phone_number'],
    ['900001122', 'phone_number'],
    ['+7 900 000 11 22', 'phone_number'],
    ['30000000000000', 'pinfl'],
    ['350000000000000', 'imei'],
    ['20208000000000000001', 'bank_account'],
    ['@namuna_savdo', 'telegram_username'],
    ['@namuna_bot', 'telegram_bot'],
    ['https://t.me/namuna', 'telegram_username'],
    ['10.0.0.1', 'ip_address'],
    ['a@namuna.uz', 'email'],
    ['namuna.uz/yutuq', 'website_domain'],
    ['yutuq.apk', 'apk_file'],
    ['AA0000001', 'passport'],
    ['70 A 000 AA', 'car_plate'],
    ['Namunaviy Shaxs', 'person'],
    ['Намунавий Шахс', 'person'],
    ['nimadir', 'other_info'],
  ])('%s -> %s', (value, type) => expect(detectTraceType(value)).toBe(type));

  it('formats what the officer reads', () => {
    expect(formatTraceValue('phone_number', '900001122')).toBe('+998 90 000 11 22');
    expect(formatTraceValue('phone_number', '+7 900 000 11 22')).toBe('+7 900 000 11 22');
  });
});

describe('note draft', () => {
  const draft = () => ({ ...emptyDraft('8600000000001234'), reason: 'Sabab bor' });

  it('drops empty rows but not an empty row that holds data', () => {
    const d = draft();
    const owner = newItem(d.items[0].key, 'person');
    const phone = newItem(owner.key, 'phone_number');
    const ok = buildPayload({ ...d, items: [...d.items, owner, phone] });
    expect('payload' in ok && ok.payload.items).toHaveLength(1);
    const bad = buildPayload({
      ...d,
      items: [...d.items, owner, { ...phone, value: '900001122' }],
    });
    expect(bad).toHaveProperty('error');
  });

  it('needs a reason', () => {
    expect(buildPayload({ ...draft(), reason: ' ' })).toHaveProperty('error');
  });

  it('sends transfer details only for transfers', () => {
    const d = draft();
    const t = newItem(d.items[0].key, 'card_number', {
      value: '9860000000004411',
      relation: 'TRANSFER_OUT',
      amount: '5 000 000',
      date: '2026-12-01',
    });
    const res = buildPayload({ ...d, items: [...d.items, t] });
    expect('payload' in res && res.payload.items[1]).toMatchObject({
      amount: 5_000_000,
      currency: 'UZS',
      transferred_on: '2026-12-01',
    });
  });

  it.each([
    ['5 000 000 so‘m', '5 000 000', 5_000_000],
    ['5,000,000', '5 000 000', 5_000_000],
    ['1500,50', '1 500.50', 1500.5],
    ['1500.5', '1 500.5', 1500.5],
  ])('saves the amount exactly as shown: %s', (typed, shown, saved) => {
    const amount = amountFromInput(typed);
    expect(amount).toBe(shown);
    const d = draft();
    const t = newItem(d.items[0].key, 'card_number', {
      value: '9860000000004411',
      relation: 'TRANSFER_OUT',
      amount,
    });
    const res = buildPayload({ ...d, items: [...d.items, t] });
    expect('payload' in res && res.payload.items[1].amount).toBe(saved);
  });

  it('removes a trace together with everything linked to it', () => {
    const d = draft();
    const owner = newItem(d.items[0].key, 'person');
    const phone = newItem(owner.key, 'phone_number');
    expect(removeBranch([...d.items, owner, phone], owner.key)).toEqual(d.items);
  });
});

describe('pages', () => {
  const show = (path: string, state?: object) => {
    const router = createMemoryRouter(
      [
        { path: '/', element: <p>bosh sahifa</p> },
        { path: '/watch-notes', element: <WatchNotesPage /> },
        { path: '/watch-notes/:id', element: <WatchNotePage /> },
        { path: '/watch-notes/:id/edit', element: <WatchNoteEditPage /> },
      ],
      { initialEntries: [{ pathname: path, state }] },
    );
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    return router;
  };
  const saved = {
    id: 'n1',
    reason: 'Oldindan pul so‘radi',
    region_id: null,
    case_number: null,
    created_at: '2026-12-26T09:00:00Z',
    can_edit: true,
    items: [
      { id: 'i1', parent_id: null, type: 'card_number', value: '8600000000001234', role: 'VICTIM' },
    ],
    matches: [],
    matches_total: 0,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ isAuthenticated: true });
    api.list.mockResolvedValue({ items: [], meta: { total: 0, page: 1, hasNextPage: false } });
    api.save.mockResolvedValue(saved);
    api.getOne.mockResolvedValue(saved);
  });
  afterEach(cleanup);

  it('saves a trace that came from the search, with an owner', async () => {
    const router = show('/watch-notes', { value: '8600000000001234' });
    expect((screen.getByLabelText('Iz turi') as HTMLSelectElement).value).toBe('card_number');
    fireEvent.change(screen.getByLabelText('Nega saqlayapsiz?'), {
      target: { value: 'Oldindan pul so‘radi' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Firibgar' }));
    fireEvent.click(screen.getByRole('button', { name: /Egasi, telefoni/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Egasi' }));
    fireEvent.change(screen.getByLabelText('Egasi'), { target: { value: 'Namunaviy Shaxs' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    await waitFor(() => expect(api.save).toHaveBeenCalled());
    const [id, payload] = api.save.mock.calls[0];
    expect(id).toBeNull();
    expect(payload.items).toHaveLength(2);
    expect(payload.items[0]).toMatchObject({ type: 'card_number', role: 'FRAUDSTER' });
    expect(payload.items[1]).toMatchObject({ type: 'person', parent_key: payload.items[0].key });
    // Shu sahifada qoladi, forma keyingi eslatma uchun bo'shaydi
    await waitFor(() =>
      expect((screen.getByLabelText('Iz qiymati') as HTMLInputElement).value).toBe(''),
    );
    expect(router.state.location.pathname).toBe('/watch-notes');
  });

  it('opens the saved note when the trace is already in our records', async () => {
    api.save.mockResolvedValue({ ...saved, matches_total: 2 });
    const router = show('/watch-notes', { value: '8600000000001234' });
    fireEvent.change(screen.getByLabelText('Nega saqlayapsiz?'), { target: { value: 'Sabab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/watch-notes/n1'));
  });

  it('edits an existing note', async () => {
    const router = show('/watch-notes/n1/edit');
    const reason = await screen.findByLabelText('Nega saqlayapsiz?');
    expect((reason as HTMLTextAreaElement).value).toBe('Oldindan pul so‘radi');
    fireEvent.change(reason, { target: { value: 'Yangi sabab' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/watch-notes/n1'));
    expect(api.save.mock.calls[0]).toMatchObject(['n1', { reason: 'Yangi sabab' }]);
  });

  it('asks before throwing away typed text, but leaves at once when untouched', async () => {
    const router = show('/watch-notes');
    await act(() => router.navigate('/'));
    expect(router.state.location.pathname).toBe('/');

    await act(() => router.navigate('/watch-notes'));
    fireEvent.change(screen.getByLabelText('Nega saqlayapsiz?'), { target: { value: 'Yarim' } });
    act(() => void router.navigate('/'));
    fireEvent.click(await screen.findByRole('button', { name: 'Davom ettirish' }));
    await waitFor(() => expect(screen.queryByText('Saqlamasdan chiqilsinmi?')).toBeNull());
    expect((screen.getByLabelText('Nega saqlayapsiz?') as HTMLTextAreaElement).value).toBe('Yarim');

    act(() => void router.navigate('/'));
    fireEvent.click(await screen.findByRole('button', { name: 'Ha, chiqish' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });
});
