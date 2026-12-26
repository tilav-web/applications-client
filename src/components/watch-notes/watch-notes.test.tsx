import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ list: vi.fn(), getOne: vi.fn(), save: vi.fn(), remove: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<object>()),
  watchNotesApi: api,
  suspectFieldConfigsApi: { getAllActive: vi.fn().mockResolvedValue([]) },
  regionsApi: { getAll: vi.fn().mockResolvedValue({ items: [] }) },
  intelligenceApi: { checkRadar: vi.fn().mockResolvedValue({ found: false }) },
}));

import { useWatchNotesStore } from '@/store/use-watch-notes-store';

import { buildPayload, emptyDraft, newItem, removeBranch } from './note-draft';
import { detectTraceType, formatTraceValue } from './trace-types';
import WatchNotesPanel from './watch-notes-panel';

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

  it('removes a trace together with everything linked to it', () => {
    const d = draft();
    const owner = newItem(d.items[0].key, 'person');
    const phone = newItem(owner.key, 'phone_number');
    expect(removeBranch([...d.items, owner, phone], owner.key)).toEqual(d.items);
  });
});

describe('panel', () => {
  const Harness = () => {
    const view = useWatchNotesStore((s) => s.view);
    return view ? <WatchNotesPanel view={view} /> : <p>yopiq</p>;
  };
  const show = () =>
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MemoryRouter>
          <Harness />
        </MemoryRouter>
      </QueryClientProvider>,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    api.list.mockResolvedValue({ items: [], meta: { total: 0, page: 1, hasNextPage: false } });
    useWatchNotesStore.getState().open({ mode: 'edit', id: null, value: '8600000000001234' });
  });
  afterEach(() => {
    cleanup();
    useWatchNotesStore.getState().close();
  });

  it('saves a trace with an owner', async () => {
    const saved = {
      id: 'n1',
      reason: 'Oldindan pul so‘radi',
      created_at: '2026-12-26T09:00:00Z',
      items: [],
    };
    api.save.mockResolvedValue(saved);
    api.getOne.mockResolvedValue(saved);
    show();
    expect((screen.getByLabelText('Iz turi') as HTMLSelectElement).value).toBe('card_number');
    fireEvent.change(screen.getByLabelText('Nega saqlayapsiz?'), {
      target: { value: 'Oldindan pul so‘radi' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Firibgar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Egasi' }));
    fireEvent.change(screen.getByLabelText('Egasi'), { target: { value: 'Namunaviy Shaxs' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    await waitFor(() => expect(api.save).toHaveBeenCalled());
    const [id, payload] = api.save.mock.calls[0];
    expect(id).toBeNull();
    expect(payload.items).toHaveLength(2);
    expect(payload.items[0]).toMatchObject({ type: 'card_number', role: 'FRAUDSTER' });
    expect(payload.items[1]).toMatchObject({
      type: 'person',
      parent_key: payload.items[0].key,
    });
    await waitFor(() =>
      expect(useWatchNotesStore.getState().view).toEqual({ mode: 'view', id: 'n1' }),
    );
  });

  it('asks before throwing away typed text, but closes at once when untouched', async () => {
    show();
    fireEvent.change(screen.getByLabelText('Nega saqlayapsiz?'), { target: { value: 'Yarim' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(await screen.findByText('Saqlamasdan chiqilsinmi?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ha, chiqish' }));
    expect(await screen.findByText('yopiq')).toBeTruthy();

    cleanup();
    useWatchNotesStore.getState().open({ mode: 'edit', id: null, value: '' });
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Yopish' }));
    expect(screen.getByText('yopiq')).toBeTruthy();
  });
});
