import { describe, expect, it, vi } from 'vitest';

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
});
