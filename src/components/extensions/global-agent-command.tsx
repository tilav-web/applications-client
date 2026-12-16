import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, KeyRound, ShieldAlert } from 'lucide-react';
import { type FormEvent, memo, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { VoiceWaveCanvas, type VoiceWaveMode } from '@/components/extensions/voice-wave-canvas';
import { openGlobalSearchModal } from '@/components/intelligence/global-search-modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { executeAgentAction } from '@/lib/agent/action-executor';
import { runAnalystQuery } from '@/lib/agent/analyst-engine';
import { ensureAgentAutoAuth, resetAgentAutoAuthState } from '@/lib/agent/auto-auth';
import {
  buildAgentClientContext,
  CLIENT_TAB_ID,
  refreshActiveAgentQueries,
} from '@/lib/agent/context-builder';
import { asksToOpen, pickOpenTarget } from '@/lib/agent/open-intent';
import { subscribeAgentPageChange } from '@/lib/agent/page-registry';
import {
  type AgentCommandResponse,
  clearAgentBackendSession,
  type ClientContextSnapshot,
  type CommandCandidate,
  sendAgentCommand,
  syncAgentManifest,
} from '@/lib/agent/site-manifest';
import { buildSpokenAnswer } from '@/lib/agent/spoken-answer';
import { buildTurnLog, sendTurnLog } from '@/lib/agent/turn-log';
import {
  checkVoiceBridgeHealth,
  getVoiceBridgeWsUrl,
  sendVoiceBridgeWsAuth,
  speakViaVoiceBridge,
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
  const [speechPulse, setSpeechPulse] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<CommandCandidate[]>(EMPTY_CANDIDATES);

  const manifestSyncedRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const voiceSeqRef = useRef(0);
  const wakeActiveRef = useRef(false);
  const finalVoicePartsRef = useRef<string[]>([]);
  const autoRunTimerRef = useRef<number | null>(null);
  const applyResponseRef = useRef<(res: AgentCommandResponse, voiceReply?: boolean) => void>(
    () => {},
  );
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
    (res: AgentCommandResponse, voiceReply = false) => {
      // Voice command (Siri-style): the agent says the outcome aloud through the PC speakers.
      const say = (text: string) => {
        if (voiceReply) void speakViaVoiceBridge(port, tokenRef.current || token, text);
      };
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
            onSettled: (entry) => {
              if (isAuthenticated) {
                sendTurnLog(
                  buildTurnLog(analyzeRes, {
                    currentRoute: location.pathname,
                    voice: voiceReply,
                    entry,
                  }),
                );
              }
              // "…tushganini och": open the matching application or the filtered list.
              const question = analyzeRes.params?.question || '';
              const target = asksToOpen(question) ? pickOpenTarget(entry) : null;
              if (target) {
                void navigate(target);
                say(
                  target.includes('?')
                    ? `${buildSpokenAnswer({ ...entry, highlights: [] })} Ro‘yxatni ochdim.`
                    : 'Arizani ochdim.',
                );
                return;
              }
              say(buildSpokenAnswer(entry));
            },
          });
        },
        onProposeAction: (proposal) => {
          useAgentHudStore.getState().setPendingProposal(proposal);
        },
      });

      if (isAuthenticated && res.action !== 'analyze') {
        sendTurnLog(
          buildTurnLog(res, {
            currentRoute: location.pathname,
            voice: voiceReply,
            message: exec.message,
            executed: exec.executed,
          }),
        );
      }
      if (exec.executed) {
        setLastError(null);
        setCandidates(EMPTY_CANDIDATES);
        if (res.action !== 'analyze') {
          toast.success(exec.message);
          say(exec.message);
        }
        setOpen(false);
        setCommandText('');
      } else if (exec.reason === 'forbidden') {
        setLastError(exec.message);
        setCandidates(EMPTY_CANDIDATES);
        toast.error(exec.message);
        say(`Kechirasiz, ${exec.message}`);
      } else if (exec.reason === 'disambiguate') {
        say('Bir nechta variant topildi, ekrandan tanlang.');
        setLastError(null);
        setCandidates(res.candidates ?? EMPTY_CANDIDATES);
        setOpen(true);
      } else if (exec.reason === 'unauthenticated') {
        setOpen(false);
      } else {
        setLastError(exec.message);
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
    let stepWatchdog: number | null = null;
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
                if (!closed && h.wake_word) {
                  useAgentHudStore.getState().setConnected(true, h.wake_word);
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
                if (!document.hidden) {
                  wakeActiveRef.current = true;
                  setWakeMode(true);
                  setCommandText('');
                  setLastError(null);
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
                // Progress of a query this tab did not start (another client of the agent):
                // showing it would leave the HUD "loading" with no card to finish it.
                if (!hud.entries.some((e) => e.loading || e.aiLoading)) {
                  return;
                }
                hud.setStatus('analyzing');
                hud.setActiveStep({
                  step: msg.step,
                  maxSteps: msg.max_steps,
                  label: msg.label,
                });
                if (stepWatchdog) window.clearTimeout(stepWatchdog);
                stepWatchdog = window.setTimeout(() => {
                  stepWatchdog = null;
                  const cur = useAgentHudStore.getState();
                  if (cur.activeStep && !cur.entries.some((e) => e.loading || e.aiLoading)) {
                    cur.setActiveStep(null);
                    cur.setStatus(cur.connected ? 'ready' : 'offline');
                  }
                }, 60_000);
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
                applyResponseRef.current(msg.command, msg.voice_reply === true);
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
      if (stepWatchdog !== null) {
        window.clearTimeout(stepWatchdog);
        stepWatchdog = null;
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
      } else if (e.key === 'Escape') {
        setOpen(false);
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
  }, [open, port, token, startVoice, stopVoice]);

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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ovozli AI Agent"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040818]/55 backdrop-blur-md animate-in fade-in duration-150 px-4"
    >
      {/* Pure frameless glowing silk wave floating over blurred backdrop */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          toggleVoiceInput();
        }}
        disabled={running}
        aria-label={listening ? "Mikrofonni to'xtatish" : 'Ovoz bilan aytish'}
        className="w-[min(92vw,760px)] cursor-pointer bg-transparent border-0 p-0 focus:outline-none"
      >
        <VoiceWaveCanvas
          transparent
          mode={waveMode}
          speechPulse={speechPulse}
          className="h-44 sm:h-52"
        />
      </button>

      {/* Live spoken text floats cleanly below the wave only while speaking */}
      {commandText && (
        <p
          onClick={(e) => e.stopPropagation()}
          className="mt-2 max-w-xl text-center text-base sm:text-lg font-medium text-white/95 drop-shadow break-words"
        >
          “{commandText}”
        </p>
      )}

      {/* Minimal translucent error pill only if mic/auth fails */}
      {lastError && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 max-w-md space-y-2 border border-red-400/35 bg-red-950/75 px-4 py-2 text-xs text-red-100"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-red-300" />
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

      {/* Disambiguation choices only when needed */}
      {candidates.length > 0 && (
        <div onClick={(e) => e.stopPropagation()} className="mt-4 w-full max-w-sm space-y-1.5">
          {candidates.map((cand) => (
            <button
              key={cand.tool_id}
              type="button"
              onClick={() => handleCandidateClick(cand)}
              className="flex w-full items-center justify-between border border-sky-400/25 bg-[#08102b]/80 px-3.5 py-2 text-left text-xs text-white/95 hover:bg-primary/40 cursor-pointer transition-colors"
            >
              <span className="font-medium">{cand.title}</span>
              <ArrowRight className="h-3.5 w-3.5 text-sky-300" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
