import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { documentsApi } from '@/lib/api';

import { DocumentEditorModal } from './document-editor-modal';

const capturedEditorProps = vi.fn();

vi.mock('@onlyoffice/document-editor-react', () => ({
  DocumentEditor: (props: Record<string, unknown>) => {
    capturedEditorProps(props);
    return (
      <div
        data-testid="mock-onlyoffice-editor"
        data-editor-id={String(props.id ?? '')}
        data-server-url={String(props.documentServerUrl ?? '')}
      />
    );
  },
}));

describe('DocumentEditorModal', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    capturedEditorProps.mockClear();
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
    delete (window as unknown as { DocEditor?: unknown }).DocEditor;
    vi.restoreAllMocks();
  });

  const renderModal = (
    props: { isOpen?: boolean; documentId?: string | null; onClose?: () => void } = {},
  ) => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <DocumentEditorModal
          documentId={props.documentId ?? 'doc-1'}
          isOpen={props.isOpen ?? true}
          onClose={props.onClose ?? vi.fn()}
        />
      </QueryClientProvider>,
    );
  };

  it('uses /onlyoffice reverse proxy URL in production and :8084 on localhost', async () => {
    vi.spyOn(documentsApi, 'getConfig').mockResolvedValue({
      title: 'Sanksiya qarori',
      document: { permissions: { edit: true } },
      editorConfig: { mode: 'edit' },
    } as never);

    // 1) Production host (10.106.0.132:83) -> same-origin /onlyoffice proxy
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        protocol: 'http:',
        hostname: '10.106.0.132',
        origin: 'http://10.106.0.132:83',
      },
    });

    const r1 = renderModal();
    const editorProd = await screen.findByTestId('mock-onlyoffice-editor');
    expect(editorProd).toHaveAttribute('data-server-url', 'http://10.106.0.132:83/onlyoffice');
    r1.unmount();

    // 2) Local dev host -> http://localhost:8084
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        protocol: 'http:',
        hostname: 'localhost',
        origin: 'http://localhost:5173',
      },
    });

    renderModal();
    const editorDev = await screen.findByTestId('mock-onlyoffice-editor');
    expect(editorDev).toHaveAttribute('data-server-url', 'http://localhost:8084');
  });

  it('triggers forcesave on Ctrl+S in edit mode, blocks Ctrl+S in view mode, and disconnects connector on close', async () => {
    const serviceCommandMock = vi.fn();
    const disconnectMock = vi.fn();

    vi.spyOn(documentsApi, 'getConfig').mockResolvedValueOnce({
      title: 'Tahrirlanadigan hujjat',
      document: { permissions: { edit: true } },
      editorConfig: { mode: 'edit' },
    } as never);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <DocumentEditorModal documentId="doc-edit" isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>,
    );

    const editorEl = await screen.findByTestId('mock-onlyoffice-editor');
    const editorId = editorEl.getAttribute('data-editor-id')!;

    (window as unknown as { DocEditor: unknown }).DocEditor = {
      instances: {
        [editorId]: {
          serviceCommand: serviceCommandMock,
          createConnector: () => ({ disconnect: disconnectMock, executeMethod: vi.fn() }),
        },
      },
    };

    // Simulate ONLYOFFICE onDocumentReady so connector gets created
    const lastProps = capturedEditorProps.mock.calls[0]?.[0] as {
      events_onDocumentReady?: () => void;
    };
    act(() => {
      lastProps.events_onDocumentReady?.();
    });

    fireEvent.keyDown(window, { key: 's', code: 'KeyS', ctrlKey: true });
    expect(serviceCommandMock).toHaveBeenCalledWith('forcesave');

    // Closing modal disconnects connector cleanly
    rerender(
      <QueryClientProvider client={queryClient}>
        <DocumentEditorModal documentId="doc-edit" isOpen={false} onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(disconnectMock).toHaveBeenCalledTimes(1);
    });

    // Read-only mode must NOT trigger forcesave on Ctrl+S
    serviceCommandMock.mockClear();
    vi.spyOn(documentsApi, 'getConfig').mockResolvedValueOnce({
      title: 'Faqat ko‘rish hujjati',
      document: { permissions: { edit: false } },
      editorConfig: { mode: 'view' },
    } as never);

    renderModal({ documentId: 'doc-ro', isOpen: true });
    await screen.findByTestId('mock-onlyoffice-editor');
    fireEvent.keyDown(window, { key: 's', code: 'KeyS', ctrlKey: true });
    expect(serviceCommandMock).not.toHaveBeenCalled();
  });

  it('uses injected loadConfig / queryKeyPrefix instead of documentsApi (regional summaries)', async () => {
    const defaultSpy = vi.spyOn(documentsApi, 'getConfig');
    const loadConfig = vi.fn().mockResolvedValue({
      title: 'Viloyat svodkasi',
      document: { permissions: { edit: true } },
      editorConfig: { mode: 'edit' },
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <DocumentEditorModal
          documentId="sum-1"
          isOpen
          onClose={vi.fn()}
          loadConfig={loadConfig}
          queryKeyPrefix="regional-summary-config"
        />
      </QueryClientProvider>,
    );
    await screen.findByTestId('mock-onlyoffice-editor');
    expect(loadConfig).toHaveBeenCalledWith('sum-1');
    expect(defaultSpy).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(['regional-summary-config', 'sum-1'])).toBeDefined();
  });
});
