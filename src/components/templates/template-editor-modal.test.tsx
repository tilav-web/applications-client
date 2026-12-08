import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { templatesApi } from '@/lib/api';

import { TemplateEditorModal } from './template-editor-modal';

const capturedTemplateProps = vi.fn();

vi.mock('@onlyoffice/document-editor-react', () => ({
  DocumentEditor: (props: Record<string, unknown>) => {
    capturedTemplateProps(props);
    return (
      <div
        data-testid="mock-template-editor"
        data-editor-id={String(props.id ?? '')}
        data-server-url={String(props.documentServerUrl ?? '')}
      />
    );
  },
}));

describe('TemplateEditorModal', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    capturedTemplateProps.mockClear();
    vi.spyOn(templatesApi, 'getVariables').mockResolvedValue([] as never);
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
    delete (window as unknown as { DocEditor?: unknown }).DocEditor;
    vi.restoreAllMocks();
  });

  it('routes ONLYOFFICE URL to /onlyoffice in production and blocks Ctrl+S when template is read-only', async () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        ...originalLocation,
        protocol: 'http:',
        hostname: '10.106.0.132',
        origin: 'http://10.106.0.132:83',
      },
    });

    const getConfigSpy = vi.spyOn(templatesApi, 'getConfig').mockResolvedValue({
      templateName: 'Prokuratura xati',
      templateScope: 'APPLICATION_SINGLE',
      document: { permissions: { edit: false } },
      editorConfig: { mode: 'view' },
    } as never);

    const serviceCommandMock = vi.fn();
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <TemplateEditorModal
          templateId="tpl-1"
          initialVariant="krill"
          isOpen={true}
          onClose={vi.fn()}
        />
      </QueryClientProvider>,
    );

    const editor = await screen.findByTestId('mock-template-editor');
    expect(editor).toHaveAttribute('data-server-url', 'http://10.106.0.132:83/onlyoffice');
    expect(getConfigSpy).toHaveBeenCalledWith('tpl-1', 'krill');

    const editorId = editor.getAttribute('data-editor-id')!;
    (window as unknown as { DocEditor: unknown }).DocEditor = {
      instances: { [editorId]: { serviceCommand: serviceCommandMock } },
    };

    fireEvent.keyDown(window, { key: 's', code: 'KeyS', ctrlKey: true });
    expect(serviceCommandMock).not.toHaveBeenCalled();
  });
});
