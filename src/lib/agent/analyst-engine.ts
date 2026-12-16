import {
  type AgentCommandResponse,
  AgentDirectQueryError,
  bootstrapAgentWebSession,
  resolveAbsoluteApiBaseUrl,
  runDirectAgentQuery,
  syncAgentBackendSession,
} from '@/lib/agent/site-manifest';
import { agentApi, type AgentFactsApiResponse } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { useAuthStore, useExtensionsStore } from '@/store';
import { type AnalystCardEntry, useAgentHudStore } from '@/store/use-agent-hud-store';

export interface RunAnalystDeps {
  port: number;
  token?: string;
  userRole: string | null | undefined;
  isRoot?: boolean;
  currentRoute: string;
  existingEntryId?: string;
  /** Called once the card is final (facts, LLM or error) — used to speak voice-command answers. */
  onSettled?: (entry: AnalystCardEntry) => void;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchViaBrowserFallback(
  toolId: string,
  params: Record<string, string>,
  currentRoute: string,
): Promise<AgentFactsApiResponse> {
  if (toolId === 'analytics.daily_brief') {
    return agentApi.getDailyBrief();
  }
  if (toolId === 'analytics.topic_brief') {
    return agentApi.getTopicBrief(
      (params.topic || params.question || '').trim(),
      params.period || 'all',
    );
  }
  if (toolId === 'analytics.district_detail') {
    return agentApi.getDistrict({
      district_id: params.district_id,
      name: params.district_name,
    });
  }
  if (toolId === 'analytics.sla_urgent') {
    return agentApi.getSlaRisks();
  }
  if (toolId === 'intel.analyze_entity') {
    return agentApi.getEntityByQuery((params.query || '').trim());
  }
  if (toolId === 'intel.analyze_current_page') {
    const route = (params.route || currentRoute || '').trim();
    const appMatch = route.match(/^\/applications\/([^/]+)/);
    if (appMatch && UUID_REGEX.test(appMatch[1])) {
      return agentApi.getApplication(appMatch[1]);
    }
    const cardMatch = route.match(/^\/cards\/([^/]+)/);
    if (cardMatch && UUID_REGEX.test(cardMatch[1])) {
      return agentApi.getEntityById('card', cardMatch[1]);
    }
    const citizenMatch = route.match(/^\/citizens\/([^/]+)/);
    if (citizenMatch && UUID_REGEX.test(citizenMatch[1])) {
      return agentApi.getEntityById('citizen', citizenMatch[1]);
    }
    const phoneMatch = route.match(/^\/dossier\/phone\/([^/]+)/);
    if (phoneMatch && UUID_REGEX.test(phoneMatch[1])) {
      return agentApi.getEntityById('phone', phoneMatch[1]);
    }
    const identMatch = route.match(/^\/dossier\/identifier\/([^/]+)/);
    if (identMatch && UUID_REGEX.test(identMatch[1])) {
      return agentApi.getEntityById('identifier', identMatch[1]);
    }
    return agentApi.getOverview('month');
  }
  if (toolId === 'analytics.criminal_cases') {
    return agentApi.getCriminalCasesSummary(params.period || 'month');
  }
  if (toolId === 'audit.security_summary') {
    return agentApi.getAuditSummary();
  }
  if (toolId === 'admin.system_health') {
    return agentApi.getSystemHealth();
  }
  if (toolId === 'analytics.breakdown') {
    return agentApi.getBreakdown(params.kind || 'crime_methods', params.period || 'all');
  }
  return agentApi.getOverview(params.period || 'month');
}

async function refreshAgentSession(deps: RunAnalystDeps): Promise<string | undefined> {
  const userId = useAuthStore.getState().user?.id ?? null;
  const issued = await agentApi.createToken();
  const payload = {
    agent_token: issued.agent_token,
    api_base_url: resolveAbsoluteApiBaseUrl(),
    expires_in_sec: issued.expires_in_sec,
    user_id: userId,
    user_role: deps.userRole,
    is_root: deps.isRoot,
  };
  try {
    const bootstrapped = await bootstrapAgentWebSession(deps.port, payload);
    if (bootstrapped?.ok && bootstrapped.web_token) {
      useExtensionsStore
        .getState()
        .setExtensionSecret('local_voice_bridge', 'auth_token', bootstrapped.web_token);
      return bootstrapped.web_token;
    }
  } catch {
    // Fall back to /agent/session for older applications-agent.exe builds
  }
  await syncAgentBackendSession(deps.port, payload, deps.token);
  return deps.token;
}

/**
 * Executes a fact-grounded analytical query:
 * 1. Primary path: asks `applications-agent.exe` (`POST /agent/query`) to fetch verified data
 *    directly from `GET /api/agent/*` with the RAM-only scoped `agent:read` token and optionally
 *    synthesize an Uzbek summary via local Qwen2.5.
 * 2. Automatic 401 refresh: if the 15-minute `agent:read` token expired, refreshes once and retries.
 * 3. Seamless offline fallback: if `applications-agent.exe` is not running on the PC, fetches the
 *    exact same `GET /api/agent/*` endpoint directly via the browser cookie session.
 */
export async function runAnalystQuery(
  response: AgentCommandResponse,
  deps: RunAnalystDeps,
): Promise<void> {
  const store = useAgentHudStore.getState();
  const params = response.params ?? {};
  const question = params.question || response.reply || 'Tahlil so‘rovi';
  const toolId = response.tool_id || 'analytics.overview';
  const entryId =
    deps.existingEntryId ||
    `an_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  store.setStatus('analyzing');
  store.setActiveStep(null);
  const mappedCandidates = (response.candidates ?? []).slice(0, 3).map((c) => ({
    tool_id: c.tool_id,
    title: c.title,
    route: c.route,
  }));

  if (deps.existingEntryId) {
    store.updateEntry(entryId, {
      topic: response.reply || 'Tahlil qilinmoqda...',
      loading: true,
      loadingText: 'Tizim ma‘lumotlari yig‘ilmoqda...',
      aiLoading: false,
      toolId: response.tool_id ?? toolId,
      routingMode: response.mode ?? null,
      latencyMs: response.latency_ms ?? null,
      currentRoute: deps.currentRoute,
      candidateToolIds: response.candidate_tool_ids ?? null,
      promptVersion: response.prompt_version ?? null,
      routedParams: response.routed_params ?? null,
      lang: response.lang ?? null,
      candidates: mappedCandidates,
      error: undefined,
    });
  } else {
    const initialEntry: AnalystCardEntry = {
      id: entryId,
      question,
      topic: response.reply || 'Tahlil qilinmoqda...',
      createdAt: Date.now(),
      loading: true,
      loadingText: 'Tizim ma‘lumotlari yig‘ilmoqda...',
      aiLoading: false,
      mode: 'facts',
      toolId: response.tool_id ?? toolId,
      routingMode: response.mode ?? null,
      latencyMs: response.latency_ms ?? null,
      currentRoute: deps.currentRoute,
      candidateToolIds: response.candidate_tool_ids ?? null,
      promptVersion: response.prompt_version ?? null,
      routedParams: response.routed_params ?? null,
      lang: response.lang ?? null,
      candidates: mappedCandidates,
      kpis: [],
      summary: '',
      highlights: [],
      links: [],
    };
    store.addEntry(initialEntry);
  }

  try {
    if (
      (toolId === 'audit.security_summary' || toolId === 'admin.system_health') &&
      deps.userRole !== 'SUPER_ADMIN'
    ) {
      throw new Error('Audit va tizim holati tahlili faqat SUPER_ADMIN roli uchun ruxsat etilgan.');
    }

    const queryPayload = {
      question,
      tool_id: toolId,
      params,
      current_route: deps.currentRoute,
    };

    try {
      let directRes;
      let activeToken =
        deps.token ||
        useExtensionsStore.getState().entries.local_voice_bridge?.localSecrets.auth_token ||
        undefined;
      try {
        directRes = await runDirectAgentQuery(deps.port, queryPayload, activeToken);
      } catch (err) {
        if (err instanceof AgentDirectQueryError && err.status === 401) {
          activeToken = (await refreshAgentSession(deps)) ?? activeToken;
          directRes = await runDirectAgentQuery(deps.port, queryPayload, activeToken);
        } else {
          throw err;
        }
      }

      useAgentHudStore.getState().updateEntry(entryId, {
        topic: directRes.topic,
        loading: false,
        aiLoading: false,
        mode: directRes.mode === 'llm' ? 'llm' : 'facts',
        kpis: directRes.kpis,
        summary: directRes.summary,
        highlights: directRes.highlights,
        links: directRes.links,
        pagination: directRes.pagination ?? null,
      });
      return;
    } catch (directErr) {
      // Never swallow explicit RBAC/validation denials from backend
      if (
        directErr instanceof AgentDirectQueryError &&
        (directErr.status === 403 || directErr.status === 400)
      ) {
        throw directErr;
      }
      // Desktop agent offline or unreachable -> seamless browser fallback to the exact same GET /api/agent/* API
    }

    const fallbackRes = await fetchViaBrowserFallback(toolId, params, deps.currentRoute);
    useAgentHudStore.getState().updateEntry(entryId, {
      topic: fallbackRes.topic,
      loading: false,
      aiLoading: false,
      mode: 'facts',
      kpis: fallbackRes.kpis,
      summary: fallbackRes.summary,
      highlights: fallbackRes.highlights,
      links: fallbackRes.links,
    });
  } catch (err) {
    useAgentHudStore.getState().updateEntry(entryId, {
      loading: false,
      aiLoading: false,
      mode: 'error',
      error: getErrorMessage(err, 'Ma‘lumotlarni tahlil qilishda xatolik yuz berdi.'),
    });
  } finally {
    const cur = useAgentHudStore.getState();
    cur.setActiveStep(null);
    cur.setStatus(cur.connected ? 'ready' : 'offline');
    const settled = cur.entries.find((e) => e.id === entryId);
    if (settled && deps.onSettled) {
      try {
        deps.onSettled(settled);
      } catch {
        // A voice reply must never break the analyst card
      }
    }
  }
}
