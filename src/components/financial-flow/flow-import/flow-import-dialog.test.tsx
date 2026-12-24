import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FlowEdgeView, FlowPreviewResult } from '@/lib/api/flow-import';

import FlowImportDialog from './flow-import-dialog';

const api = vi.hoisted(() => ({
  preview: vi.fn(),
  previewPage: vi.fn(),
  revalidate: vi.fn(),
  commit: vi.fn(),
  listBatches: vi.fn(),
  rollback: vi.fn(),
}));

vi.mock('@/lib/api/flow-import', () => ({ flowImportApi: api }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const ROOT = '8600123412341234';
const MID = '9860123412341235';

function edge(over: Partial<FlowEdgeView>): FlowEdgeView {
  return {
    id: 'r3g1',
    depth: 0,
    parentId: null,
    fromCard: ROOT,
    fromCardRaw: ROOT,
    targetKind: 'CARD',
    toCard: MID,
    targetLabel: null,
    targetRaw: MID,
    amount: 2758000,
    amountRaw: '2 758 000,00',
    currency: 'UZS',
    at: '2026-11-08T15:54:53+05:00',
    atRaw: '2026-11-08 15:54:53',
    atPrecision: 'second',
    terminal: null,
    merchantId: null,
    description: null,
    provider: null,
    providerGuessed: false,
    note: null,
    occurrences: 1,
    duplicateRows: [],
    sourceRef: {
      sheet: 'Sheet1',
      row: 3,
      cells: [
        { field: 'card_from', cell: 'A3', raw: ROOT },
        { field: 'amount', cell: 'B3', raw: '2 758 000,00' },
      ],
    },
    excluded: false,
    edited: {},
    rootCard: ROOT,
    status: 'new',
    match: { status: 'new', exact: null, similar: [] },
    linkTransferId: null,
    decision: null,
    applicationId: null,
    isTransit: false,
    ...over,
  };
}

function makeResult(over: Partial<FlowPreviewResult> = {}): FlowPreviewResult {
  const edges = [
    edge({}),
    edge({
      id: 'r3g2',
      depth: 1,
      parentId: 'r3g1',
      fromCard: MID,
      toCard: null,
      targetKind: 'CASH',
      targetLabel: 'Bankomat',
      amount: 1000000,
      isTransit: true,
      sourceRef: {
        sheet: 'Sheet1',
        row: 3,
        cells: [{ field: 'amount', cell: 'H3', raw: '1 000 000' }],
      },
    }),
  ];
  return {
    previewId: '11111111-1111-4111-8111-111111111111',
    expiresAt: '2026-12-22T12:00:00Z',
    source: { kind: 'xlsx', fileName: 'oqim.xlsx', sha256: 'abc', size: 10 },
    sheets: [
      {
        name: 'Sheet1',
        rowCount: 3,
        colCount: 8,
        cells: [
          [2, 1, 'Karta 1'],
          [3, 1, ROOT],
          [3, 2, '2 758 000,00'],
          [3, 8, '1 000 000'],
        ],
        merges: [],
        chainRows: [3, 3],
      },
    ],
    roots: [ROOT],
    nodes: [{ card: ROOT, bank: 'Xalq banki', isRoot: true, note: null }],
    owners: [],
    registry: [],
    edges,
    cards: {},
    banks: {},
    ownerMatches: {},
    terminalsKnown: [],
    merchantsKnown: [],
    providersKnown: [],
    rootSuggestions: {
      [ROOT]: [
        {
          id: 'app-1',
          number: 'A-1',
          date: null,
          citizenName: 'Aliyev Vali',
          districtId: null,
          districtName: null,
          matchedBy: 'victim-card',
        },
      ],
    },
    rootApplications: {},
    fileImported: null,
    issues: [],
    summary: {
      total: 2,
      toCreate: 2,
      toLink: 0,
      similarPending: 0,
      withErrors: 0,
      excluded: 0,
      warnings: 0,
      newCards: 2,
      existingCards: 0,
      newBanks: 0,
      newCitizens: 0,
      linkedCitizens: 0,
      ownerConflicts: 0,
      totalAmount: 2758000,
      applications: 0,
    },
    blockers: [],
    canCommit: true,
    pdf: null,
    ...over,
  };
}

function renderDialog(props: { applicationId?: string; applicationNumber?: string } = {}) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <FlowImportDialog open onOpenChange={onOpenChange} {...props} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { onOpenChange };
}

function dropFile(name = 'oqim.xlsx') {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('file input not found');
  const file = new File(['PK'], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  fireEvent.change(input, { target: { files: [file] } });
  return file;
}

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  URL.createObjectURL = vi.fn(() => 'blob:page');
  URL.revokeObjectURL = vi.fn();
});

function makePdfResult(): FlowPreviewResult {
  const base = makeResult();
  const pdfEdges = base.edges.map((e, i) => ({
    ...e,
    id: `b${i + 2}`,
    parentId: i === 0 ? null : 'b2',
    sourceRef: {
      sheet: 'PDF',
      row: i + 2,
      cells: [
        {
          field: 'amount',
          cell: `#${i + 2}`,
          raw: i === 0 ? '2 758 000' : '1 000 000',
          rect: [0, 1500, 300 + i * 200, 200, 40] as [number, number, number, number, number],
          confidence: i === 0 ? 96 : 52,
        },
      ],
    },
  }));
  return {
    ...base,
    source: { kind: 'pdf', fileName: 'oqim.pdf', sha256: 'pdf', size: 10 },
    sheets: [],
    edges: pdfEdges,
    pdf: {
      pages: [{ index: 0, width: 2104, height: 1200 }],
      blocks: [
        {
          index: 0,
          page: 0,
          x: 40,
          y: 20,
          w: 2024,
          h: 120,
          kind: 'header',
          depth: -1,
          edgeId: null,
          card: null,
        },
        {
          index: 1,
          page: 0,
          x: 40,
          y: 160,
          w: 2024,
          h: 120,
          kind: 'root',
          depth: 0,
          edgeId: null,
          card: ROOT,
        },
        {
          index: 2,
          page: 0,
          x: 136,
          y: 300,
          w: 1928,
          h: 160,
          kind: 'transfer',
          depth: 1,
          edgeId: 'b2',
          card: MID,
        },
        {
          index: 3,
          page: 0,
          x: 232,
          y: 500,
          w: 1832,
          h: 160,
          kind: 'transfer',
          depth: 2,
          edgeId: 'b3',
          card: null,
        },
      ],
    },
  };
}

afterEach(() => {
  cleanup();
  for (const fn of Object.values(api)) fn.mockReset();
});

beforeEach(() => {
  // Avtomatik biriktirishdan keyingi qayta tekshiruv — preview qaytargan natijaning o'zi
  api.revalidate.mockImplementation(() => api.preview.mock.results[0]?.value);
});

describe('FlowImportDialog', () => {
  it('uploads an Excel file and shows what will be written next to the file', async () => {
    api.listBatches.mockResolvedValue([]);
    api.preview.mockResolvedValue(makeResult());
    renderDialog();

    const file = dropFile();
    expect(await screen.findByText('Bazaga shunday yoziladi')).toBeInTheDocument();
    expect(api.preview).toHaveBeenCalledWith(file, {});
    // Ariza konteksti yo'q, lekin jabrlanuvchi kartasiga bitta ariza mos — avtomatik tanlanadi
    expect(api.revalidate).toHaveBeenCalledWith(makeResult().previewId, {
      rootAssignments: { [ROOT]: 'app-1' },
    });
    expect(screen.getByText('2 yangi yaratiladi')).toBeInTheDocument();
    // Fayl nusxasidagi katak ko'rinadi
    expect(screen.getAllByText('2 758 000,00').length).toBeGreaterThan(0);
  });

  it('rejects files other than .xlsx / .pdf without calling the server', async () => {
    api.listBatches.mockResolvedValue([]);
    renderDialog();
    dropFile('oqim.docx');
    await waitFor(() => expect(api.preview).not.toHaveBeenCalled());
    expect(screen.queryByText('Bazaga shunday yoziladi')).not.toBeInTheDocument();
  });

  it('shows the PDF image with numbered blocks and links blocks to transfers', async () => {
    api.listBatches.mockResolvedValue([]);
    api.preview.mockResolvedValue(makePdfResult());
    api.previewPage.mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
    renderDialog();

    const file = dropFile('oqim.pdf');
    expect(await screen.findByText('Bazaga shunday yoziladi')).toBeInTheDocument();
    expect(api.preview).toHaveBeenCalledWith(file, {});
    await waitFor(() => expect(api.previewPage).toHaveBeenCalledWith(makePdfResult().previewId, 0));
    // Har blok raqamlangan ramka bo'lib chiziladi
    await waitFor(() => expect(document.querySelectorAll('[data-block]').length).toBe(4));
    // Ro'yxatda qator emas, blok raqami
    expect(screen.getByText('3-b')).toBeInTheDocument();

    // Blokni bosish → mos o'tkazma tanlanadi va past ishonchli maydon ko'rinadi
    const block = document.querySelector<HTMLElement>('[data-block="3"]');
    if (!block) throw new Error('block overlay not found');
    fireEvent.click(block);
    const row = document.querySelector<HTMLElement>('[data-edge-id="b3"]');
    if (!row) throw new Error('edge row not found');
    expect(await within(row).findByText('PDF dan o‘qilgan joylar:')).toBeInTheDocument();
    expect(within(row).getByText(/52%/)).toBeInTheDocument();
  });

  it('pre-assigns the root to the current application when opened from an application', async () => {
    api.listBatches.mockResolvedValue([]);
    api.preview.mockResolvedValue(makeResult());
    api.revalidate.mockResolvedValue(makeResult());
    renderDialog({ applicationId: 'app-1', applicationNumber: 'A-1' });

    dropFile();
    await screen.findByText('Bazaga shunday yoziladi');
    expect(api.revalidate).toHaveBeenCalledWith(makeResult().previewId, {
      rootAssignments: { [ROOT]: 'app-1' },
    });
    expect(screen.getByRole('combobox')).toHaveValue('app-1');
  });

  it('excluding a row revalidates with the excluded id (debounced)', async () => {
    api.listBatches.mockResolvedValue([]);
    api.preview.mockResolvedValue(makeResult());
    api.revalidate.mockResolvedValue(makeResult());
    renderDialog();
    dropFile();
    await screen.findByText('Bazaga shunday yoziladi');

    const row = document.querySelector<HTMLElement>('[data-edge-id="r3g2"]');
    if (!row) throw new Error('edge row not found');
    fireEvent.click(within(row).getAllByRole('button')[0]);
    fireEvent.click(await within(row).findByText('Importdan chiqarish'));

    await waitFor(() => expect(api.revalidate).toHaveBeenCalledTimes(2), { timeout: 2000 });
    expect(api.revalidate.mock.calls[1][1]).toMatchObject({ excludedEdgeIds: ['r3g2'] });
  });

  it('blocks saving when the same file was already imported', async () => {
    api.listBatches.mockResolvedValue([]);
    api.preview.mockResolvedValue(
      makeResult({
        fileImported: {
          batchId: 'b1',
          createdAt: '2026-12-20T10:00:00Z',
          createdBy: 'Karimov',
          transferCount: 12,
        },
        blockers: ['Bu fayl allaqachon yuklangan'],
        canCommit: false,
      }),
    );
    renderDialog();
    dropFile();
    await screen.findByText('Bazaga shunday yoziladi');

    expect(screen.getByText(/allaqachon\s+yuklangan \(12 o‘tkazma\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bazaga saqlash/ })).toBeDisabled();
  });

  it('commits after confirmation and shows the result with a rollback option', async () => {
    api.listBatches.mockResolvedValue([]);
    api.preview.mockResolvedValue(makeResult());
    api.commit.mockResolvedValue({
      batchId: 'batch-1',
      created: 2,
      linked: 0,
      excluded: 0,
      cardsCreated: 2,
      citizensCreated: 0,
      applicationIds: [],
    });
    renderDialog();
    dropFile();
    await screen.findByText('Bazaga shunday yoziladi');

    fireEvent.click(screen.getByRole('button', { name: /Bazaga saqlash/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ha, saqlash' }));

    await waitFor(() => expect(api.commit).toHaveBeenCalledTimes(1));
    expect(api.commit.mock.calls[0][0]).toBe(makeResult().previewId);
    expect(await screen.findByText('Import saqlandi.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Importni bekor qilish/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Grafda ko‘rish/ })).toBeInTheDocument();
  });

  it('lists recent imports and rolls one back after confirmation', async () => {
    api.listBatches.mockResolvedValue([
      {
        id: 'batch-9',
        file_name: 'eski.xlsx',
        source_kind: 'xlsx',
        mode: 'FREE',
        status: 'COMMITTED',
        stats: { created: 5 },
        created_at: '2026-12-20T10:00:00Z',
        application_id: null,
        application_number: null,
        rolled_back_at: null,
        created_by_name: 'Karimov',
      },
    ]);
    api.rollback.mockResolvedValue({ ok: true, applications: 0 });
    renderDialog();

    fireEvent.click(await screen.findByRole('button', { name: 'Bekor qilish' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ha, bekor qilish' }));
    await waitFor(() => expect(api.rollback).toHaveBeenCalledWith('batch-9'));
  });
});
