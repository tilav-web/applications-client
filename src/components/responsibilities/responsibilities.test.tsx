import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useMineFilter } from '@/hooks/use-mine-filter';
import { useUrlParam } from '@/hooks/use-url-param';
import {
  crimeMethodsApi,
  crimesApi,
  responsibilitiesApi,
  type ResponsibilityItem,
} from '@/lib/api';

import { MineFilterHint, MineFilterToggle } from './mine-filter';
import { MyResponsibilities } from './my-responsibilities';
import { ResponsibilityEditor } from './responsibility-editor';

const METHODS = [
  { id: 'm1', name: 'APK fayl', group_name: 'Firibgarlik' },
  { id: 'm2', name: 'Fishing', group_name: 'Firibgarlik' },
  { id: 'm3', name: 'Skimming', group_name: 'O‘g‘rilik' },
];
const CRIMES = { items: [{ id: 'c1', article: '168', title: 'Firibgarlik' }], meta: {} };
const adminRow: ResponsibilityItem = {
  entity_type: 'APPLICATION',
  criterion: 'CRIME_METHOD',
  crime_method_id: 'm1',
  source: 'ADMIN',
  label: 'APK fayl',
};

function Providers({ children, url = '/' }: { children: ReactNode; url?: string }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(crimeMethodsApi, 'getAllActive').mockResolvedValue(METHODS as never);
  vi.spyOn(crimesApi, 'getAll').mockResolvedValue(CRIMES as never);
});

describe('ResponsibilityEditor', () => {
  function Harness({
    initial = [],
    onValue,
  }: {
    initial?: ResponsibilityItem[];
    onValue: (v: ResponsibilityItem[]) => void;
  }) {
    const [value, setValue] = useState(initial);
    return (
      <ResponsibilityEditor
        value={value}
        onChange={(v) => {
          setValue(v);
          onValue(v);
        }}
      />
    );
  }

  it('selects a whole group, an amount and repeats, then copies them to the other kinds', async () => {
    const onValue = vi.fn();
    render(
      <Providers>
        <Harness onValue={onValue} />
      </Providers>,
    );
    await screen.findByText('Fishing');

    fireEvent.click(screen.getByRole('button', { name: 'Hammasini belgilash' }));
    fireEvent.click(screen.getByRole('button', { name: '50 mln' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Takroriy murojaat yoki karta' }));
    expect(onValue).toHaveBeenLastCalledWith([
      { entity_type: 'APPLICATION', criterion: 'CRIME_METHOD', crime_method_id: 'm1' },
      { entity_type: 'APPLICATION', criterion: 'CRIME_METHOD', crime_method_id: 'm2' },
      { entity_type: 'APPLICATION', criterion: 'MIN_AMOUNT', min_amount: 50_000_000 },
      { entity_type: 'APPLICATION', criterion: 'REPEAT' },
    ]);

    const copy = screen.getByRole('button', { name: 'Boshqa turlarga nusxalash' });
    fireEvent.click(copy);
    const last = onValue.mock.lastCall![0] as ResponsibilityItem[];
    expect(last).toHaveLength(12);
    expect(last.filter((r) => r.entity_type === 'DETECTED_CRIME')).toHaveLength(4);
    expect(copy).toBeDisabled();
  });

  it('replaces the typed amount instead of adding a second limit and clears it', async () => {
    const onValue = vi.fn();
    render(
      <Providers>
        <Harness onValue={onValue} />
      </Providers>,
    );
    const input = await screen.findByLabelText('Zarar shu summadan yuqori (so‘m)');
    fireEvent.change(input, { target: { value: '7 500 000' } });
    fireEvent.click(screen.getByRole('button', { name: '10 mln' }));
    expect(onValue).toHaveBeenLastCalledWith([
      { entity_type: 'APPLICATION', criterion: 'MIN_AMOUNT', min_amount: 10_000_000 },
    ]);
    fireEvent.change(input, { target: { value: '' } });
    expect(onValue).toHaveBeenLastCalledWith([]);
  });

  it('keeps an inactive selected method visible so it can be removed', async () => {
    const onValue = vi.fn();
    render(
      <Providers>
        <Harness
          onValue={onValue}
          initial={[{ ...adminRow, crime_method_id: 'gone', label: 'Eski usul' }]}
        />
      </Providers>,
    );
    fireEvent.click(await screen.findByLabelText('Eski usul'));
    expect(onValue).toHaveBeenLastCalledWith([]);
  });
});

describe('MyResponsibilities', () => {
  it('warns before changing an admin row and saves only after confirmation', async () => {
    vi.spyOn(responsibilitiesApi, 'getMine').mockResolvedValue({ items: [adminRow] });
    const save = vi
      .spyOn(responsibilitiesApi, 'saveMine')
      .mockRejectedValueOnce({
        response: { status: 409, data: { code: 'ADMIN_RESPONSIBILITY', items: [adminRow] } },
      })
      .mockResolvedValueOnce({ items: [] });
    render(
      <Providers>
        <MyResponsibilities />
      </Providers>,
    );

    fireEvent.click(await screen.findByRole('checkbox', { name: /APK fayl/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Bu mas’uliyatlarni admin sizga belgilagan');
    expect(dialog).toHaveTextContent('Murojaatlar: APK fayl');
    expect(save).toHaveBeenLastCalledWith([], false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Baribir o‘zgartirish' }));
    await waitFor(() => expect(save).toHaveBeenLastCalledWith([], true));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('cancelling the warning keeps the draft and saves nothing', async () => {
    vi.spyOn(responsibilitiesApi, 'getMine').mockResolvedValue({ items: [adminRow] });
    const save = vi.spyOn(responsibilitiesApi, 'saveMine').mockRejectedValue({
      response: { status: 409, data: { code: 'ADMIN_RESPONSIBILITY', items: [adminRow] } },
    });
    render(
      <Providers>
        <MyResponsibilities />
      </Providers>,
    );
    const box = await screen.findByRole('checkbox', { name: /APK fayl/ });
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bekor qilish' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Saqlanmagan o‘zgarish bor')).toBeInTheDocument();
  });
});

describe('“Menga tegishli” filter', () => {
  function Page() {
    const [page] = useUrlParam('page', 1);
    const { mine, setMine, mineParam } = useMineFilter();
    const navigate = useNavigate();
    return (
      <>
        <MineFilterToggle mine={mine} onChange={setMine} />
        <MineFilterHint mine={mine} entity="CRIMINAL_CASE" />
        <button onClick={() => navigate('/?district_id=d1&mine=1')}>xabar havolasi</button>
        <output>{`${page}|${mineParam ?? '-'}|${useLocation().search}`}</output>
      </>
    );
  }

  it('lives in the URL, keeps other params and returns to the first page', async () => {
    vi.spyOn(responsibilitiesApi, 'getMine').mockResolvedValue({ items: [] });
    render(
      <Providers url="/?district_id=d1">
        <Page />
      </Providers>,
    );
    const toggle = screen.getByRole('button', { name: 'Menga tegishli' });
    fireEvent.click(toggle);
    expect(await screen.findByText('1|1|?district_id=d1&mine=1')).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(await screen.findByText('1|-|?district_id=d1')).toBeInTheDocument();
  });

  it('reacts to a notification link while the page is already open', async () => {
    vi.spyOn(responsibilitiesApi, 'getMine').mockResolvedValue({ items: [] });
    render(
      <Providers>
        <Page />
      </Providers>,
    );
    fireEvent.click(screen.getByText('xabar havolasi'));
    expect(await screen.findByText('1|1|?district_id=d1&mine=1')).toBeInTheDocument();
  });

  it('explains an empty list only when this kind has no responsibility', async () => {
    vi.spyOn(responsibilitiesApi, 'getMine').mockResolvedValue({ items: [adminRow] });
    const { rerender } = render(
      <Providers>
        <MineFilterHint mine entity="CRIMINAL_CASE" />
      </Providers>,
    );
    expect(await screen.findByRole('link', { name: 'Mas’uliyatni belgilash' })).toHaveAttribute(
      'href',
      '/profile?tab=notifications',
    );
    rerender(
      <Providers>
        <MineFilterHint mine entity="APPLICATION" />
      </Providers>,
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
