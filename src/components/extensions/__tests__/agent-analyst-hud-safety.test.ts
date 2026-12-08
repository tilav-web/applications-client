import { describe, expect, it, vi } from 'vitest';

import { executeAgentAction, isSafeInternalAgentRoute } from '@/lib/agent/action-executor';
import {
  getVoiceBridgeBaseUrl,
  getVoiceBridgeWsUrl,
  normalizeVoiceBridgePort,
} from '@/lib/voice-bridge';

describe('Bo‘lim 4 — Agent route/RBAC safety & VoiceBridge port bounds', () => {
  it('clamps out-of-range or NaN ports to safe default 18490', () => {
    expect(normalizeVoiceBridgePort(18490)).toBe(18490);
    expect(normalizeVoiceBridgePort(80)).toBe(18490);
    expect(normalizeVoiceBridgePort(70000)).toBe(18490);
    expect(normalizeVoiceBridgePort(Number.NaN)).toBe(18490);
    expect(getVoiceBridgeBaseUrl(22)).toBe('http://127.0.0.1:18490');
    expect(getVoiceBridgeWsUrl(99999)).toBe('ws://127.0.0.1:18490/ws');
  });

  it('rejects external, protocol-relative, and javascript: routes in isSafeInternalAgentRoute', () => {
    expect(isSafeInternalAgentRoute('/applications?status=NEW')).toBe(true);
    expect(isSafeInternalAgentRoute('//evil.example/steal')).toBe(false);
    expect(isSafeInternalAgentRoute('https://evil.example')).toBe(false);
    expect(isSafeInternalAgentRoute('javascript:alert(1)')).toBe(false);
  });

  it('returns forbidden when read-only BOSS role tries to execute a write-route agent command', () => {
    const navigate = vi.fn();
    const res = executeAgentAction(
      {
        ok: true,
        domain_id: null,
        tool_id: null,
        action: 'navigate',
        route: '/applications/create',
        query: {},
        search_text: null,
        prefill: {},
        reply: 'Yangi ariza sahifasi ochildi',
        mode: 'llm',
        confidence: 0.99,
        candidates: [],
      },
      {
        isAuthenticated: true,
        userRole: 'BOSS',
        isRoot: false,
        navigate,
        navigateBack: vi.fn(),
        openGlobalSearch: vi.fn(),
      },
    );

    expect(res.executed).toBe(false);
    expect(res.reason).toBe('forbidden');
    expect(navigate).not.toHaveBeenCalled();
  });
});
