import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Bot,
  KeyRound,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { type FormEvent, memo, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { VoiceWaveCanvas, type VoiceWaveMode } from '@/components/extensions/voice-wave-canvas';
import { openGlobalSearchModal } from '@/components/intelligence/global-search-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { executeAgentAction } from '@/lib/agent/action-executor';
import { runAnalystQuery } from '@/lib/agent/analyst-engine';
import { ensureAgentAutoAuth, resetAgentAutoAuthState } from '@/lib/agent/auto-auth';
import {
  buildAgentClientContext,
  CLIENT_TAB_ID,
  refreshActiveAgentQueries,
} from '@/lib/agent/context-builder';
import { subscribeAgentPageChange } from '@/lib/agent/page-registry';
import {
  type AgentCommandResponse,
  clearAgentBackendSession,
  type ClientContextSnapshot,
  type CommandCandidate,
  sendAgentCommand,
  syncAgentManifest,
} from '@/lib/agent/site-manifest';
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

function getPrimaryWakeName(rawWakeWord: string | undefined | null): string {
  const first = (rawWakeWord || 'Agent')
    .split(/[,;|]/)
    .map((s) => s.trim())
    .find(Boolean);
  return first || 'Agent';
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
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const userRole = useAuthStore((s) => s.user?.role ?? null);
  const isRoot = useAuthStore((s) => s.user?.is_root === true);

  const entry = useExtensionsStore((s) => s.entries.local_voice_bridge ?? EMPTY_EXTENSION_ENTRY);
  const setExtensionSecret = useExtensionsStore((s) => s.setExtensionSecret);
  const wakeWord = useAgentHudStore((s) => s.wakeWord);
  const primaryWakeName = getPrimaryWakeName(wakeWord);
  const port =
    typeof entry.config.port === 'number' ? entry.config.port : DEFAULT_VOICE_BRIDGE_PORT;
  const lang = typeof entry.config.lang === 'string' ? entry.config.lang : 'uz-Latn';
  const token = entry.localSecrets.auth_token ?? '';

  const [open, setOpen] = useState(false);
  const [commandText, setCommandText] = useState('');
  const [tokenDraft, setTokenDraft] = useState('');
  const [running, setRunning] = useState(false);
  const [listening, setListening] = useState(false);
  const [connectingVoice, setConnectingVoice] = useState(false);
  const [wakeMode, setWakeMode] = useState(false);
  const [wakeEnabledOnAgent, setWakeEnabledOnAgent] = useState(false);
  const [speechPulse, setSpeechPulse] = useState(0);
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [lastMode, setLastMode] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<CommandCandidate[]>(EMPTY_CANDIDATES);

  const manifestSyncedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const voiceSeqRef = useRef(0);
  const wakeActiveRef = useRef(false);
  const finalVoicePartsRef = useRef<string[]>([]);
  const autoRunTimerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const applyResponseRef = useRef<(res: AgentCommandResponse) => void>(() => {});
  const passiveWsRef = useRef<WebSocket | null>(null);
  const prevAuthRef = useRef(isAuthenticated);
  const tokenRef = useRef(token);
  const buildContextRef = useRef<() => ClientContextSnapshot>(() => ({
    current_route: '/',
    user_role: null,
    is_authenticated: false,
  }));

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  const clearAutoRunTimer = useCallback(() => {
    if (autoRunTimerRef.current !== null) {
      window.clearTimeout(autoRunTimerRef.current);
      autoRunTimerRef.current = null;
    }
  }, []);

  const stopVoice = useCallback(() => {
    voiceSeqRef.current += 1;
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
    return buildAgentClientContext({
      pathname: location.pathname,
      userRole,
      isRoot,
      isAuthenticated,
      queryClient,
    });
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
        refreshActiveData: () => refreshActiveAgentQueries(queryClient),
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
        onProposeAction: (proposal) => {
          useAgentHudStore.getState().setPendingProposal(proposal);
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
    await ensureAgentAutoAuth(port, {
      userId,
      userRole,
      isRoot,
      force: true,
    });
  }, [isAuthenticated, isRoot, port, userId, userRole]);

  const pushBackendSessionRef = useRef(pushBackendSession);
  useEffect(() => {
    pushBackendSessionRef.current = pushBackendSession;
  }, [pushBackendSession]);

  // Clear RAM-only backend session, web_token, and AI memory on desktop agent immediately on logout
  useEffect(() => {
    const wasAuthenticated = prevAuthRef.current;
    prevAuthRef.current = isAuthenticated;
    if (wasAuthenticated && !isAuthenticated) {
      const activeToken = tokenRef.current;
      resetAgentAutoAuthState();
      void clearAgentBackendSession(port, activeToken).finally(() => {
        setExtensionSecret('local_voice_bridge', 'auth_token', '');
      });
    }
  }, [isAuthenticated, port, setExtensionSecret]);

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

      void (async () => {
        const resolvedToken =
          (await ensureAgentAutoAuth(port, { userId, userRole, isRoot })) ?? token;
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
            sendVoiceBridgeWsAuth(ws, resolvedToken);
            useAgentHudStore.getState().setConnected(true);
            void checkVoiceBridgeHealth(port, resolvedToken)
              .then((h) => {
                if (!closed) {
                  if (h.wake_word) {
                    useAgentHudStore.getState().setConnected(true, h.wake_word);
                  }
                  setWakeEnabledOnAgent(Boolean(h.wake_word_enabled));
                }
              })
              .catch(() => undefined);
            sendLivePageContext();
            if (!manifestSyncedRef.current) {
              manifestSyncedRef.current = true;
              void syncAgentManifest(port, resolvedToken).catch(() => {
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
                setWakeEnabledOnAgent(true);
                if (!document.hidden) {
                  wakeActiveRef.current = true;
                  setWakeMode(true);
                  setCommandText('');
                  setLastError(null);
                  setLastReply(null);
                  setCandidates(EMPTY_CANDIDATES);
                  setRunning(false);
                  setConnectingVoice(false);
                  setListening(true);
                  setSpeechPulse((p) => p + 1);
                  setOpen(true);
                }
                if (wakeArmedTimer) window.clearTimeout(wakeArmedTimer);
                wakeArmedTimer = window.setTimeout(() => {
                  wakeArmedTimer = null;
                  const cur = useAgentHudStore.getState();
                  if (cur.status === 'armed') {
                    cur.setStatus(cur.connected ? 'ready' : 'offline');
                  }
                  if (wakeActiveRef.current) {
                    wakeActiveRef.current = false;
                    setWakeMode(false);
                    setListening(false);
                    setOpen(false);
                  }
                }, 8200);
              } else if (msg.type === 'wake_heard') {
                if (wakeArmedTimer) {
                  window.clearTimeout(wakeArmedTimer);
                  wakeArmedTimer = null;
                }
                const hud = useAgentHudStore.getState();
                if (msg.stage === 'error') {
                  wakeActiveRef.current = false;
                  setWakeMode(false);
                  setRunning(false);
                  setListening(false);
                  setLastError(msg.text);
                  if (hud.status === 'armed') {
                    hud.setStatus(hud.connected ? 'ready' : 'offline');
                  }
                } else {
                  hud.setHeardText(msg.text);
                  if (hud.status === 'armed') {
                    hud.setStatus('ready');
                  }
                  if (!document.hidden) {
                    wakeActiveRef.current = true;
                    setWakeMode(true);
                    setCommandText(msg.text);
                    setLastError(null);
                    setListening(false);
                    setRunning(true);
                    setSpeechPulse((p) => p + 1);
                    setOpen(true);
                  }
                }
              } else if (msg.type === 'agent_step') {
                if (msg.target_tab_id && msg.target_tab_id !== CLIENT_TAB_ID) {
                  return;
                }
                if (!msg.target_tab_id && document.hidden) {
                  return;
                }
                const hud = useAgentHudStore.getState();
                hud.setStatus('analyzing');
                hud.setActiveStep({
                  step: msg.step,
                  maxSteps: msg.max_steps,
                  label: msg.label,
                });
              } else if (msg.type === 'agent_command') {
                // Single-tab guard: ignore commands addressed to another tab (or received while hidden)
                if (msg.target_tab_id && msg.target_tab_id !== CLIENT_TAB_ID) {
                  return;
                }
                if (!msg.target_tab_id && document.hidden) {
                  return;
                }
                if (wakeArmedTimer) {
                  window.clearTimeout(wakeArmedTimer);
                  wakeArmedTimer = null;
                }
                wakeActiveRef.current = false;
                setWakeMode(false);
                setRunning(false);
                setListening(false);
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
      })();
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
  }, [isAuthenticated, isRoot, port, sendLivePageContext, token, userId, userRole]);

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
        const activeToken =
          token ||
          (isAuthenticated
            ? ((await ensureAgentAutoAuth(port, { userId, userRole, isRoot })) ?? '')
            : '');
        const res = await sendAgentCommand(port, trimmed, buildContextSnapshot(), activeToken);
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
    [
      applyResponse,
      buildContextSnapshot,
      isAuthenticated,
      isRoot,
      port,
      stopVoice,
      token,
      userId,
      userRole,
    ],
  );

  const startVoice = useCallback(() => {
    stopVoice();
    const mySeq = voiceSeqRef.current;
    setLastError(null);
    setLastReply(null);
    setCandidates(EMPTY_CANDIDATES);
    finalVoicePartsRef.current = [];
    setConnectingVoice(true);

    void (async () => {
      const resolvedToken =
        token ||
        (isAuthenticated
          ? ((await ensureAgentAutoAuth(port, { userId, userRole, isRoot })) ?? '')
          : '');
      if (voiceSeqRef.current !== mySeq) return;

      const ws = new WebSocket(getVoiceBridgeWsUrl(port));
      wsRef.current = ws;

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        sendVoiceBridgeWsAuth(ws, resolvedToken);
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
            if (joined) {
              setCommandText(joined);
              setSpeechPulse((p) => p + 1);
            }
          } else if (msg.type === 'final') {
            if (msg.text?.trim()) {
              finalVoicePartsRef.current.push(msg.text.trim());
              const full = finalVoicePartsRef.current.join(' ').trim();
              setCommandText(full);
              setSpeechPulse((p) => p + 1);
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
            setSpeechPulse((p) => p + 1);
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
    })();
  }, [
    clearAutoRunTimer,
    isAuthenticated,
    isRoot,
    lang,
    port,
    runCommand,
    stopVoice,
    token,
    userId,
    userRole,
  ]);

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
      void (async () => {
        const activeToken =
          token ||
          (isAuthenticated
            ? ((await ensureAgentAutoAuth(port, { userId, userRole, isRoot })) ?? '')
            : '');
        try {
          const res = await sendAgentCommand(port, text, buildContextRef.current(), activeToken);
          applyResponseRef.current(res);
        } catch {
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
            { port, token: activeToken, userRole, isRoot, currentRoute: location.pathname },
          );
        }
      })();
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
  }, [isAuthenticated, isRoot, location.pathname, port, stopVoice, token, userId, userRole]);

  useEffect(() => {
    if (!open) {
      wakeActiveRef.current = false;
      setWakeMode(false);
      stopVoice();
      return;
    }
    if (!manifestSyncedRef.current) {
      manifestSyncedRef.current = true;
      void syncAgentManifest(port, token).catch(() => {
        manifestSyncedRef.current = false;
      });
    }
    // When triggered by wake word ("Agent" / custom name), desktop agent is already listening!
    if (wakeActiveRef.current) {
      return;
    }
    setCommandText('');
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
    if (wakeMode) {
      wakeActiveRef.current = false;
      setWakeMode(false);
      setListening(false);
      return;
    }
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

  const handleOpenTextChat = () => {
    stopVoice();
    setOpen(false);
    useAgentHudStore.getState().setPanelOpen(true);
  };

  const handleSaveQuickToken = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = tokenDraft.trim();
    if (!cleaned) return;
    setExtensionSecret('local_voice_bridge', 'auth_token', cleaned);
    setTokenDraft('');
    setLastError(null);
    toast.success('Agent tokeni saqlandi — mikrofon ulanmoqda...');
  };

  if (!open) {
    return null;
  }

  const isAuthError = Boolean(lastError && /autentifikatsiya|token|401|403/i.test(lastError));
  const waveMode: VoiceWaveMode = running
    ? 'processing'
    : listening
      ? 'listening'
      : connectingVoice
        ? 'connecting'
        : 'idle';

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden border-primary/30">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-3 pr-11 border-b border-border/60 bg-background">
          <div className="flex items-center gap-2 min-w-0">
            <Bot className="h-4 w-4 text-primary shrink-0" />
            <DialogTitle className="text-sm font-semibold truncate">
              {primaryWakeName} — Ovozli AI
            </DialogTitle>
            {wakeMode && (
              <Badge className="text-[10px] bg-primary/15 text-primary border-primary/30">
                Ismi bilan chaqirildi
              </Badge>
            )}
            {lastMode && !listening && !connectingVoice && !running && !wakeMode && (
              <Badge variant="outline" className="text-[10px] font-normal">
                {lastMode === 'llm' ? 'Lokal AI' : 'Tezkor'}
              </Badge>
            )}
          </div>
          <DialogDescription className="text-[11px] shrink-0">
            <kbd className="border px-1 py-0.5 font-mono text-[10px]">Alt</kbd> +{' '}
            <kbd className="border px-1 py-0.5 font-mono text-[10px]">K</kbd>
          </DialogDescription>
        </div>

        {/* Full-bleed glowing fluid silk ribbon soundstage (E-Cyber Cobalt/Cyan/Indigo) */}
        <div className="relative bg-[#050918]">
          <VoiceWaveCanvas mode={waveMode} speechPulse={speechPulse} className="h-40 border-0" />

          {/* Status pill overlaid subtly at top-center of soundstage */}
          <div className="pointer-events-none absolute inset-x-0 top-2.5 flex justify-center">
            <span className="inline-flex items-center gap-1.5 border border-sky-400/25 bg-[#070d24]/80 px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-sky-200">
              {running ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-sky-300" />
                  Buyruq bajarilmoqda...
                </>
              ) : connectingVoice ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin text-sky-300" />
                  Mikrofon ulanmoqda...
                </>
              ) : listening ? (
                <>
                  <span className="h-1.5 w-1.5 bg-sky-400 animate-pulse" />
                  Eshitilmoqda — gapiring...
                </>
              ) : (
                'Mikrofon pauzada'
              )}
            </span>
          </div>

          {/* Compact mic toggle trigger docked at bottom-right of soundstage */}
          <button
            type="button"
            onClick={toggleVoiceInput}
            disabled={running}
            title={listening ? "Mikrofonni to'xtatish" : 'Ovoz bilan aytish'}
            aria-label={listening ? "Mikrofonni to'xtatish" : 'Ovoz bilan aytish'}
            className={cn(
              'absolute bottom-2.5 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer',
              listening
                ? 'bg-primary/90 text-primary-foreground border-sky-400/50 hover:bg-primary'
                : 'bg-[#0a122e]/90 text-sky-200 border-sky-400/25 hover:border-sky-400/60 hover:text-white',
            )}
          >
            {listening ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            {listening ? "To'xtatish" : 'Gapirish'}
          </button>
        </div>

        {/* Live transcript & actions body */}
        <div className="p-5 space-y-3.5 bg-background">
          <div className="text-center min-h-[2.75rem] flex items-center justify-center px-1">
            {commandText ? (
              <p className="text-sm font-medium text-foreground break-words">“{commandText}”</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Masalan: “Yangi ariza och”, “Eng xavfli firibgarlar”, “8600... kartani tekshir”
              </p>
            )}
          </div>

          {/* Optional send button when user paused mic with text */}
          {!listening && !running && commandText.trim() && (
            <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full">
              <Input
                ref={inputRef}
                data-voice-ignore="true"
                value={commandText}
                onChange={(e) => setCommandText(e.target.value)}
                className="h-9 text-xs"
              />
              <Button type="submit" size="sm" className="h-9 gap-1.5 cursor-pointer shrink-0">
                <Send className="h-3.5 w-3.5" />
                Bajarish
              </Button>
            </form>
          )}

          {lastError && (
            <div className="space-y-2.5 border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
              <div className="flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{lastError}</span>
              </div>
              {isAuthError && (
                <form onSubmit={handleSaveQuickToken} className="flex items-center gap-2 pt-1">
                  <Input
                    data-voice-ignore="true"
                    type="password"
                    value={tokenDraft}
                    onChange={(e) => setTokenDraft(e.target.value)}
                    placeholder="Desktop Agent Auth Tokenini kiriting..."
                    className="h-8 text-xs bg-background text-foreground"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!tokenDraft.trim()}
                    className="h-8 gap-1 text-xs shrink-0 cursor-pointer"
                  >
                    <KeyRound className="h-3 w-3" />
                    Ulash
                  </Button>
                </form>
              )}
            </div>
          )}

          {lastReply && !lastError && (
            <div className="border border-border/60 bg-muted/30 px-3 py-2 text-xs text-foreground text-center">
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
                  className="flex w-full items-center justify-between border border-border/60 bg-background px-3 py-2 text-left text-xs hover:bg-muted/50 cursor-pointer transition-colors"
                >
                  <span className="font-medium text-foreground">{cand.title}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}

          {/* Footer: wake-word hint + switch to bottom-right Robot Chat */}
          <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-border/60 text-[11px] text-muted-foreground">
            <span>
              {wakeEnabledOnAgent ? `“${primaryWakeName}” deb chaqiring yoki Esc` : 'Yopish: Esc'}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleOpenTextChat}
              className="h-7 gap-1.5 px-2 text-xs text-primary hover:text-primary cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Yozib berish (Chat)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
});
