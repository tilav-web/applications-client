import { describe, expect, it, vi } from 'vitest';

import { applicationsApi } from '@/lib/api';

import { executeAgentAction, isSafeInternalAgentRoute } from './action-executor';
import { registerAgentPageController } from './page-registry';
import type { AgentCommandResponse } from './site-manifest';

function makeResponse(overrides: Partial<AgentCommandResponse> = {}): AgentCommandResponse {
  return {
    ok: true,
    domain_id: 'applications',
    tool_id: 'applications.create',
    action: 'navigate',
    route: '/applications/create',
    query: {},
    search_text: null,
    prefill: {},
    confidence: 0.95,
    mode: 'rules',
    reply: 'Yangi ariza yaratish ochilmoqda.',
    candidates: [],
    ...overrides,
  };
}

describe('client agent action-executor', () => {
  it('passes the loss threshold (min_amount / max_amount) to the Excel export', () => {
    const exportSpy = vi
      .spyOn(applicationsApi, 'exportExcel')
      .mockReturnValue(new Promise<Blob>(() => {}));

    executeAgentAction(
      makeResponse({
        domain_id: 'reports_templates',
        tool_id: 'ui.export_excel',
        action: 'ui_action',
        route: null,
        params: {
          resource: 'applications',
          date_from: '2026-12-08',
          date_to: '2026-12-15',
          min_amount: '1000000',
          filter_label: 'Zarar',
        },
      }),
      {
        isAuthenticated: true,
        userRole: 'SUPER_ADMIN',
        navigate: vi.fn(),
        openGlobalSearch: vi.fn(),
      },
    );

    expect(exportSpy).toHaveBeenCalledWith({
      date_from: '2026-12-08',
      date_to: '2026-12-15',
      min_amount: '1000000',
    });
    exportSpy.mockRestore();
  });

  it('redirects unauthenticated users to /login instead of executing actions', () => {
    const navigate = vi.fn();
    const openGlobalSearch = vi.fn();

    const res = executeAgentAction(makeResponse(), {
      isAuthenticated: false,
      userRole: null,
      navigate,
      openGlobalSearch,
    });

    expect(res.executed).toBe(false);
    expect(res.reason).toBe('unauthenticated');
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('blocks non-SUPER_ADMIN from opening /audit and blocks BOSS from /applications/create', () => {
    const navigate = vi.fn();
    const openGlobalSearch = vi.fn();

    const auditBlocked = executeAgentAction(
      makeResponse({
        domain_id: 'admin_settings',
        tool_id: 'admin.audit',
        route: '/audit',
      }),
      {
        isAuthenticated: true,
        userRole: 'STAFF',
        navigate,
        openGlobalSearch,
      },
    );
    expect(auditBlocked.executed).toBe(false);
    expect(auditBlocked.reason).toBe('forbidden');
    expect(navigate).not.toHaveBeenCalled();

    const bossBlocked = executeAgentAction(makeResponse(), {
      isAuthenticated: true,
      userRole: 'BOSS',
      navigate,
      openGlobalSearch,
    });
    expect(bossBlocked.executed).toBe(false);
    expect(bossBlocked.reason).toBe('forbidden');
    expect(navigate).not.toHaveBeenCalled();

    const superAdminOk = executeAgentAction(
      makeResponse({
        domain_id: 'admin_settings',
        tool_id: 'admin.audit',
        route: '/audit',
      }),
      {
        isAuthenticated: true,
        userRole: 'SUPER_ADMIN',
        navigate,
        openGlobalSearch,
      },
    );
    expect(superAdminOk.executed).toBe(true);
    expect(navigate).toHaveBeenCalledWith('/audit');
  });

  it('navigates with whitelisted query params and drops unknown params', () => {
    const navigate = vi.fn();
    const openGlobalSearch = vi.fn();

    const res = executeAgentAction(
      makeResponse({
        tool_id: 'applications.list',
        route: '/applications',
        query: {
          district_id: 'dist-qarshi',
          crime_id: 'crime-168',
          evil_param: 'injected',
        },
      }),
      {
        isAuthenticated: true,
        userRole: 'STAFF',
        navigate,
        openGlobalSearch,
      },
    );

    expect(res.executed).toBe(true);
    expect(res.targetUrl).toBe('/applications?district_id=dist-qarshi&crime_id=crime-168');
    expect(navigate).toHaveBeenCalledWith(
      '/applications?district_id=dist-qarshi&crime_id=crime-168',
    );
  });

  it('opens GlobalSearchModal for card/citizen lookup commands', () => {
    const navigate = vi.fn();
    const openGlobalSearch = vi.fn();

    const res = executeAgentAction(
      makeResponse({
        domain_id: 'intelligence',
        tool_id: 'intelligence.global_search',
        action: 'global_search',
        route: null,
        search_text: '8600123456789012',
      }),
      {
        isAuthenticated: true,
        userRole: 'STAFF',
        navigate,
        openGlobalSearch,
      },
    );

    expect(res.executed).toBe(true);
    expect(openGlobalSearch).toHaveBeenCalledWith('8600123456789012');
  });

  it('rejects non-whitelisted or external routes', () => {
    expect(isSafeInternalAgentRoute('/applications/create')).toBe(true);
    expect(isSafeInternalAgentRoute('https://evil.example.com')).toBe(false);
    expect(isSafeInternalAgentRoute('//evil.example.com')).toBe(false);
    expect(isSafeInternalAgentRoute('/applications/../secret')).toBe(false);
    expect(isSafeInternalAgentRoute('/unknown-route')).toBe(false);
  });

  it('executes active-page fill_form for STAFF and blocks fill_form for read-only BOSS', () => {
    const onFillFields = vi.fn(() => ({ appliedCount: 2, summary: 'To‘ldirildi: F.I.SH., Tuman' }));
    const unregister = registerAgentPageController({
      context: { page_id: 'application_create', title: 'Yangi ariza' },
      handlers: { onFillFields },
    });

    try {
      const bossRes = executeAgentAction(
        makeResponse({
          tool_id: 'form.fill_fields',
          action: 'fill_form',
          route: null,
          prefill: { citizen_name: 'Alisher', district: 'Qarshi' },
        }),
        {
          isAuthenticated: true,
          userRole: 'BOSS',
          navigate: vi.fn(),
          openGlobalSearch: vi.fn(),
        },
      );
      expect(bossRes.executed).toBe(false);
      expect(bossRes.reason).toBe('forbidden');
      expect(onFillFields).not.toHaveBeenCalled();

      const staffRes = executeAgentAction(
        makeResponse({
          tool_id: 'form.fill_fields',
          action: 'fill_form',
          route: null,
          prefill: { citizen_name: 'Alisher', district: 'Qarshi' },
        }),
        {
          isAuthenticated: true,
          userRole: 'STAFF',
          navigate: vi.fn(),
          openGlobalSearch: vi.fn(),
        },
      );
      expect(staffRes.executed).toBe(true);
      expect(onFillFields).toHaveBeenCalledWith({ citizen_name: 'Alisher', district: 'Qarshi' });
    } finally {
      unregister();
    }
  });

  it('routes ui.cancel to active page controller instead of navigating to create', () => {
    const onCancel = vi.fn(() => true);
    const unregister = registerAgentPageController({
      context: { page_id: 'application_create', title: 'Yangi ariza' },
      handlers: { onCancel },
    });

    try {
      const res = executeAgentAction(
        makeResponse({
          tool_id: 'ui.cancel',
          action: 'ui_action',
          route: null,
        }),
        {
          isAuthenticated: true,
          userRole: 'STAFF',
          navigate: vi.fn(),
          openGlobalSearch: vi.fn(),
        },
      );
      expect(res.executed).toBe(true);
      expect(onCancel).toHaveBeenCalledTimes(1);
    } finally {
      unregister();
    }
  });

  it('dispatches action="analyze" to onAnalyze handler', () => {
    const onAnalyze = vi.fn();
    const res = executeAgentAction(
      makeResponse({
        domain_id: 'analyst',
        tool_id: 'analytics.overview',
        action: 'analyze',
        route: null,
        params: { period: 'today', question: 'Bugun nechta ariza tushdi?' },
      }),
      {
        isAuthenticated: true,
        userRole: 'BOSS',
        navigate: vi.fn(),
        openGlobalSearch: vi.fn(),
        onAnalyze,
      },
    );
    expect(res.executed).toBe(true);
    expect(onAnalyze).toHaveBeenCalledTimes(1);
  });

  it('supports dynamic UUID detail routes, financial-flow ?card= filter, and map district selection', () => {
    const uuid = '550e8400-e29b-41d4-a716-446655440001';
    expect(isSafeInternalAgentRoute(`/applications/${uuid}`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/applications/edit/${uuid}`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/applications/create/${uuid}`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/applications/${uuid}/relations`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/criminal-cases/${uuid}`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/criminal-cases/${uuid}/edit`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/detected-crimes/${uuid}`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/detected-crimes/${uuid}/edit`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/cards/${uuid}`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/cards/${uuid}/edit`)).toBe(true);
    expect(isSafeInternalAgentRoute(`/applications/edit/not-a-uuid`)).toBe(false);
    expect(isSafeInternalAgentRoute(`/cards/${uuid}/delete`)).toBe(false);
    expect(isSafeInternalAgentRoute('/applications/statistics')).toBe(true);
    expect(isSafeInternalAgentRoute('/criminal-cases/statistics')).toBe(true);
    expect(isSafeInternalAgentRoute('/profile?tab=extensions')).toBe(true);

    const navigate = vi.fn();
    const flowRes = executeAgentAction(
      makeResponse({
        domain_id: 'intelligence',
        tool_id: 'intelligence.financial_flow',
        action: 'navigate',
        route: '/financial-flow',
        query: { card: '9860080314509367' },
      }),
      {
        isAuthenticated: true,
        userRole: 'BOSS',
        navigate,
        openGlobalSearch: vi.fn(),
      },
    );
    expect(flowRes.executed).toBe(true);
    expect(flowRes.targetUrl).toBe('/financial-flow?card=9860080314509367');
    expect(navigate).toHaveBeenCalledWith('/financial-flow?card=9860080314509367');

    const mapNavigate = vi.fn();
    const mapRes = executeAgentAction(
      makeResponse({
        domain_id: 'dashboard',
        tool_id: 'ui.select_map_district',
        action: 'ui_action',
        route: '/',
        params: { district_name: 'Qarshi sh.' },
      }),
      {
        isAuthenticated: true,
        userRole: 'STAFF',
        navigate: mapNavigate,
        openGlobalSearch: vi.fn(),
      },
    );
    expect(mapRes.executed).toBe(true);
    expect(mapNavigate).toHaveBeenCalledWith('/?district=Qarshi%20sh.');

    const chatNavigate = vi.fn();
    const chatRes = executeAgentAction(
      makeResponse({
        domain_id: 'assistant',
        tool_id: 'agent.chat',
        action: 'chat',
        route: null,
        reply: 'Men E-Cyber AI Agentman.',
      }),
      {
        isAuthenticated: true,
        userRole: 'STAFF',
        navigate: chatNavigate,
        openGlobalSearch: vi.fn(),
      },
    );
    expect(chatRes.executed).toBe(true);
    expect(chatNavigate).not.toHaveBeenCalled();
  });

  it('routes confirm_action proposals to onProposeAction and blocks read-only BOSS', () => {
    const onProposeAction = vi.fn();
    const proposal = {
      proposal_id: 'prop-exec-1',
      mutation_kind: 'update',
      risk_level: 'medium',
      entity_type: 'application',
      entity_id: '550e8400-e29b-41d4-a716-446655440001',
      title: 'Ariza statusini yangilash',
      summary: 'Holatni o‘zgartirish',
      target_route: null,
      api_action: {
        method: 'PATCH',
        endpoint: '/applications/550e8400-e29b-41d4-a716-446655440001',
        payload: { status_id: '550e8400-e29b-41d4-a716-446655440099' },
      },
      diff: [{ field: 'status_id', label: 'Holat', before: 'Yangi', after: 'Jarayonda' }],
    };

    const bossRes = executeAgentAction(
      makeResponse({
        tool_id: 'mutation.propose_update',
        action: 'confirm_action',
        route: null,
        proposal,
      }),
      {
        isAuthenticated: true,
        userRole: 'BOSS',
        navigate: vi.fn(),
        openGlobalSearch: vi.fn(),
        onProposeAction,
      },
    );
    expect(bossRes.executed).toBe(false);
    expect(bossRes.reason).toBe('forbidden');
    expect(onProposeAction).not.toHaveBeenCalled();

    const staffRes = executeAgentAction(
      makeResponse({
        tool_id: 'mutation.propose_update',
        action: 'confirm_action',
        route: null,
        proposal,
      }),
      {
        isAuthenticated: true,
        userRole: 'STAFF',
        navigate: vi.fn(),
        openGlobalSearch: vi.fn(),
        onProposeAction,
      },
    );
    expect(staffRes.executed).toBe(true);
    expect(onProposeAction).toHaveBeenCalledWith(proposal);
  });

  it('executes ui.filter_table, ui.open_create, and routes form_action save through confirmation', () => {
    const onApplyFilters = vi.fn(() => true);
    const onOpenCreate = vi.fn(() => true);
    const onSave = vi.fn(() => true);
    const onProposeAction = vi.fn();

    const unregister = registerAgentPageController({
      context: { page_id: 'cards', title: 'Plastik kartalar' },
      handlers: { onApplyFilters, onOpenCreate, onSave },
    });

    try {
      const filterRes = executeAgentAction(
        makeResponse({
          tool_id: 'ui.filter_table',
          action: 'ui_action',
          route: null,
          params: { search: '8600' },
        }),
        {
          isAuthenticated: true,
          userRole: 'STAFF',
          navigate: vi.fn(),
          openGlobalSearch: vi.fn(),
        },
      );
      expect(filterRes.executed).toBe(true);
      expect(onApplyFilters).toHaveBeenCalledWith({ search: '8600' });

      const createRes = executeAgentAction(
        makeResponse({
          tool_id: 'ui.open_create',
          action: 'ui_action',
          route: null,
        }),
        {
          isAuthenticated: true,
          userRole: 'STAFF',
          navigate: vi.fn(),
          openGlobalSearch: vi.fn(),
        },
      );
      expect(createRes.executed).toBe(true);
      expect(onOpenCreate).toHaveBeenCalledTimes(1);

      const saveRes = executeAgentAction(
        makeResponse({
          tool_id: 'form.save',
          action: 'form_action',
          route: null,
          params: { op: 'save' },
        }),
        {
          isAuthenticated: true,
          userRole: 'STAFF',
          navigate: vi.fn(),
          openGlobalSearch: vi.fn(),
          onProposeAction,
        },
      );
      expect(saveRes.executed).toBe(true);
      // Must NOT silently save — must emit confirmation proposal!
      expect(onSave).not.toHaveBeenCalled();
      expect(onProposeAction).toHaveBeenCalledTimes(1);
    } finally {
      unregister();
    }
  });
});
