import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  loadApplicationDraft,
  saveApplicationDraft,
} from '@/components/applications/application-draft.storage';
import { apiClient } from '@/lib/axios';

import { ApplicationCreatePage } from './application-create-page';

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown> | null;
}

const originalAdapter = apiClient.defaults.adapter;
let calls: Call[] = [];
let extractResult: { amount: number | null; currency: string } | 'error';
let storedApp: Record<string, unknown>;

const fakeAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
  const url = config.url || '';
  const method = (config.method || 'get').toLowerCase();
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : null;
  calls.push({ method, url, body });
  const ok = (data: unknown) => ({ data, status: 200, statusText: 'OK', headers: {}, config });

  if (url === '/applications/extract-damage') {
    if (extractResult === 'error') throw new Error('network');
    return ok(extractResult);
  }
  if (url === '/applications/app-1') return ok(storedApp);
  if (method !== 'get') return ok({ id: 'app-new' });
  return ok([]);
};

const Page = ApplicationCreatePage;

function renderPage(path = '/applications/new') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/applications/new" element={<Page />} />
          <Route path="/applications/edit/:id" element={<Page />} />
          <Route path="*" element={<div>boshqa sahifa</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const fabula = () => document.querySelector<HTMLTextAreaElement>('#app-fabula')!;
const typeAndBlur = async (text: string) => {
  await act(async () => {
    fireEvent.change(fabula(), { target: { value: text } });
    fireEvent.blur(fabula());
  });
};
const extractCalls = () => calls.filter((c) => c.url === '/applications/extract-damage');
const saveCalls = () =>
  calls.filter((c) => c.method !== 'get' && /^\/applications(\/app-1)?$/.test(c.url));
const button = (name: string) => screen.getByRole('button', { name });

/** Zarardan boshqa majburiy maydonlar to'ldirilgan qoralama */
function seedDraft(extra: Record<string, unknown> = {}) {
  saveApplicationDraft(null, {
    v: 1,
    sourceId: 'src-1',
    citizenForm: {
      full_name: 'SINOV FUQARO',
      passport: '',
      phone_number: '',
      pinfl: '',
      address: '',
      birth_date: '',
      gender: 'male',
    },
    citizenDistrictId: 'd-1',
    citizenMahallaId: 'm-1',
    selectedDistrictId: 'd-1',
    districtForm: { name: 'Sinov tumani' },
    ...extra,
  } as never);
}

async function clickSave() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Arizani Saqlash/ }));
  });
}

async function confirmDialog() {
  const submit = Array.from(document.querySelectorAll('button')).find((b) =>
    /To‘ldirmasdan yaratish|Shu holatda saqlash|Majburiy maydonlarni/.test(b.textContent || ''),
  )!;
  await act(async () => {
    fireEvent.click(submit);
  });
}

beforeEach(() => {
  calls = [];
  extractResult = { amount: 5000000, currency: 'UZS' };
  storedApp = {
    id: 'app-1',
    application_number: '1',
    description: 'Kartadan 5 000 000 so‘m yechilgan',
    status: 'YANGI',
  };
  apiClient.defaults.adapter = fakeAdapter;
});

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
});

describe('Zarar tanlovi', () => {
  it('yangi arizani zarar javobsiz saqlamaydi', async () => {
    seedDraft();
    renderPage();
    await clickSave();

    const group = document.querySelector('[data-missing-field="damage"]')!;
    expect(group).not.toBeNull();
    await confirmDialog();
    expect(saveCalls()).toHaveLength(0);
  });

  it('bo‘sh yoqilgan bo‘limlar javob hisoblanmaydi', async () => {
    seedDraft({ hasFinancialLoss: true, hasNonCardDamage: true });
    renderPage();
    await clickSave();
    await confirmDialog();
    expect(saveCalls()).toHaveLength(0);
  });

  it.each([
    ['Zarar yo‘q', 'NONE'],
    ['Summasi noma’lum', 'UNKNOWN'],
  ])('"%s" tanlovi bilan saqlaydi', async (label, status) => {
    seedDraft();
    renderPage();
    await clickSave();
    const group = document.querySelector('[data-missing-field="damage"]')!;
    const choice = Array.from(group.querySelectorAll('button')).find(
      (b) => b.textContent === label,
    )!;
    await act(async () => {
      fireEvent.click(choice);
    });
    await confirmDialog();

    await waitFor(() => expect(saveCalls()).toHaveLength(1));
    expect(saveCalls()[0].body?.damage_status).toBe(status);
  });

  it('"Zararni kiritish" dialogni yopib, karta bo‘limini ochadi', async () => {
    seedDraft();
    renderPage();
    await clickSave();
    await act(async () => {
      fireEvent.click(button('Zararni kiritish'));
    });

    expect(document.querySelector('[data-missing-field="damage"]')).toBeNull();
    const switches = document.querySelectorAll('[data-agent-section="transfers"] [role="switch"]');
    expect(switches[0].getAttribute('aria-checked')).toBe('true');
    expect(saveCalls()).toHaveLength(0);
  });

  it('summa kiritilganda damage_status null yuboriladi', async () => {
    seedDraft({ damageStatus: 'UNKNOWN' });
    renderPage();
    await typeAndBlur('Zarar 5 000 000');
    expect(screen.queryByRole('button', { name: 'Qo‘shish' })).toBeNull();

    // tanlovni olib tashlab, taklifni qabul qilamiz, keyin saqlaymiz
    await act(async () => {
      fireEvent.click(button('Tozalash'));
    });
    await typeAndBlur('Zarar 5 000 000');
    await waitFor(() => button('Qo‘shish'));
    await act(async () => {
      fireEvent.click(button('Qo‘shish'));
    });
    await clickSave();
    await confirmDialog();

    await waitFor(() => expect(saveCalls()).toHaveLength(1));
    expect(saveCalls()[0].body?.damage_status).toBeNull();
    expect(saveCalls()[0].body?.damages).toEqual([
      { damage_type: 'OTHER', amount: 5000000, currency: 'UZS', order: 0 },
    ]);
  });

  it('tahrirlashda saqlashni to‘smaydi, faqat eslatma ko‘rsatadi', async () => {
    storedApp.description = 'Summasiz matn';
    renderPage('/applications/edit/app-1');
    await screen.findByText('Zarar ko‘rsatilmagan');
    await act(async () => {
      fireEvent.click(button('O‘zgarishlarni Saqlash'));
    });

    await waitFor(() => expect(saveCalls()).toHaveLength(1));
    expect(saveCalls()[0].body?.damage_status).toBeNull();
  });

  it('saqlangan tanlovni qaytaradi va taklif so‘ramaydi', async () => {
    storedApp.damage_status = 'NONE';
    renderPage('/applications/edit/app-1');
    await waitFor(() => expect(button('Zarar yo‘q')).toHaveAttribute('aria-pressed', 'true'));
    expect(extractCalls()).toHaveLength(0);
  });
});

describe('Qoralama', () => {
  it('tanlovni saqlaydi va tiklaydi', async () => {
    renderPage();
    await act(async () => {
      fireEvent.click(button('Summasi noma’lum'));
    });
    await waitFor(() => expect(loadApplicationDraft(null)?.damageStatus).toBe('UNKNOWN'));
  });

  it('yangi qoralamani tiklaydi', () => {
    seedDraft({ damageStatus: 'NONE' });
    renderPage();
    expect(button('Zarar yo‘q')).toHaveAttribute('aria-pressed', 'true');
  });

  it('eski (damageStatus siz) qoralamani ham ochadi', () => {
    seedDraft();
    renderPage();
    expect(fabula()).not.toBeNull();
    expect(button('Zarar yo‘q')).toHaveAttribute('aria-pressed', 'false');
    expect(button('Summasi noma’lum')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('Matndagi summa taklifi', () => {
  it('faqat bosilganda qo‘shadi va har bir matn uchun bir marta so‘raydi', async () => {
    renderPage();
    await typeAndBlur('Raqamsiz matn');
    expect(extractCalls()).toHaveLength(0);

    await typeAndBlur('Kartadan 5 000 000 ketgan');
    await screen.findByText(/Matnda 5 000 000 so‘m bor/);
    const damagesSwitch = () =>
      document.querySelector('[data-agent-section="damages"] [role="switch"]')!;
    expect(damagesSwitch().getAttribute('aria-checked')).toBe('false');
    await typeAndBlur('Kartadan 5 000 000 ketgan');
    expect(extractCalls()).toHaveLength(1);

    await act(async () => {
      fireEvent.click(button('Qo‘shish'));
    });
    expect(damagesSwitch().getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByText(/Matnda/)).toBeNull();
    expect(screen.getByDisplayValue('5 000 000')).toBeInTheDocument();
  });

  it('rad etilgan matnni qayta taklif qilmaydi', async () => {
    renderPage();
    await typeAndBlur('Zarar 5 000 000');
    await waitFor(() => button('Qo‘shish'));
    await act(async () => {
      fireEvent.click(button('Yo‘q'));
    });
    await typeAndBlur('Zarar 5 000 000');

    expect(screen.queryByText(/Matnda/)).toBeNull();
    expect(extractCalls()).toHaveLength(1);
  });

  it('so‘rov xatosini ko‘rsatmaydi', async () => {
    extractResult = 'error';
    renderPage();
    await typeAndBlur('Zarar 5 000 000');

    expect(extractCalls()).toHaveLength(1);
    expect(screen.queryByText(/Matnda/)).toBeNull();
    expect(document.body.textContent).not.toContain('xatolik');
  });

  it('zarari yo‘q mavjud ariza ochilganda taklif qiladi', async () => {
    renderPage('/applications/edit/app-1');
    await screen.findByText(/Matnda 5 000 000 so‘m bor/);
  });
});
