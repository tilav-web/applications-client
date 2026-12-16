import { describe, expect, it } from 'vitest';

import type { AgentCommandResponse } from '@/lib/agent/site-manifest';
import type { AnalystCardEntry } from '@/store/use-agent-hud-store';

import { buildTurnLog } from './turn-log';

const command = (over: Partial<AgentCommandResponse> = {}): AgentCommandResponse =>
  ({
    ok: true,
    domain_id: 'analyst',
    tool_id: 'analytics.topic_brief',
    action: 'analyze',
    route: null,
    query: {},
    params: {
      asked: 'APK-chi?',
      understood: "Bugun kelib tushgan arizalardan nechtasi APK bo'yicha?",
      question: "Bugun kelib tushgan arizalardan nechtasi APK bo'yicha?",
      topic: 'APK',
    },
    search_text: null,
    prefill: {},
    confidence: 0.9,
    mode: 'llm',
    reply: '',
    candidates: [],
    ...over,
  }) as AgentCommandResponse;

const entry = (over: Partial<AnalystCardEntry> = {}): AnalystCardEntry => ({
  id: 'e1',
  question: "Bugun kelib tushgan arizalardan nechtasi APK bo'yicha?",
  topic: 'APK',
  createdAt: 0,
  loading: false,
  mode: 'facts',
  kpis: [{ label: 'Arizalar', value: 1, tone: 'primary' } as never],
  summary: "Bugun APK bo'yicha 1 ta ariza kelib tushgan.",
  highlights: ['#1 M0110401/2026-57001'],
  links: [],
  latencyMs: 1588.4,
  ...over,
});

describe('buildTurnLog', () => {
  it('keeps what the employee said, how it was understood, and the answer', () => {
    const log = buildTurnLog(command(), {
      currentRoute: '/dashboard',
      voice: true,
      entry: entry(),
    });
    expect(log).toMatchObject({
      question: 'APK-chi?',
      routed_question: "Bugun kelib tushgan arizalardan nechtasi APK bo'yicha?",
      action: 'analyze',
      tool_id: 'analytics.topic_brief',
      current_route: '/dashboard',
      ok: true,
      source: 'voice',
      summary: "Bugun APK bo'yicha 1 ta ariza kelib tushgan.",
      kpis: [{ label: 'Arizalar', value: '1' }],
      latency_ms: 1588,
    });
    // Bookkeeping keys are not repeated in params; no extra fields in KPIs (server whitelists).
    expect(log?.params).toEqual({
      question: "Bugun kelib tushgan arizalardan nechtasi APK bo'yicha?",
      topic: 'APK',
    });
    expect(Object.keys(log?.kpis?.[0] ?? {})).toEqual(['label', 'value']);
  });

  it('logs errors and actions without an answer card', () => {
    const failed = buildTurnLog(command(), {
      currentRoute: '/dashboard',
      voice: false,
      entry: entry({ mode: 'error', error: 'Agent backend sessiyasi ulanmagan' }),
    });
    expect(failed).toMatchObject({ ok: false, error: 'Agent backend sessiyasi ulanmagan' });

    const nav = buildTurnLog(
      command({
        action: 'navigate',
        tool_id: 'applications.list',
        route: '/applications',
        params: { asked: 'Arizalarni och' },
      }),
      {
        currentRoute: '/dashboard',
        voice: false,
        message: 'Arizalar sahifasi ochildi',
        executed: true,
      },
    );
    expect(nav).toMatchObject({
      question: 'Arizalarni och',
      action: 'navigate',
      current_route: '/applications',
      ok: true,
      summary: 'Arizalar sahifasi ochildi',
    });
    expect(nav?.routed_question).toBeUndefined();
  });

  it('skips a response without any question', () => {
    expect(buildTurnLog(command({ params: {} }), { currentRoute: '/', voice: false })).toBeNull();
  });
});
