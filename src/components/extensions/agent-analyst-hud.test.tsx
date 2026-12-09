import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerAgentPageController } from '@/lib/agent/page-registry';
import * as siteManifest from '@/lib/agent/site-manifest';
import { agentApi } from '@/lib/api/agent';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

import { AgentAnalystHud } from './agent-analyst-hud';

vi.mock('@/lib/agent/offline-fallback', () => ({
  resolveOfflineBrowserIntent: vi.fn(() => ({
    matched: true,
    action: 'reply',
    reply: 'Statistika tayyorlandi',
    route: null,
  })),
}));

vi.mock('@/lib/agent/analyst-engine', () => ({
  runAnalystQuery: vi.fn().mockResolvedValue({
    topic: 'Arizalar tahlili',
    summary: 'Jami 12 ta ariza topildi',
    kpis: [{ label: 'Jami', value: '12', tone: 'primary' }],
    highlights: ['Qarshi sh. yetakchi'],
    links: [],
  }),
}));

describe('AgentAnalystHud', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    useAuthStore.setState({
      isAuthenticated: true,
      user: {
        id: 'u-1',
        username: 'admin',
        role: 'SUPER_ADMIN',
        is_root: true,
        profile: null,
      },
    });
    useAgentHudStore.setState({
      connected: false,
      panelOpen: true,
      expanded: false,
      status: 'ready',
      wakeWord: 'E-Cyber',
      lastHeardText: null,
      entries: [
        {
          id: 'turn-1',
          question: 'Arizalarni ko‘rsat',
          topic: 'Arizalar natijasi',
          summary: '2 ta havola tekshiruvi',
          kpis: [{ label: 'Topildi', value: '2', tone: 'primary' }],
          highlights: ['Asosiy ariza'],
          links: [
            { label: 'Xavfsiz ariza', route: '/applications/11111111-1111-4111-8111-111111111111' },
            { label: 'Xavfli XSS havola', route: 'javascript:alert(1)' },
            { label: 'Tashqi domen', route: '//evil.example/phish' },
          ],
          mode: 'facts',
          loading: false,
          error: undefined,
          createdAt: Date.now(),
        },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderHud = (qc?: QueryClient) => {
    const queryClient =
      qc ??
      new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={<AgentAnalystHud />} />
            <Route
              path="/applications/11111111-1111-4111-8111-111111111111"
              element={
                <>
                  <div>APPLICATION 123 DETAIL</div>
                  <AgentAnalystHud />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  it('renders only safe internal routes, navigates on click, and closes HUD panel cleanly', async () => {
    const user = userEvent.setup();
    renderHud();

    expect(screen.getByLabelText('E-Cyber AI Agent Chati')).toBeInTheDocument();
    expect(screen.getByText('Xavfsiz ariza')).toBeInTheDocument();

    // Unsafe routes must NEVER be rendered as clickable links
    expect(screen.queryByText('Xavfli XSS havola')).not.toBeInTheDocument();
    expect(screen.queryByText('Tashqi domen')).not.toBeInTheDocument();

    await user.click(screen.getByText('Xavfsiz ariza'));
    await waitFor(() => {
      expect(screen.getByText('APPLICATION 123 DETAIL')).toBeInTheDocument();
    });

    // Reopen panel and test close button
    useAgentHudStore.getState().setPanelOpen(true);
    const closeBtn = await screen.findByTitle('Yopish');
    await user.click(closeBtn);
    expect(useAgentHudStore.getState().panelOpen).toBe(false);
    expect(screen.queryByLabelText('E-Cyber AI Agent Chati')).not.toBeInTheDocument();
  });

  it('submits user question from composer and clears chat history via trash button', async () => {
    const user = userEvent.setup();
    renderHud();

    const input = screen.getByPlaceholderText(/Savol|buyruq|yozing/i);
    await user.type(input, 'Qarshi statistikasi{Enter}');

    await waitFor(() => {
      expect(useAgentHudStore.getState().entries.length).toBeGreaterThanOrEqual(2);
    });

    const clearBtn = screen.getByTitle('Chat tarixini tozalash');
    await user.click(clearBtn);
    expect(useAgentHudStore.getState().entries).toHaveLength(0);
  });

  it('sends full active_page, reference_hints, and tab_id context to sendAgentCommand', async () => {
    const user = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(queryKeys.references.districts, [{ id: 'd-1', name: 'Qarshi sh.' }]);
    const unregister = registerAgentPageController({
      context: {
        page_id: 'applications',
        title: 'Arizalar',
        available_tabs: [],
        available_sections: ['list'],
        available_actions: ['refresh'],
      },
      handlers: { onRefresh: vi.fn() },
    });
    const sendSpy = vi.spyOn(siteManifest, 'sendAgentCommand').mockResolvedValue({
      ok: true,
      domain_id: 'assistant',
      tool_id: 'agent.chat',
      action: 'chat',
      route: null,
      query: {},
      search_text: null,
      prefill: {},
      confidence: 1,
      mode: 'llm',
      reply: 'Tayyor.',
      candidates: [],
    });

    try {
      renderHud(qc);
      const input = screen.getByPlaceholderText(/Savol|buyruq|yozing/i);
      await user.type(input, 'Sahifani yangila{Enter}');

      await waitFor(() => {
        expect(sendSpy).toHaveBeenCalledTimes(1);
      });
      expect(await screen.findByText('Tayyor.')).toBeInTheDocument();
      expect(screen.queryByText('Topshiriq bajarildi')).not.toBeInTheDocument();
      const sentCtx = sendSpy.mock.calls[0]?.[2];
      expect(sentCtx?.active_page?.page_id).toBe('applications');
      expect(sentCtx?.reference_hints?.districts).toEqual([{ id: 'd-1', name: 'Qarshi sh.' }]);
      expect(typeof sentCtx?.tab_id).toBe('string');
      expect(sentCtx?.tab_id?.length).toBeGreaterThan(0);
    } finally {
      unregister();
    }
  });

  it('shows human-readable Uzbek alternatives under thumbs-down without raw tool_ids and re-runs on 1 click', async () => {
    const user = userEvent.setup();
    const fbSpy = vi.spyOn(agentApi, 'submitFeedback').mockResolvedValue({
      id: 'fb-1',
      review_status: 'pending',
      masked_query: 'Firibgarlarni ko‘rsat',
    });
    const sendSpy = vi.spyOn(siteManifest, 'sendAgentCommand').mockResolvedValue({
      ok: true,
      domain_id: 'analyst',
      tool_id: 'analytics.fraudsters',
      action: 'chat',
      route: null,
      query: {},
      search_text: null,
      prefill: {},
      confidence: 1,
      mode: 'forced',
      reply: 'Firibgarlar reytingi ochildi.',
      candidates: [],
      latency_ms: 145,
    });

    useAgentHudStore.setState({
      entries: [
        {
          id: 'turn-fb',
          question: 'Firibgarlarni ko‘rsat',
          topic: 'Kartalar ro‘yxati',
          summary: 'Kartalar sahifasi ochildi.',
          kpis: [],
          highlights: [],
          links: [],
          mode: 'facts',
          toolId: 'intelligence.cards',
          routingMode: 'fast_path',
          latencyMs: 120,
          candidates: [
            {
              tool_id: 'analytics.fraudsters',
              title: 'Firibgarlar va dropperlar reytingi',
              route: null,
            },
            { tool_id: 'analytics.clusters', title: 'Uyushgan firibgar guruhlari', route: null },
          ],
          loading: false,
          createdAt: Date.now(),
        },
      ],
    });

    renderHud();

    // Open thumbs-down correction UI
    await user.click(screen.getByLabelText('Noto‘g‘ri tushundi'));
    expect(screen.getByText('Qaysi birini nazarda tutgan edingiz?')).toBeInTheDocument();
    expect(screen.getByText('Firibgarlar va dropperlar reytingi')).toBeInTheDocument();
    // Raw technical tool_id must NEVER be visible to employees
    expect(screen.queryByText('analytics.fraudsters')).not.toBeInTheDocument();

    // Clicking human-readable alternative submits feedback AND immediately re-runs with forceToolId
    await user.click(screen.getByText('Firibgarlar va dropperlar reytingi'));

    await waitFor(() => {
      expect(fbSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          query: 'Firibgarlarni ko‘rsat',
          routed_tool_id: 'intelligence.cards',
          rating: 'down',
          corrected_tool_id: 'analytics.fraudsters',
        }),
      );
      expect(sendSpy).toHaveBeenCalledWith(
        expect.any(Number),
        'Firibgarlarni ko‘rsat',
        expect.any(Object),
        expect.any(String),
        'analytics.fraudsters',
      );
    });
  });
});
