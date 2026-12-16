import type { AgentCommandResponse } from '@/lib/agent/site-manifest';
import { agentApi, type AgentTurnLogPayload } from '@/lib/api/agent';
import type { AnalystCardEntry } from '@/store/use-agent-hud-store';

const clip = (s: string | null | undefined, n: number): string | undefined => {
  const t = (s ?? '').trim();
  return t ? t.slice(0, n) : undefined;
};

/** Params without the bookkeeping keys, dropped entirely if too large for the server. */
function auditParams(
  params: Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!params) return undefined;
  const rest = Object.fromEntries(
    Object.entries(params).filter(([k]) => k !== 'asked' && k !== 'understood'),
  );
  return JSON.stringify(rest).length <= 8000 ? rest : undefined;
}

/**
 * One agent task as stored on the server: what the employee said (`params.asked`, set by the
 * agent), how the conversation context understood it (`params.understood`), and the answer
 * card when there is one (analytical questions) or the action message otherwise.
 */
export function buildTurnLog(
  res: AgentCommandResponse,
  opts: {
    currentRoute: string;
    voice: boolean;
    entry?: AnalystCardEntry;
    message?: string;
    executed?: boolean;
  },
): AgentTurnLogPayload | null {
  const params = res.params ?? {};
  const question = clip(params.asked || params.question || opts.entry?.question, 1000);
  if (!question) return null;
  const understood = clip(params.understood, 1000);
  const entry = opts.entry;
  const payload: AgentTurnLogPayload = {
    question,
    routed_question: understood && understood !== question ? understood : undefined,
    action: (res.action || 'none').slice(0, 32),
    tool_id: clip(res.tool_id ?? undefined, 80),
    params: auditParams(res.params),
    current_route: clip(res.route || opts.currentRoute, 300),
    ok: entry ? entry.mode !== 'error' : (opts.executed ?? res.ok),
    source: opts.voice ? 'voice' : 'text',
  };
  if (entry) {
    payload.error = clip(entry.error, 1000);
    payload.topic = clip(entry.topic, 300);
    payload.summary = clip(entry.summary, 4000);
    payload.kpis = entry.kpis
      .slice(0, 20)
      .map((k) => ({ label: String(k.label).slice(0, 120), value: String(k.value).slice(0, 120) }));
    payload.highlights = entry.highlights.slice(0, 20).map((h) => String(h).slice(0, 500));
    if (typeof entry.latencyMs === 'number' && entry.latencyMs >= 0) {
      payload.latency_ms = Math.min(Math.round(entry.latencyMs), 600_000);
    }
  } else {
    payload.summary = clip(opts.message || res.reply, 4000);
    if (opts.executed === false) payload.error = clip(opts.message, 1000);
  }
  return payload;
}

/** Fire-and-forget: the audit log must never disturb the conversation. */
export function sendTurnLog(payload: AgentTurnLogPayload | null): void {
  if (!payload) return;
  void agentApi.postTurnLog(payload).catch(() => undefined);
}
