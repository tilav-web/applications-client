import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ preview: vi.fn(), upload: vi.fn() }));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<object>()),
  criminalCasesApi: { previewImportExcel: api.preview },
  importJobsApi: { uploadAndEnqueue: api.upload },
}));

import type { ImportJobEntityType, ImportJobState } from '@/lib/api/import-jobs';
import { useImportJobsStore } from '@/store/use-import-jobs-store';

import { UnifiedExcelImportDialog } from './unified-excel-import-dialog';

const job = (over: Partial<ImportJobState>) =>
  ({
    jobId: 'j1',
    entityType: 'CRIMINAL_CASES',
    fileName: 'hisobot.xlsx',
    status: 'COMPLETED',
    percent: 100,
    elapsedMs: 1000,
    createdCount: 1,
    updatedCount: 0,
    skippedCount: 0,
    errorCount: 0,
    caseNumberChangedCount: 0,
    ...over,
  }) as ImportJobState;

const show = (type: ImportJobEntityType) => {
  useImportJobsStore.getState().openDialogFor(type);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <UnifiedExcelImportDialog />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
const pick = () =>
  fireEvent.change(document.querySelector('input[type=file]')!, {
    target: { files: [new File(['x'], 'hisobot.xlsx')] },
  });
const uploadButton = () =>
  screen.getByRole('button', { name: /Navbatga qo‘yish/ }) as HTMLButtonElement;

beforeEach(() => {
  api.preview.mockReset().mockResolvedValue({
    detectedHeaderRow: 5,
    totalRows: 12,
    articles: [
      { key: '169-modda', label: '169-modda', count: 9, existingCaseCount: 0 },
      { key: '278/8-modda', label: '278/8-modda', count: 3, existingCaseCount: 1 },
    ],
  });
  api.upload.mockReset().mockResolvedValue(job({ status: 'QUEUED' }));
});
afterEach(() => {
  cleanup();
  useImportJobsStore.getState().reset();
});

describe('UnifiedExcelImportDialog', () => {
  it('sends the ticked articles of a criminal case report to detected crimes', async () => {
    show('CRIMINAL_CASES');
    pick();
    expect(uploadButton().disabled).toBe(true);
    fireEvent.click(await screen.findByRole('checkbox', { name: /278\/8-modda/ }));
    // 3 qatordan 1 tasi avval jinoyat ishi bo'lib yozilgan
    expect(screen.getByText('2 ta')).toBeTruthy();
    expect(screen.getByText(/1 ta yozuv avval/)).toBeTruthy();

    fireEvent.click(uploadButton());
    await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(1));
    expect(api.upload.mock.calls[0][1]).toBe('CRIMINAL_CASES');
    expect(api.upload.mock.calls[0][2].detectedArticles).toEqual(['278/8-modda']);
  });

  it('does not allow the upload when the articles cannot be read', async () => {
    api.preview.mockRejectedValue(new Error('buzilgan'));
    show('CRIMINAL_CASES');
    pick();
    await screen.findByText(/Faylni o‘qib bo‘lmadi/);
    expect(uploadButton().disabled).toBe(true);
  });

  it('asks nothing about articles for applications', () => {
    show('APPLICATIONS');
    pick();
    expect(api.preview).not.toHaveBeenCalled();
    expect(uploadButton().disabled).toBe(false);
  });

  it('shows how many rows went to detected crimes', () => {
    useImportJobsStore
      .getState()
      .upsertJob(
        job({ details: { detectedCrimes: { created: 4, updated: 2 }, crossTableConflicts: 1 } }),
      );
    useImportJobsStore.getState().openJobDialog('j1');
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <UnifiedExcelImportDialog />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByText('4 ta yangi')).toBeTruthy();
    expect(screen.getByText(/1 ta qator boshqa bo‘limda/)).toBeTruthy();
  });
});
