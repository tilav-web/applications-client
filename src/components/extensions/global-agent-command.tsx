import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Bot, Loader2, Mic, MicOff, Send, ShieldAlert } from 'lucide-react';
import { type FormEvent, memo, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { openGlobalSearchModal } from '@/components/intelligence/global-search-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { executeAgentAction } from '@/lib/agent/action-executor';
import { runAnalystQuery } from '@/lib/agent/analyst-engine';
import { getActivePageContextSnapshot, subscribeAgentPageChange } from '@/lib/agent/page-registry';
import {
  type AgentCommandResponse,
  clearAgentBackendSession,
  type ClientContextSnapshot,
  type CommandCandidate,
  type ReferenceHintItem,
  resolveAbsoluteApiBaseUrl,
  sendAgentCommand,
  syncAgentBackendSession,
  syncAgentManifest,
} from '@/lib/agent/site-manifest';
import { agentApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import {
  checkVoiceBridgeHealth,
  getVoiceBridgeWsUrl,
  sendVoiceBridgeWsAuth,
  type VoiceBridgeWsEvent,
} from '@/lib/voice-bridge';
import {
  DEFAULT_VOICE_BRIDGE_PORT,
  EMPTY_EXTENSION_ENTRY,
  useAuthStore,
  useExtensionsStore,
} from '@/store';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

const EMPTY_CANDIDATES: CommandCandidate[] = [];
const CLIENT_TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function extractReferenceHints(raw: unknown): ReferenceHintItem[] {
  if (!raw) return [];
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'object' &&
        raw !== null &&
        'items' in raw &&
        Array.isArray((raw as { items?: unknown }).items)
      ? (raw as { items: unknown[] }).items
      : [];
  const out: ReferenceHintItem[] = [];
  for (const item of arr) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id : null;
    const name =
      typeof rec.name === 'string'
        ? rec.name
        : typeof rec.article === 'string'
          ? rec.article
          : typeof rec.label === 'string'
            ? rec.label
            : null;
    if (id && name) {
      out.push({ id, name });
    }
    if (out.length >= 80) break;
  }
  return out;
}

/**
 * Lazy-mounted Client-side Local UI Agent Command Bar (Alt + K).
 * Auto-starts voice listening when opened, pauses mic if user types,
 * and auto-executes recognized voice commands hands-free.
 */
export const GlobalAgentCommand = memo(function GlobalAgentCommand() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userRole = useAuthStore((s) => s.user?.role ?? null);
  const isRoot = useAuthStore((s) => s.user?.is_root === true);

  const entry = useExtensionsStore((s) => s.entries.local_voice_bridge ?? EMPTY_EXTENSION_ENTRY);
  const port =
    typeof entry.config.port === 'number' ? entry.config.port : DEFAULT_VOICE_BRIDGE_PORT;
  const lang = typeof entry.config.lang === 'string' ? entry.config.lang : 'uz-Latn';
  const token = entry.localSecrets.auth_token ?? '';

  const [open, setOpen] = useState(false);
  const [commandText, setCommandText] = useState('');
  const [running, setRunning] = useState(false);
  const [listening, setListening] = useState(false);
  const [connectingVoice, setConnectingVoice] = useState(false);
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [lastMode, setLastMode] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<CommandCandidate[]>(EMPTY_CANDIDATES);

  const manifestSyncedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const finalVoicePartsRef = useRef<string[]>([]);
  const autoRunTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const applyResponseRef = useRef<(res: AgentCommandResponse) => void>(() => {});
  const passiveWsRef = useRef<WebSocket | null>(null);
  const buildContextRef = useRef<() => ClientContextSnapshot>(() => ({
    current_route: '/',
    user_role: null,
    is_authenticated: false,
  }));

  const clearAutoRunTimer = useCallback(() => {
    if (autoRunTimerRef.current !== null) {
      window.clearTimeout(autoRunTimerRef.current);
      autoRunTimerRef.current = null;
    }
  }, []);

  const stopVoice = useCallback(() => {
    clearAutoRunTimer();
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ action: 'stop' }));
        }
        ws.close(1000, 'done');
      } catch {
        // Ignore close errors
      }
    }
    setListening(false);
    setConnectingVoice(false);
  }, [clearAutoRunTimer]);

  const buildContextSnapshot = useCallback((): ClientContextSnapshot => {
    const districts = extractReferenceHints(
      queryClient.getQueryData(queryKeys.references.districts) ??
        queryClient.getQueryData(queryKeys.references.districtsSelect),
    );
    const crimes = extractReferenceHints(
      queryClient.getQueryData(queryKeys.references.crimes) ??
        queryClient.getQueryData(queryKeys.references.crimesSelect),
    );
    const statuses = extractReferenceHints(
      queryClient.getQueryData(queryKeys.references.statuses) ??
        queryClient.getQueryData(queryKeys.references.statusesSelect),
    );

    return {
      current_route: location.pathname,
      user_role: userRole,
      is_root: isRoot,
      is_authenticated: isAuthenticated,
      active_page: getActivePageContextSnapshot(),
      reference_hints: { districts, crimes, statuses },
      tab_id: CLIENT_TAB_ID,
      is_focused:
        !document.hidden && (typeof document.hasFocus === 'function' ? document.hasFocus() : true),
    };
  }, [isAuthenticated, isRoot, location.pathname, queryClient, userRole]);

  useEffect(() => {
    buildContextRef.current = buildContextSnapshot;
  }, [buildContextSnapshot]);

  const sendLivePageContext = useCallback(() => {
    const ws = passiveWsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify({ action: 'page_context', context: buildContextRef.current() }));
    } catch {
      // Ignore transient WS send error
    }
  }, []);

  const applyResponse = useCallback(
    (res: AgentCommandResponse) => {
      setLastMode(res.mode);
      const exec = executeAgentAction(res, {
        isAuthenticated,
        userRole,
        isRoot,
        navigate: (to) => {
          void navigate(to);
        },
        navigateBack: () => {
          void navigate(-1);
        },
        refreshActiveData: () => {
          void queryClient.invalidateQueries({
            refetchType: 'active',
            predicate: (q) => {
              const head = q.queryKey[0];
              return head !== 'geo' && head !== 'regions' && head !== 'districts-autocomplete';
            },
          });
        },
        openGlobalSearch: (q) => openGlobalSearchModal(q),
        onAnalyze: (analyzeRes) => {
          void runAnalystQuery(analyzeRes, {
            port,
            token,
            userRole,
            isRoot,
            currentRoute: location.pathname,
          });
        },
      });

      if (exec.executed) {
        setLastError(null);
        setLastReply(exec.message);
        setCandidates(EMPTY_CANDIDATES);
        if (res.action !== 'analyze') {
          toast.success(exec.message);
        }
        setOpen(false);
        setCommandText('');
      } else if (exec.reason === 'forbidden') {
        setLastError(exec.message);
        setLastReply(null);
        setCandidates(EMPTY_CANDIDATES);
        toast.error(exec.message);
      } else if (exec.reason === 'disambiguate') {
        setLastError(null);
        setLastReply(exec.message);
        setCandidates(res.candidates ?? EMPTY_CANDIDATES);
        setOpen(true);
      } else if (exec.reason === 'unauthenticated') {
        setOpen(false);
      } else {
        setLastError(exec.message);
        setLastReply(null);
        setCandidates(res.candidates ?? EMPTY_CANDIDATES);
      }
    },
    [isAuthenticated, isRoot, location.pathname, navigate, port, queryClient, token, userRole],
  );

  useEffect(() => {
    applyResponseRef.current = applyResponse;
  }, [applyResponse]);

  const pushBackendSession = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const issued = await agentApi.createToken();
      await syncAgentBackendSession(
        port,
        {
          agent_token: issued.agent_token,
          api_base_url: resolveAbsoluteApiBaseUrl(),
          expires_in_sec: issued.expires_in_sec,
          user_role: userRole,
          is_root: isRoot,
        },
        token,
      );
    } catch {
      // Ignore transient auth/agent errors; on-demand 401 retry handles query time
    }
  }, [isAuthenticated, isRoot, port, token, userRole]);

  const pushBackendSessionRef = useRef(pushBackendSession);
  useEffect(() => {
    pushBackendSessionRef.current = pushBackendSession;
  }, [pushBackendSession]);

  // Clear RAM-only session on desktop agent immediately when user logs out
  useEffect(() => {
    if (!isAuthenticated) {
      void clearAgentBackendSession(port, token);
    }
  }, [isAuthenticated, port, token]);

  // Keep short-lived agent:read token refreshed every 12 minutes while tab is active
  useEffect(() => {
    if (!isAuthenticated) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && passiveWsRef.current?.readyState === WebSocket.OPEN) {
        void pushBackendSessionRef.current();
      }
    }, 12 * 60_000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated]);

  // Passive background WebSocket listener so hands-free Wake Word commands from
  // applications-agent.exe control the open browser tab without pressing Alt + K.
  useEffect(() => {
    if (!isAuthenticated) return;

    let closed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let wakeArmedTimer: number | null = null;
    let backoffMs = 5000;

    const clearReconnect = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (closed || document.hidden || reconnectTimer !== null) return;
      const delay = backoffMs;
      backoffMs = Math.min(backoffMs * 2, 30_000);
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };

    const connect = () => {
      if (closed || document.hidden) return;
      if (
        socket &&
        (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      try {
        const ws = new WebSocket(getVoiceBridgeWsUrl(port, undefined, 'site'));
        socket = ws;
        passiveWsRef.current = ws;

        ws.onopen = () => {
          if (closed || socket !== ws) return;
          backoffMs = 5000;
          sendVoiceBridgeWsAuth(ws, token);
          useAgentHudStore.getState().setConnected(true);
          void checkVoiceBridgeHealth(port, token)
            .then((h) => {
              if (!closed && h.wake_word) {
                useAgentHudStore.getState().setConnected(true, h.wake_word);
              }
            })
            .catch(() => undefined);
          sendLivePageContext();
          void pushBackendSessionRef.current();
          if (!manifestSyncedRef.current) {
            manifestSyncedRef.current = true;
            void syncAgentManifest(port, token).catch(() => {
              manifestSyncedRef.current = false;
            });
          }
        };

        ws.onmessage = (event) => {
          if (closed || socket !== ws) return;
          try {
            const msg = JSON.parse(String(event.data)) as VoiceBridgeWsEvent;
            if (msg.type === 'wake_armed') {
              const hud = useAgentHudStore.getState();
              hud.setConnected(true, msg.wake_word);
              hud.setStatus('armed');
              hud.setHeardText(null);
              if (wakeArmedTimer) window.clearTimeout(wakeArmedTimer);
              wakeArmedTimer = window.setTimeout(() => {
                wakeArmedTimer = null;
                const cur = useAgentHudStore.getState();
                if (cur.status === 'armed') {
                  cur.setStatus(cur.connected ? 'ready' : 'offline');
                }
              }, 8200);
            } else if (msg.type === 'wake_heard') {
              const hud = useAgentHudStore.getState();
              hud.setHeardText(msg.text);
              if (hud.status === 'armed') {
                hud.setStatus('ready');
              }
            } else if (msg.type === 'agent_command') {
              // Single-tab guard: ignore commands addressed to another tab (or received while hidden)
              if (msg.target_tab_id && msg.target_tab_id !== CLIENT_TAB_ID) {
                return;
              }
              if (!msg.target_tab_id && document.hidden) {
                return;
              }
              applyResponseRef.current(msg.command);
            }
          } catch {
            // Ignore malformed frame
          }
        };

        ws.onerror = () => {
          // Handled cleanly by onclose backoff
        };

        ws.onclose = () => {
          if (socket === ws) {
            socket = null;
          }
          if (passiveWsRef.current === ws) {
            passiveWsRef.current = null;
          }
          useAgentHudStore.getState().setConnected(false);
          scheduleReconnect();
        };
      } catch {
        scheduleReconnect();
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !closed) {
        backoffMs = 5000;
        clearReconnect();
        connect();
        sendLivePageContext();
      }
    };

    const onWindowFocus = () => {
      if (!closed && !document.hidden) {
        sendLivePageContext();
      }
    };

    connect();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onWindowFocus);

    return () => {
      closed = true;
      clearReconnect();
      if (wakeArmedTimer !== null) {
        window.clearTimeout(wakeArmedTimer);
        wakeArmedTimer = null;
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onWindowFocus);
      if (socket) {
        try {
          socket.close(1000, 'unmount');
        } catch {
          // Ignore close errors
        }
        socket = null;
      }
      if (passiveWsRef.current === socket) {
        passiveWsRef.current = null;
      }
    };
  }, [isAuthenticated, port, sendLivePageContext, token]);

  // Push lightweight live page context to applications-agent.exe whenever route or active page controller changes
  useEffect(() => {
    if (!isAuthenticated) return;
    let timer: number | null = window.setTimeout(() => {
      timer = null;
      sendLivePageContext();
    }, 180);

    const unsubscribe = subscribeAgentPageChange(() => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        sendLivePageContext();
      }, 150);
    });

    return () => {
      unsubscribe();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [isAuthenticated, location.pathname, sendLivePageContext, userRole]);

  const runCommand = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      stopVoice();
      setRunning(true);
      setLastError(null);
      setLastReply(null);

      try {
        const res = await sendAgentCommand(port, trimmed, buildContextSnapshot(), token);
        applyResponse(res);
      } catch (err) {
        setLastError(
          err instanceof Error
            ? `Agent (127.0.0.1:${port}) bilan bog'lanib bo'lmadi: ${err.message}`
            : 'Applications Agent ishga tushganini tekshiring.',
        );
      } finally {
        setRunning(false);
      }
    },
    [applyResponse, buildContextSnapshot, port, stopVoice, token],
  );

  const startVoice = useCallback(() => {
    stopVoice();
    setLastError(null);
    setLastReply(null);
    setCandidates(EMPTY_CANDIDATES);
    finalVoicePartsRef.current = [];
    setConnectingVoice(true);

    const ws = new WebSocket(getVoiceBridgeWsUrl(port));
    wsRef.current = ws;

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      sendVoiceBridgeWsAuth(ws, token);
      ws.send(JSON.stringify({ action: 'start', lang }));
    };

    ws.onmessage = (event) => {
      if (wsRef.current !== ws) return;
      try {
        const msg = JSON.parse(String(event.data)) as VoiceBridgeWsEvent;
        if (msg.type === 'status') {
          const active = msg.state === 'listening';
          setConnectingVoice(false);
          setListening(active);
        } else if (msg.type === 'partial') {
          clearAutoRunTimer();
          const joined = [...finalVoicePartsRef.current, msg.text || ''].join(' ').trim();
          if (joined) setCommandText(joined);
        } else if (msg.type === 'final') {
          if (msg.text?.trim()) {
            finalVoicePartsRef.current.push(msg.text.trim());
            const full = finalVoicePartsRef.current.join(' ').trim();
            setCommandText(full);
            clearAutoRunTimer();
            // Hands-free auto-execute shortly after user finishes speaking
            autoRunTimerRef.current = window.setTimeout(() => {
              autoRunTimerRef.current = null;
              void runCommand(full);
            }, 650);
          }
        } else if (msg.type === 'replace') {
          finalVoicePartsRef.current = msg.text?.trim() ? [msg.text.trim()] : [];
          setCommandText(msg.text?.trim() || '');
        } else if (msg.type === 'error') {
          setLastError(msg.message);
          stopVoice();
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      setLastError(`127.0.0.1:${port} agentiga ulanib bo'lmadi.`);
      stopVoice();
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) return;
      wsRef.current = null;
      setListening(false);
      setConnectingVoice(false);
    };
  }, [clearAutoRunTimer, lang, port, runCommand, stopVoice, token]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.code === 'KeyK' || e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onCustomOpen = () => setOpen(true);
    const onAgentAsk = (e: Event) => {
      const text = (e as CustomEvent<{ text?: string }>).detail?.text?.trim();
      if (!text) return;
      useAgentHudStore.getState().setHeardText(text);
      void sendAgentCommand(port, text, buildContextRef.current(), token)
        .then((res) => {
          applyResponseRef.current(res);
        })
        .catch(() => {
          // Offline fallback so HUD quick prompts work even without applications-agent.exe running
          const lower = text.toLowerCase();
          let toolId = 'analytics.overview';
          const params: Record<string, string> = { question: text };
          if (lower.includes('muddat') || lower.includes('sla')) {
            toolId = 'analytics.sla_urgent';
          } else if (lower.includes('audit')) {
            toolId = 'audit.security_summary';
          } else if (lower.includes('bu sahifa') || lower.includes('bu ariza')) {
            toolId = 'intel.analyze_current_page';
            params.route = location.pathname;
          } else if (lower.includes('bugun')) {
            params.period = 'today';
          } else {
            params.period = 'month';
          }
          void runAnalystQuery(
            {
              ok: true,
              domain_id: 'analyst',
              tool_id: toolId,
              action: 'analyze',
              route: null,
              query: {},
              params,
              search_text: null,
              prefill: {},
              confidence: 0.9,
              mode: 'rules',
              reply: 'Tahlil qilinmoqda...',
              candidates: [],
            },
            { port, token, userRole, currentRoute: location.pathname },
          );
        });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('app:open-agent-command', onCustomOpen);
    window.addEventListener('app:agent-ask', onAgentAsk);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('app:open-agent-command', onCustomOpen);
      window.removeEventListener('app:agent-ask', onAgentAsk);
      stopVoice();
    };
  }, [location.pathname, port, stopVoice, token, userRole]);

  useEffect(() => {
    if (!open) {
      stopVoice();
      return;
    }
    setCommandText('');
    if (!manifestSyncedRef.current) {
      manifestSyncedRef.current = true;
      void syncAgentManifest(port, token).catch(() => {
        manifestSyncedRef.current = false;
      });
    }
    // Auto-start listening immediately when Alt+K opens so user can speak right away
    startVoice();
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [open, port, token, startVoice, stopVoice]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runCommand(commandText);
  };

  const toggleVoiceInput = () => {
    if (listening || connectingVoice) {
      stopVoice();
      return;
    }
    startVoice();
  };

  const handleCandidateClick = (cand: CommandCandidate) => {
    applyResponse({
      ok: true,
      domain_id: cand.domain_id,
      tool_id: cand.tool_id,
      action: cand.route ? 'navigate' : 'global_search',
      route: cand.route,
      query: {},
      search_text: null,
      prefill: {},
      confidence: cand.score,
      mode: 'rules',
      reply: `${cand.title} ochilmoqda.`,
      candidates: [],
    });
  };

  if (!open) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg p-4 gap-3">
        <div className="flex items-center justify-between gap-2 pr-6">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            <DialogTitle className="text-sm font-semibold">Applications Agent</DialogTitle>
            {listening ? (
              <Badge className="gap-1 bg-destructive/15 text-destructive border-destructive/30 text-[10px]">
                <span className="h-1.5 w-1.5 rounded-full bg-destructive animate-pulse" />
                Eshitilmoqda...
              </Badge>
            ) : connectingVoice ? (
              <Badge variant="outline" className="text-[10px] font-normal">
                Mikrofon ulanmoqda...
              </Badge>
            ) : lastMode ? (
              <Badge variant="outline" className="text-[10px] font-normal">
                {lastMode === 'llm' ? 'Lokal AI' : 'Tezkor (0 MB)'}
              </Badge>
            ) : null}
          </div>
          <DialogDescription className="text-[11px]">
            <kbd className="rounded border px-1 py-0.5 font-mono text-[10px]">Alt</kbd> +{' '}
            <kbd className="rounded border px-1 py-0.5 font-mono text-[10px]">K</kbd>
          </DialogDescription>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <Input
            ref={inputRef}
            data-voice-ignore="true"
            value={commandText}
            onChange={(e) => {
              // If user starts typing manually, pause the mic so keyboard input isn't overwritten
              if (listening || connectingVoice) stopVoice();
              setCommandText(e.target.value);
            }}
            placeholder={
              listening
                ? 'Gapiring... (masalan: "Yangi ariza och")'
                : 'Masalan: "Yangi ariza och", "8600... kartani tekshir", "Audit log"'
            }
            disabled={running}
            className="h-9 text-sm"
          />
          <Button
            type="button"
            size="icon"
            variant={listening ? 'destructive' : 'outline'}
            onClick={toggleVoiceInput}
            title={listening ? "Mikrofonni to'xtatish" : 'Ovoz bilan aytish'}
            aria-label={listening ? "Mikrofonni to'xtatish" : 'Ovoz bilan aytish'}
            className={cn('h-9 w-9 shrink-0 cursor-pointer', listening && 'animate-pulse')}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Button
            type="submit"
            size="icon"
            disabled={running || !commandText.trim()}
            title="Bajarish"
            aria-label="Buyruqni bajarish"
            className="h-9 w-9 shrink-0 cursor-pointer"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>

        {lastError && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{lastError}</span>
          </div>
        )}

        {lastReply && !lastError && (
          <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-foreground">
            {lastReply}
          </div>
        )}

        {candidates.length > 0 && (
          <div className="space-y-1.5">
            {candidates.map((cand) => (
              <button
                key={cand.tool_id}
                type="button"
                onClick={() => handleCandidateClick(cand)}
                className="flex w-full items-center justify-between rounded-lg border border-border/60 bg-background px-3 py-2 text-left text-xs hover:bg-muted/50 cursor-pointer transition-colors"
              >
                <span className="font-medium text-foreground">{cand.title}</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
});
