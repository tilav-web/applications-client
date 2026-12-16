import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Send,
  ShieldAlert,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, memo, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { openGlobalSearchModal } from '@/components/intelligence/global-search-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { executeAgentAction, isSafeInternalAgentRoute } from '@/lib/agent/action-executor';
import { runAnalystQuery } from '@/lib/agent/analyst-engine';
import { buildAgentClientContext, refreshActiveAgentQueries } from '@/lib/agent/context-builder';
import { resolveOfflineBrowserIntent } from '@/lib/agent/offline-fallback';
import { sendAgentCommand } from '@/lib/agent/site-manifest';
import { agentApi } from '@/lib/api/agent';
import { cn } from '@/lib/utils';
import {
  DEFAULT_VOICE_BRIDGE_PORT,
  EMPTY_EXTENSION_ENTRY,
  useAuthStore,
  useExtensionsStore,
} from '@/store';
import {
  type AgentActiveStep,
  type AnalystCardEntry,
  type AnalystKpiItem,
  useAgentHudStore,
} from '@/store/use-agent-hud-store';

import { AgentSpeakButton } from './agent-speak-button';

function dispatchAgentVoicePrompt(): void {
  window.dispatchEvent(new Event('app:open-agent-command'));
}

function formatChatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function kpiToneClass(tone: AnalystKpiItem['tone']): string {
  switch (tone) {
    case 'primary':
      return 'border-primary/25 bg-primary/5 text-primary';
    case 'danger':
      return 'border-destructive/30 bg-destructive/5 text-destructive';
    case 'warning':
      return 'border-amber-500/30 bg-amber-500/5 text-amber-600 dark:text-amber-400';
    case 'success':
      return 'border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400';
    default:
      return 'border-border/70 bg-muted/30 text-foreground';
  }
}

const ChatTurn = memo(function ChatTurn({
  entry,
  expanded,
  activeStep,
  onNavigate,
  onPaginate,
  onFeedback,
}: {
  entry: AnalystCardEntry;
  expanded: boolean;
  activeStep?: AgentActiveStep | null;
  onNavigate: (route: string) => void;
  onPaginate?: (page: number, limit: number) => void;
  onFeedback?: (
    entry: AnalystCardEntry,
    rating: 'up' | 'down',
    options?: { correctedToolId?: string; userNote?: string; rerunAlternative?: boolean },
  ) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [showCorrection, setShowCorrection] = useState(false);
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [noteText, setNoteText] = useState('');

  const handleCopy = () => {
    const lines = [
      entry.topic,
      ...entry.kpis.map((k) => `${k.label}: ${k.value}`),
      entry.summary,
      ...entry.highlights.map((h) => `• ${h}`),
    ]
      .filter(Boolean)
      .join('\n');
    void navigator.clipboard?.writeText(lines).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  const showReportHeader =
    !entry.loading &&
    !entry.error &&
    Boolean(entry.topic?.trim()) &&
    (entry.kpis.length > 0 || entry.highlights.length > 0);

  return (
    <div className="space-y-2.5">
      {/* User message bubble (right) */}
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary text-primary-foreground px-3.5 py-2 text-xs leading-relaxed shadow-2xs">
          <div>{entry.question}</div>
          <div className="text-[9px] text-primary-foreground/70 text-right mt-1">
            {formatChatTime(entry.createdAt)}
          </div>
        </div>
      </div>

      {/* Assistant message bubble (left) */}
      <div className="flex items-start gap-2">
        <div className="h-7 w-7 rounded-full bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0 mt-0.5">
          <Bot className="h-3.5 w-3.5" />
        </div>

        <div className="group relative flex-1 min-w-0 rounded-2xl rounded-tl-sm border border-border/80 bg-muted/25 px-3.5 py-2.5 space-y-2.5">
          {showReportHeader ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-semibold text-foreground truncate">
                  {entry.topic}
                </span>
                {entry.mode === 'llm' && (
                  <Badge variant="outline" className="text-[9px] px-1.5 py-0 gap-0.5 shrink-0">
                    <Sparkles className="h-2.5 w-2.5 text-primary" />
                    Lokal AI
                  </Badge>
                )}
              </div>
              <button
                type="button"
                onClick={handleCopy}
                title="Xulosani nusxalash"
                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer shrink-0"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          ) : (
            !entry.loading &&
            !entry.error && (
              <button
                type="button"
                onClick={handleCopy}
                title="Xabarni nusxalash"
                className="absolute top-2 right-2 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/80 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            )
          )}

          {entry.loading ? (
            <div className="space-y-1.5 py-2">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
                <span>
                  {activeStep
                    ? `Qadam ${activeStep.step}/${activeStep.maxSteps}: ${activeStep.label}`
                    : entry.loadingText || 'Tizim ma‘lumotlari yig‘ilmoqda...'}
                </span>
              </div>
              {activeStep && (
                <div className="h-1 w-full rounded-full bg-primary/15 overflow-hidden">
                  <div
                    className="h-full bg-primary transition-[width] duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(12, Math.round((activeStep.step / Math.max(1, activeStep.maxSteps)) * 100)))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          ) : entry.error ? (
            <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-xs text-destructive">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{entry.error}</span>
            </div>
          ) : (
            <>
              {entry.kpis.length > 0 && (
                <div
                  className={cn(
                    'grid gap-1.5',
                    expanded ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2',
                  )}
                >
                  {entry.kpis.map((kpi) => (
                    <div
                      key={kpi.label}
                      className={cn('rounded-lg border px-2.5 py-1.5', kpiToneClass(kpi.tone))}
                    >
                      <div className="text-[10px] opacity-80 truncate">{kpi.label}</div>
                      <div className="text-xs font-bold mt-0.5 truncate">{kpi.value}</div>
                    </div>
                  ))}
                </div>
              )}

              {entry.summary && (
                <div className="text-xs leading-relaxed text-foreground/95">
                  {entry.summary}
                  {!entry.aiLoading && (
                    <AgentSpeakButton
                      text={[entry.summary, ...entry.highlights].join('. ')}
                      className="ml-1 -my-1"
                    />
                  )}
                  {entry.aiLoading && (
                    <span className="inline-flex items-center gap-1 ml-1.5 text-[10px] text-primary">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      AI tahlil...
                    </span>
                  )}
                </div>
              )}

              {entry.highlights.length > 0 && (
                <ul className="space-y-1 text-[11px] text-muted-foreground border-t border-border/50 pt-2">
                  {entry.highlights.map((h, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="text-primary mt-0.5">•</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}

              {entry.links.some((lnk) => isSafeInternalAgentRoute(lnk.route)) && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {entry.links
                    .filter((lnk) => isSafeInternalAgentRoute(lnk.route))
                    .map((lnk) => (
                      <button
                        key={`${lnk.route}-${lnk.label}`}
                        type="button"
                        onClick={() => onNavigate(lnk.route)}
                        className="inline-flex items-center gap-1 rounded-md border border-primary/25 bg-primary/5 hover:bg-primary/15 px-2 py-1 text-[11px] font-medium text-primary transition-colors cursor-pointer"
                      >
                        <span>{lnk.label}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    ))}
                </div>
              )}

              {entry.pagination && entry.pagination.total_pages > 1 && onPaginate && (
                <div className="flex items-center justify-between gap-2 pt-2 mt-1 border-t border-border/50 text-[11px]">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={entry.pagination.page <= 1}
                    onClick={() => onPaginate(entry.pagination!.page - 1, entry.pagination!.limit)}
                    className="h-7 px-2 text-[11px] gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="h-3 w-3" />
                    Oldingi
                  </Button>
                  <span className="text-muted-foreground font-medium">
                    Sahifa {entry.pagination.page} / {entry.pagination.total_pages} (
                    {entry.pagination.total} ta)
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={entry.pagination.page >= entry.pagination.total_pages}
                    onClick={() => onPaginate(entry.pagination!.page + 1, entry.pagination!.limit)}
                    className="h-7 px-2 text-[11px] gap-1 cursor-pointer"
                  >
                    Keyingi
                    <ChevronRight className="h-3 w-3" />
                  </Button>
                </div>
              )}

              {!entry.loading && onFeedback && (
                <div className="pt-1.5 mt-1 border-t border-border/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {entry.feedbackState === 'up' ? (
                        <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          Rahmat! Fikringiz saqlandi.
                        </span>
                      ) : entry.feedbackState === 'down' && !showCorrection ? (
                        <span className="text-[10px] font-medium text-muted-foreground">
                          Tuzatish yuborildi — rahmat!
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setShowCorrection(false);
                              onFeedback(entry, 'up');
                            }}
                            title="To‘g‘ri bajarildi"
                            aria-label="To‘g‘ri bajarildi"
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-emerald-600 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                          >
                            <ThumbsUp className="h-3 w-3" />
                            <span>To‘g‘ri</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowCorrection((v) => !v)}
                            title="Noto‘g‘ri tushundi — tuzatish"
                            aria-label="Noto‘g‘ri tushundi"
                            className={cn(
                              'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] transition-colors cursor-pointer',
                              showCorrection
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                : 'text-muted-foreground hover:text-amber-600 hover:bg-amber-500/10',
                            )}
                          >
                            <ThumbsDown className="h-3 w-3" />
                            <span>Noto‘g‘ri</span>
                          </button>
                        </>
                      )}
                    </div>
                    {typeof entry.latencyMs === 'number' && entry.latencyMs > 0 && (
                      <span className="text-[9px] text-muted-foreground/70">
                        {entry.routingMode === 'fast_path' ? '⚡ ' : ''}
                        {entry.latencyMs} ms
                      </span>
                    )}
                  </div>

                  {showCorrection && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2 space-y-2">
                      <div className="text-[11px] font-medium text-foreground">
                        Qaysi birini nazarda tutgan edingiz?
                      </div>
                      {entry.candidates && entry.candidates.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {entry.candidates.slice(0, 3).map((alt) => (
                            <button
                              key={alt.tool_id}
                              type="button"
                              onClick={() => {
                                setShowCorrection(false);
                                setShowNoteInput(false);
                                onFeedback(entry, 'down', {
                                  correctedToolId: alt.tool_id,
                                  rerunAlternative: true,
                                });
                              }}
                              className="rounded-md border border-primary/30 bg-background hover:bg-primary/10 px-2 py-1 text-[11px] font-medium text-foreground transition-colors cursor-pointer"
                            >
                              {alt.title}
                            </button>
                          ))}
                        </div>
                      )}

                      {!showNoteInput ? (
                        <button
                          type="button"
                          onClick={() => setShowNoteInput(true)}
                          className="text-[10px] text-primary hover:underline cursor-pointer"
                        >
                          Boshqa narsa (qisqa yozing)
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={noteText}
                            onChange={(e) => setNoteText(e.target.value)}
                            placeholder="Nimani ko‘rmoqchi edingiz? (qisqa yozing)"
                            className="h-7 text-[11px]"
                            maxLength={240}
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={!noteText.trim()}
                            onClick={() => {
                              const cleaned = noteText.trim();
                              if (!cleaned) return;
                              setNoteText('');
                              setShowNoteInput(false);
                              setShowCorrection(false);
                              onFeedback(entry, 'down', { userNote: cleaned });
                            }}
                            className="h-7 px-2.5 text-[11px] cursor-pointer shrink-0"
                          >
                            Yuborish
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
});

/**
 * Live Agent HUD:
 * 1. Compact live-hearing pill below header when wake word triggers while chat is closed.
 * 2. Floating bottom-right AI Chat Widget with optional Fullscreen expansion,
 *    text + voice command input, KPI/chained-search cards, and 1-click navigation links.
 */
export const AgentAnalystHud = memo(function AgentAnalystHud() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userRole = useAuthStore((s) => s.user?.role ?? null);
  const isRoot = useAuthStore((s) => s.user?.is_root === true);
  const extEntry = useExtensionsStore((s) => s.entries.local_voice_bridge ?? EMPTY_EXTENSION_ENTRY);
  const port =
    typeof extEntry.config.port === 'number' ? extEntry.config.port : DEFAULT_VOICE_BRIDGE_PORT;
  const token = extEntry.localSecrets.auth_token ?? '';

  const {
    connected,
    wakeWord,
    status,
    lastHeardText,
    panelOpen,
    expanded,
    entries,
    activeStep,
    setPanelOpen,
    setExpanded,
    toggleExpanded,
    setHeardText,
    setStatus,
    setPendingProposal,
    addEntry,
    updateEntry,
    clearEntries,
  } = useAgentHudStore(
    useShallow((s) => ({
      connected: s.connected,
      wakeWord: s.wakeWord,
      status: s.status,
      lastHeardText: s.lastHeardText,
      panelOpen: s.panelOpen,
      expanded: s.expanded,
      entries: s.entries,
      activeStep: s.activeStep,
      setPanelOpen: s.setPanelOpen,
      setExpanded: s.setExpanded,
      toggleExpanded: s.toggleExpanded,
      setHeardText: s.setHeardText,
      setStatus: s.setStatus,
      setPendingProposal: s.setPendingProposal,
      addEntry: s.addEntry,
      updateEntry: s.updateEntry,
      clearEntries: s.clearEntries,
    })),
  );

  const [questionInput, setQuestionInput] = useState('');
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to newest chat turn
  useEffect(() => {
    if (!panelOpen) return;
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [panelOpen, entries]);

  // Focus text input when opening chat
  useEffect(() => {
    if (!panelOpen) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [panelOpen, expanded]);

  // Escape minimizes fullscreen first, or closes compact chat
  useEffect(() => {
    if (!panelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (expanded) {
        setExpanded(false);
      } else {
        setPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panelOpen, expanded, setExpanded, setPanelOpen]);

  const handleNavigate = (route: string) => {
    if (!isSafeInternalAgentRoute(route)) {
      return;
    }
    if (expanded) {
      setExpanded(false);
    }
    void navigate(route);
  };

  const resetIdleStatus = () => {
    const cur = useAgentHudStore.getState();
    cur.setStatus(cur.connected ? 'ready' : 'offline');
  };

  const askQuestion = (rawText: string, forceToolId?: string) => {
    const q = rawText.trim();
    if (!q) return;
    const entryId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setHeardText(q);
    setStatus('analyzing');
    addEntry({
      id: entryId,
      question: q,
      topic: '',
      createdAt: Date.now(),
      loading: true,
      loadingText: forceToolId ? 'Tanlangan bo‘lim ochilmoqda...' : 'O‘ylamoqda...',
      mode: 'llm',
      kpis: [],
      summary: '',
      highlights: [],
      links: [],
    });

    void sendAgentCommand(
      port,
      q,
      buildAgentClientContext({
        pathname: location.pathname,
        userRole,
        isRoot,
        isAuthenticated,
        queryClient,
      }),
      token,
      forceToolId,
    )
      .then((res) => {
        if (res.action === 'analyze') {
          void runAnalystQuery(res, {
            port,
            token,
            userRole,
            isRoot,
            currentRoute: location.pathname,
            existingEntryId: entryId,
          });
          return;
        }
        let delegatedToAnalyst = false;
        let execResult: ReturnType<typeof executeAgentAction> | null = null;
        if (res.ok) {
          execResult = executeAgentAction(res, {
            isAuthenticated,
            userRole,
            isRoot,
            navigate: (to) => handleNavigate(to),
            navigateBack: () => {
              if (expanded) setExpanded(false);
              void navigate(-1);
            },
            refreshActiveData: () => refreshActiveAgentQueries(queryClient),
            openGlobalSearch: (sq) => openGlobalSearchModal(sq),
            onAnalyze: (ar) => {
              delegatedToAnalyst = true;
              void runAnalystQuery(ar, {
                port,
                token,
                userRole,
                isRoot,
                currentRoute: location.pathname,
                existingEntryId: entryId,
              });
            },
            onProposeAction: (proposal) => {
              setPendingProposal(proposal);
            },
          });
        }
        if (delegatedToAnalyst) return;
        const blockedByExec = Boolean(execResult && !execResult.executed);
        const isSuccess = Boolean(res.ok && !blockedByExec);
        const replyText = blockedByExec
          ? execResult?.message || 'Ushbu bo‘limga kirish uchun ruxsat yetarli emas.'
          : res.reply?.trim() || (res.ok ? 'Tayyor.' : 'Buyruqqa mos bo‘lim topilmadi.');
        const safeRoute = isSuccess && isSafeInternalAgentRoute(res.route) ? res.route : null;
        updateEntry(entryId, {
          topic: '',
          loading: false,
          loadingText: undefined,
          mode: isSuccess ? (res.mode === 'llm' ? 'llm' : 'facts') : 'error',
          toolId: res.tool_id ?? null,
          routingMode: res.mode ?? null,
          latencyMs: res.latency_ms ?? null,
          currentRoute: location.pathname,
          candidateToolIds: res.candidate_tool_ids ?? null,
          promptVersion: res.prompt_version ?? null,
          routedParams: res.routed_params ?? null,
          lang: res.lang ?? null,
          candidates: (res.candidates ?? []).slice(0, 3).map((c) => ({
            tool_id: c.tool_id,
            title: c.title,
            route: c.route,
          })),
          kpis: [],
          summary: isSuccess ? replyText : '',
          highlights: [],
          links: safeRoute ? [{ label: 'Sahifaga o‘tish', route: safeRoute }] : [],
          error: isSuccess ? undefined : replyText,
        });
        resetIdleStatus();
      })
      .catch(() => {
        const offlineIntent = resolveOfflineBrowserIntent(q, location.pathname);
        if (!offlineIntent) {
          updateEntry(entryId, {
            topic: 'Desktop Agent talab qilinadi',
            loading: false,
            loadingText: undefined,
            mode: 'facts',
            kpis: [],
            summary:
              'Erkin yoki ko‘p filtrli so‘rovlarni aniq bajarish uchun kompyuteringizda E-Cyber Desktop Agent ishga tushgan bo‘lishi kerak. Hozir brauzer rejimida bugungi holat, APK arizalari, karta/telefon 360° tekshiruvi va joriy sahifa tahlili ishlaydi.',
            highlights: [],
            links: [
              { label: 'Desktop Agentni sozlash / yuklash', route: '/profile?tab=extensions' },
            ],
          });
          resetIdleStatus();
          return;
        }
        void runAnalystQuery(
          {
            ok: true,
            domain_id: 'analyst',
            tool_id: offlineIntent.toolId,
            action: 'analyze',
            route: null,
            query: {},
            params: offlineIntent.params,
            search_text: null,
            prefill: {},
            confidence: 0.9,
            mode: 'rules',
            reply: 'Tahlil qilinmoqda...',
            candidates: [],
          },
          {
            port,
            token,
            userRole,
            isRoot,
            currentRoute: location.pathname,
            existingEntryId: entryId,
          },
        );
      });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = questionInput.trim();
    if (!q) return;
    setQuestionInput('');
    askQuestion(q);
  };

  const handleStopBanner = () => {
    setHeardText(null);
    setStatus(connected ? 'ready' : 'offline');
  };

  const handleFeedback = (
    entry: AnalystCardEntry,
    rating: 'up' | 'down',
    options?: { correctedToolId?: string; userNote?: string; rerunAlternative?: boolean },
  ) => {
    updateEntry(entry.id, { feedbackState: rating });
    void agentApi
      .submitFeedback({
        query: entry.question,
        routed_tool_id: entry.toolId || 'none',
        routing_mode: entry.routingMode || entry.mode,
        latency_ms: entry.latencyMs ?? undefined,
        rating,
        corrected_tool_id: options?.correctedToolId,
        user_note: options?.userNote,
        current_route: entry.currentRoute ?? location.pathname,
        candidate_tool_ids: entry.candidateToolIds?.length ? entry.candidateToolIds : undefined,
        lang: entry.lang ?? undefined,
        prompt_version: entry.promptVersion ?? undefined,
        routed_params: entry.routedParams ?? undefined,
      })
      .catch(() => {
        // Non-blocking telemetry: never interrupt employee workflow
      });

    if (options?.rerunAlternative && options.correctedToolId) {
      askQuestion(entry.question, options.correctedToolId);
    }
  };

  const handlePaginate = (page: number, limit: number) => {
    void runAnalystQuery(
      {
        ok: true,
        domain_id: 'analyst',
        tool_id: 'agent.paginate',
        action: 'analyze',
        route: null,
        query: {},
        params: {
          page: String(page),
          limit: String(limit),
          question: `${page}-sahifani ko‘rsat`,
        },
        search_text: null,
        prefill: {},
        confidence: 0.96,
        mode: 'rules',
        reply: `${page}-sahifa yuklanmoqda...`,
        candidates: [],
      },
      { port, token, userRole, isRoot, currentRoute: location.pathname },
    );
  };

  return (
    <>
      {/* 1. Compact live-hearing HUD pill (top-right, below header, zero interference with forms/tables) */}
      {!panelOpen && (status === 'armed' || status === 'analyzing' || Boolean(lastHeardText)) && (
        <div className="fixed top-[72px] right-4 z-40 max-w-sm rounded-xl border border-primary/30 bg-card/95 px-3 py-2 shadow-lg flex items-center gap-2.5">
          {status === 'analyzing' ? (
            <Loader2 className="h-3.5 w-3.5 text-primary animate-spin shrink-0" />
          ) : (
            <span
              className={cn(
                'h-2.5 w-2.5 rounded-full shrink-0',
                status === 'armed' ? 'bg-destructive animate-pulse' : 'bg-emerald-500',
              )}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-primary">
              {status === 'armed'
                ? `"${wakeWord}" eshitmoqda...`
                : status === 'analyzing'
                  ? activeStep
                    ? `Qadam ${activeStep.step}/${activeStep.maxSteps}`
                    : 'Tahlil qilinmoqda...'
                  : 'Agent eshitdi'}
            </div>
            {status === 'analyzing' && activeStep ? (
              <div className="text-xs text-foreground truncate">{activeStep.label}</div>
            ) : (
              lastHeardText && (
                <div className="text-xs text-foreground truncate">“{lastHeardText}”</div>
              )
            )}
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="text-[11px] font-medium text-primary hover:underline cursor-pointer shrink-0"
          >
            Chat
          </button>
          <button
            type="button"
            onClick={handleStopBanner}
            title="Yopish"
            className="p-0.5 rounded text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 2. Backdrop in Fullscreen Chat Mode */}
      {panelOpen && expanded && (
        <div
          aria-hidden="true"
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-40 bg-background/60 backdrop-blur-[2px]"
        />
      )}

      {/* 3. Floating Bottom-Right AI Chat Widget (compact or expanded fullscreen) */}
      {panelOpen && (
        <section
          aria-label="E-Cyber AI Agent Chati"
          className={cn(
            'fixed z-50 border border-border/90 bg-card shadow-2xl flex flex-col overflow-hidden transition-[inset,width,height,border-radius] duration-200',
            expanded
              ? 'inset-3 sm:inset-6 rounded-2xl'
              : 'bottom-5 right-5 w-[calc(100vw-2rem)] sm:w-[440px] h-[min(640px,calc(100vh-5.5rem))] rounded-2xl',
          )}
        >
          {/* Chat Header */}
          <div className="px-4 py-3 border-b border-border/80 bg-muted/15 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-foreground truncate">
                  E-Cyber AI Agent
                </div>
                {status === 'analyzing' && (
                  <div className="text-[11px] text-primary flex items-center gap-1.5 truncate">
                    <Loader2 className="h-3 w-3 animate-spin shrink-0" />
                    <span className="truncate">
                      {activeStep
                        ? `Qadam ${activeStep.step}/${activeStep.maxSteps}: ${activeStep.label}`
                        : 'Tahlil qilinmoqda...'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {entries.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={clearEntries}
                  title="Chat tarixini tozalash"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={toggleExpanded}
                title={expanded ? 'Kichraytirish' : 'To‘liq ekranda ochish'}
                className="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {expanded ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setPanelOpen(false)}
                title="Yopish"
                className="h-8 w-8 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Chat Message Stream */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5 flex flex-col">
            {entries.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10 gap-3">
                <div className="h-12 w-12 bg-primary/10 text-primary flex items-center justify-center">
                  <Bot className="h-6 w-6" />
                </div>
                <p className="text-base font-medium text-foreground">Qanday yordam bera olaman?</p>
              </div>
            ) : (
              <div className={cn('space-y-4', expanded && 'max-w-3xl mx-auto w-full')}>
                {entries.map((entry, idx) => (
                  <ChatTurn
                    key={entry.id}
                    entry={entry}
                    expanded={expanded}
                    activeStep={entry.loading && idx === entries.length - 1 ? activeStep : null}
                    onNavigate={handleNavigate}
                    onPaginate={handlePaginate}
                    onFeedback={handleFeedback}
                  />
                ))}
                <div ref={scrollEndRef} />
              </div>
            )}
          </div>

          {/* Bottom Composer (Text + Voice) */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-border/80 bg-background/90 shrink-0"
          >
            <div className={cn('flex items-center gap-2', expanded && 'max-w-3xl mx-auto w-full')}>
              <Input
                ref={inputRef}
                data-voice-ignore="true"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Savol yoki topshiriq yozing..."
                className="h-10 text-xs rounded-xl"
              />
              <Button
                type="button"
                size="icon"
                variant="outline"
                onClick={dispatchAgentVoicePrompt}
                title="Ovoz bilan so‘rash (Alt + K)"
                className="h-10 w-10 rounded-xl shrink-0 cursor-pointer"
              >
                <Mic className="h-4 w-4" />
              </Button>
              <Button
                type="submit"
                size="icon"
                disabled={!questionInput.trim() || status === 'analyzing'}
                title="Yuborish"
                className="h-10 w-10 rounded-xl shrink-0 cursor-pointer"
              >
                {status === 'analyzing' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </form>
        </section>
      )}
    </>
  );
});
