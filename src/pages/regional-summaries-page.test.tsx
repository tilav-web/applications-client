import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { regionalSummariesApi } from '@/lib/api';
import { renderAt } from '@/test/url-router';

import { RegionalSummariesPage } from './regional-summaries-page';

const permissions = { isAdmin: false };
vi.mock('@/hooks/use-permissions', () => ({
  usePermissions: () => permissions,
}));

// Og'ir ONLYOFFICE modali o'rniga oddiy stub: faqat ochilgan hujjat va yopish tugmasi
vi.mock('@/components/documents/document-editor-modal', () => ({
  DocumentEditorModal: ({ documentId, onClose }: { documentId: string; onClose: () => void }) => (
    <div data-testid="editor">
      editor:{documentId}
      <button type="button" onClick={onClose}>
        close-editor
      </button>
    </div>
  ),
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

const LIST = {
  data: [
    {
      id: 's1',
      title: 'Dekabr svodkasi',
      summary_date: '2026-12-14',
      current_version: 3,
      file_name: 'dekabr.docx',
      size: 2048,
      created_by_id: 'u1',
      uploader_name: 'Valiyev Ali',
      uploader_district: 'Chilonzor',
      created_at: '2026-12-14T05:00:00.000Z',
      updated_at: '2026-12-14T06:00:00.000Z',
    },
  ],
  meta: { total: 1, page: 1, limit: 20, total_pages: 1 },
};

function renderPage(initialEntries: string[] = ['/regional-summaries']) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries} initialIndex={initialEntries.length - 1}>
        <RegionalSummariesPage />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('RegionalSummariesPage', () => {
  beforeEach(() => {
    permissions.isAdmin = false;
    vi.spyOn(regionalSummariesApi, 'list').mockResolvedValue(LIST);
    vi.spyOn(regionalSummariesApi, 'uploaders').mockResolvedValue([
      { id: 'u1', name: 'Valiyev Ali' },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the list with uploader, district and version', async () => {
    renderPage();
    expect(await screen.findByText('Dekabr svodkasi')).toBeInTheDocument();
    expect(screen.getByText('14.12.2026')).toBeInTheDocument();
    expect(screen.getByText('Valiyev Ali')).toBeInTheDocument();
    expect(screen.getByText('Chilonzor')).toBeInTheDocument();
    expect(screen.getByText(/v3/)).toBeInTheDocument();
  });

  it('opening a summary puts it in the URL and closing returns to the list entry', async () => {
    renderPage(['/dashboard', '/regional-summaries']);
    fireEvent.click(await screen.findByRole('button', { name: 'Dekabr svodkasi' }));
    expect(await screen.findByTestId('editor')).toHaveTextContent('editor:s1');
    expect(screen.getByTestId('location')).toHaveTextContent('/regional-summaries?doc=s1');

    fireEvent.click(screen.getByRole('button', { name: 'close-editor' }));
    await waitFor(() => expect(screen.queryByTestId('editor')).not.toBeInTheDocument());
    // Tarixda orqaga qaytildi: ro'yxat sahifasi, bosh sahifa emas
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/regional-summaries$/);
  });

  it('reopens the editor from the URL after reload and closing keeps the user on the list', async () => {
    renderPage(['/regional-summaries?doc=s1']);
    expect(await screen.findByTestId('editor')).toHaveTextContent('editor:s1');

    fireEvent.click(screen.getByRole('button', { name: 'close-editor' }));
    await waitFor(() => expect(screen.queryByTestId('editor')).not.toBeInTheDocument());
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/regional-summaries$/);
  });

  it('non-admin does not see the uploader filter and never requests uploaders', async () => {
    renderPage();
    await screen.findByText('Dekabr svodkasi');
    expect(screen.queryByLabelText('Yuklagan xodim')).not.toBeInTheDocument();
    expect(regionalSummariesApi.uploaders).not.toHaveBeenCalled();
    const call = vi.mocked(regionalSummariesApi.list).mock.calls[0][0];
    expect(call.uploader_id).toBeUndefined();
  });

  it('admin sees the uploader filter and it is sent to the API', async () => {
    permissions.isAdmin = true;
    renderPage();
    const select = await screen.findByLabelText('Yuklagan xodim');
    await screen.findByRole('option', { name: 'Valiyev Ali' });
    fireEvent.change(select, { target: { value: 'u1' } });
    await waitFor(() =>
      expect(vi.mocked(regionalSummariesApi.list).mock.calls.at(-1)?.[0].uploader_id).toBe('u1'),
    );
  });

  it('upload dialog rejects non-docx files and does not call the API', async () => {
    const upload = vi.spyOn(regionalSummariesApi, 'upload').mockResolvedValue(LIST.data[0]);
    renderPage();
    await screen.findByText('Dekabr svodkasi');
    fireEvent.click(screen.getByRole('button', { name: /Yangi svodka/ }));

    const input = await screen.findByTestId('summary-file-input');
    const bad = new File(['x'], 'hisobot.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [bad] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('.docx');

    fireEvent.click(screen.getByRole('button', { name: 'Yuklash' }));
    expect(upload).not.toHaveBeenCalled();
  });

  it('upload dialog defaults the title to the file name and submits', async () => {
    const upload = vi.spyOn(regionalSummariesApi, 'upload').mockResolvedValue(LIST.data[0]);
    renderPage();
    await screen.findByText('Dekabr svodkasi');
    fireEvent.click(screen.getByRole('button', { name: /Yangi svodka/ }));

    const input = await screen.findByTestId('summary-file-input');
    const good = new File(['PK'], 'Haftalik svodka.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    fireEvent.change(input, { target: { files: [good] } });
    expect(await screen.findByLabelText('Sarlavha')).toHaveValue('Haftalik svodka');
    expect(screen.getByLabelText('Svodka sanasi')).toHaveValue(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date()),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Yuklash' }));
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(upload.mock.calls[0][0]).toMatchObject({ file: good, title: 'Haftalik svodka' });
  });

  it('upload dialog rejects files over 25 MB', async () => {
    renderPage();
    await screen.findByText('Dekabr svodkasi');
    fireEvent.click(screen.getByRole('button', { name: /Yangi svodka/ }));
    const input = await screen.findByTestId('summary-file-input');
    const big = new File(['x'], 'katta.docx');
    Object.defineProperty(big, 'size', { value: 26 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [big] } });
    expect(await screen.findByRole('alert')).toHaveTextContent('25 MB');
  });

  it('reads filters from the URL, writes a choice and restores it on back', async () => {
    const view = renderAt(
      <RegionalSummariesPage />,
      '/regional-summaries?search=abc&page=2&date_from=2026-01-01',
    );
    const lastParams = () => vi.mocked(regionalSummariesApi.list).mock.calls.at(-1)?.[0];
    await waitFor(() => expect(regionalSummariesApi.list).toHaveBeenCalledTimes(1));
    expect(lastParams()).toMatchObject({ search: 'abc', page: 2, date_from: '2026-01-01' });

    fireEvent.change(screen.getByLabelText('Sanagacha'), { target: { value: '2026-02-01' } });
    await waitFor(() => expect(view.params().get('date_to')).toBe('2026-02-01'));
    expect(view.params().has('page')).toBe(false);
    await view.back();
    expect(view.params().get('page')).toBe('2');
    expect(view.params().has('date_to')).toBe(false);
  });
});
