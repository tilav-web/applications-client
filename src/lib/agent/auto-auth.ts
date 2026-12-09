import {
  AgentWebSessionError,
  bootstrapAgentWebSession,
  resolveAbsoluteApiBaseUrl,
  syncAgentBackendSession,
} from '@/lib/agent/site-manifest';
import { agentApi } from '@/lib/api';
import { useExtensionsStore } from '@/store';

export interface EnsureAgentAutoAuthOptions {
  userId?: string | null;
  userRole?: string | null;
  isRoot?: boolean;
  force?: boolean;
}

const FAILURE_COOLDOWN_MS = 10_000;

let inFlightPromise: Promise<string | null> | null = null;
let inFlightKey = '';
let lastBootstrappedKey = '';
let lastFailureAt = 0;
let lastFailureKey = '';

export function resetAgentAutoAuthState(): void {
  inFlightPromise = null;
  inFlightKey = '';
  lastBootstrappedKey = '';
  lastFailureAt = 0;
  lastFailureKey = '';
}

/**
 * Zero-click backend-verified auto-authentication for `applications-agent.exe`.
 *
 * Exchanges the employee's short-lived `agent:read` JWT via `POST /auth/web-session`
 * so the local agent verifies the session live against E-Cyber's backend and returns
 * a RAM-only `web_token` (scoped strictly to web voice/agent endpoints — never desktop-admin).
 *
 * Deduplicates concurrent calls across GlobalAgentCommand, Settings badges, and Analyst queries.
 */
export async function ensureAgentAutoAuth(
  port: number,
  opts: EnsureAgentAutoAuthOptions = {},
): Promise<string | null> {
  const userId = opts.userId?.trim() || '';
  const key = `${port}:${userId}`;
  const currentToken =
    useExtensionsStore.getState().entries.local_voice_bridge?.localSecrets.auth_token?.trim() || '';

  // Already bootstrapped for this exact port + user and still holding a RAM token
  if (!opts.force && currentToken && lastBootstrappedKey === key) {
    return currentToken;
  }

  // Avoid hammering an offline or outdated agent on every render
  if (!opts.force && lastFailureKey === key && Date.now() - lastFailureAt < FAILURE_COOLDOWN_MS) {
    return currentToken || null;
  }

  if (inFlightPromise && inFlightKey === key) {
    return inFlightPromise;
  }

  inFlightKey = key;
  const run = (async (): Promise<string | null> => {
    try {
      const issued = await agentApi.createToken();
      const payload = {
        agent_token: issued.agent_token,
        api_base_url: resolveAbsoluteApiBaseUrl(),
        expires_in_sec: issued.expires_in_sec,
        user_id: userId || null,
        user_role: opts.userRole ?? null,
        is_root: Boolean(opts.isRoot),
      };

      try {
        const res = await bootstrapAgentWebSession(port, payload);
        if (res.ok && res.web_token) {
          useExtensionsStore
            .getState()
            .setExtensionSecret('local_voice_bridge', 'auth_token', res.web_token);
          lastBootstrappedKey = key;
          lastFailureAt = 0;
          lastFailureKey = '';
          return res.web_token;
        }
      } catch (err) {
        // Graceful fallback for older applications-agent.exe builds that don't expose /auth/web-session yet
        if (err instanceof AgentWebSessionError && err.status === 404 && currentToken) {
          await syncAgentBackendSession(port, payload, currentToken);
          lastBootstrappedKey = key;
          return currentToken;
        }
        throw err;
      }

      return currentToken || null;
    } catch {
      lastFailureAt = Date.now();
      lastFailureKey = key;
      return currentToken || null;
    } finally {
      if (inFlightKey === key) {
        inFlightPromise = null;
        inFlightKey = '';
      }
    }
  })();

  inFlightPromise = run;
  return run;
}
