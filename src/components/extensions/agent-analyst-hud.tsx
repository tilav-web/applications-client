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
import { executeAgentAction } from '@/lib/agent/action-executor';
import { runAnalystQuery } from '@/lib/agent/analyst-engine';
import {
  type OfflineBrowserIntent,
  resolveOfflineBrowserIntent,
} from '@/lib/agent/offline-fallback';
import { sendAgentCommand } from '@/lib/agent/site-manifest';
import { cn } from '@/lib/utils';
import {
  DEFAULT_VOICE_BRIDGE_PORT,
  EMPTY_EXTENSION_ENTRY,
  useAuthStore,
  useExtensionsStore,
} from '@/store';
import {
  type AnalystCardEntry,
  type AnalystKpiItem,
  useAgentHudStore,
} from '@/store/use-agent-hud-store';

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
  onNavigate,
  onPaginate,
}: {
  entry: AnalystCardEntry;
  expanded: boolean;
  onNavigate: (route: string) => void;
  onPaginate?: (page: number, limit: number) => void;
}) {
  const [copied, setCopied] = useState(false);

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

        <div className="flex-1 min-w-0 rounded-2xl rounded-tl-sm border border-border/80 bg-muted/25 px-3.5 py-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-semibold text-foreground truncate">{entry.topic}</span>
              {entry.mode === 'llm' && (
                <Badge variant="outline" className="text-[9px] px-1.5 py-0 gap-0.5 shrink-0">
                  <Sparkles className="h-2.5 w-2.5 text-primary" />
                  Lokal AI
                </Badge>
              )}
            </div>
            {!entry.loading && !entry.error && (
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
            )}
          </div>

          {entry.loading ? (
            <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              <span>Tizim ma‘lumotlari yig‘ilmoqda...</span>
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

              {entry.links.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {entry.links.map((lnk) => (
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
    setPanelOpen,
    setExpanded,
    toggleExpanded,
    setHeardText,
    setStatus,
    addEntry,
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
      setPanelOpen: s.setPanelOpen,
      setExpanded: s.setExpanded,
      toggleExpanded: s.toggleExpanded,
      setHeardText: s.setHeardText,
      setStatus: s.setStatus,
      addEntry: s.addEntry,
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

  const isOnDetailPage =
    (/^\/applications\/[^/]+/.test(location.pathname) &&
      !location.pathname.startsWith('/applications/create') &&
      !location.pathname.startsWith('/applications/edit')) ||
    /^\/cards\/[^/]+/.test(location.pathname) ||
    /^\/citizens\/[^/]+/.test(location.pathname);

  const handleNavigate = (route: string) => {
    if (expanded) {
      setExpanded(false);
    }
    void navigate(route);
  };

  const askQuestion = (rawText: string, explicitOffline?: OfflineBrowserIntent | null) => {
    const q = rawText.trim();
    if (!q) return;
    setHeardText(q);
    void sendAgentCommand(
      port,
      q,
      {
        current_route: location.pathname,
        user_role: userRole,
        is_root: isRoot,
        is_authenticated: isAuthenticated,
      },
      token,
    )
      .then((res) => {
        if (res.action === 'analyze') {
          void runAnalystQuery(res, {
            port,
            token,
            userRole,
            isRoot,
            currentRoute: location.pathname,
          });
          return;
        }
        if (res.ok) {
          executeAgentAction(res, {
            isAuthenticated,
            userRole,
            isRoot,
            navigate: (to) => handleNavigate(to),
            navigateBack: () => {
              if (expanded) setExpanded(false);
              void navigate(-1);
            },
            openGlobalSearch: (sq) => openGlobalSearchModal(sq),
            onAnalyze: (ar) => {
              void runAnalystQuery(ar, {
                port,
                token,
                userRole,
                isRoot,
                currentRoute: location.pathname,
              });
            },
          });
        }
        if (res.reply) {
          const isChat = res.action === 'chat';
          addEntry({
            id: `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            question: q,
            topic: isChat
              ? 'E-Cyber AI Agent'
              : res.ok
                ? 'Topshiriq bajarildi'
                : 'Buyruq aniqlanmadi',
            createdAt: Date.now(),
            loading: false,
            mode: res.ok ? (res.mode === 'llm' ? 'llm' : 'facts') : 'error',
            kpis: [],
            summary: res.ok ? res.reply : '',
            highlights: [],
            links: res.route ? [{ label: 'Sahifaga o‘tish', route: res.route }] : [],
            error: res.ok ? undefined : res.reply,
          });
        }
      })
      .catch(() => {
        const offlineIntent = resolveOfflineBrowserIntent(q, location.pathname, explicitOffline);
        if (!offlineIntent) {
          addEntry({
            id: `off_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            question: q,
            topic: 'Desktop Agent talab qilinadi',
            createdAt: Date.now(),
            loading: false,
            mode: 'facts',
            kpis: [],
            summary:
              'Erkin yoki ko‘p filtrli so‘rovlarni aniq bajarish uchun kompyuteringizda E-Cyber Desktop Agent ishga tushgan bo‘lishi kerak. Hozir brauzer rejimida yuqoridagi tezkor tugmalar, karta/telefon 360° tekshiruvi va joriy sahifa tahlili ishlaydi.',
            highlights: [],
            links: [
              { label: 'Desktop Agentni sozlash / yuklash', route: '/profile?tab=extensions' },
            ],
          });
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
          { port, token, userRole, isRoot, currentRoute: location.pathname },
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

  const quickPrompts: Array<{
    label: string;
    query: string;
    offlineIntent: OfflineBrowserIntent | null;
  }> = [
    {
      label: 'Bugungi to‘liq holat',
      query: 'Bugungi holat qanday?',
      offlineIntent: { toolId: 'analytics.daily_brief', params: {} },
    },
    {
      label: 'APK arizalari',
      query: "APK bo'yicha arizalar bormi?",
      offlineIntent: { toolId: 'analytics.topic_brief', params: { topic: 'APK', period: 'all' } },
    },
    {
      label: 'Muddati o‘tganlar',
      query: 'Muddati o‘tgan arizalar nechta?',
      offlineIntent: { toolId: 'analytics.sla_urgent', params: {} },
    },
    {
      label: 'Top tumanlar',
      query: 'Bu oy qaysi tumanda eng ko‘p ariza tushdi?',
      offlineIntent: { toolId: 'analytics.overview', params: { period: 'month' } },
    },
  ];
  if (connected) {
    quickPrompts.push({
      label: 'Qarshi · 168 · 50 mln+',
      query: "Qarshi shahrida 168-modda bo'yicha 50 mln dan ko'p hal qilinmagan arizalarni top",
      offlineIntent: null,
    });
  }
  if (isOnDetailPage) {
    quickPrompts.unshift({
      label: 'Bu sahifani tahlil qil',
      query: 'Bu sahifadagi ma‘lumotlarni tahlil qilib ber',
      offlineIntent: {
        toolId: 'intel.analyze_current_page',
        params: { route: location.pathname },
      },
    });
  }
  if (userRole === 'SUPER_ADMIN') {
    quickPrompts.push({
      label: 'Audit xavfsizlik',
      query: 'Bugungi audit holati qanday?',
      offlineIntent: { toolId: 'audit.security_summary', params: {} },
    });
  }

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
                  ? 'Tahlil qilinmoqda...'
                  : 'Agent eshitdi'}
            </div>
            {lastHeardText && (
              <div className="text-xs text-foreground truncate">“{lastHeardText}”</div>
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
          <div className="px-4 py-3 border-b border-border/80 bg-muted/20 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-xs">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-foreground truncate">E-Cyber AI Agent</div>
                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      status === 'armed'
                        ? 'bg-destructive animate-pulse'
                        : status === 'analyzing'
                          ? 'bg-amber-500 animate-pulse'
                          : connected
                            ? 'bg-emerald-500'
                            : 'bg-muted-foreground/50',
                    )}
                  />
                  <span>
                    {status === 'armed'
                      ? `"${wakeWord}" eshitmoqda...`
                      : status === 'analyzing'
                        ? 'Ma‘lumotlar tahlil qilinmoqda...'
                        : connected
                          ? `Desktop agent faol · "${wakeWord}"`
                          : 'Brauzer rejimi (matnli so‘rov faol)'}
                  </span>
                </div>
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

          {/* Quick 1-click analytical prompts */}
          <div className="px-4 py-2 border-b border-border/60 flex flex-wrap gap-1.5 shrink-0 bg-muted/10">
            {quickPrompts.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => askQuestion(p.query, p.offlineIntent)}
                className="rounded-full border border-border bg-background hover:border-primary/50 hover:text-primary px-2.5 py-1 text-[11px] font-medium text-foreground/85 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Chat Message Stream */}
          <div className="flex-1 overflow-y-auto px-4 py-3.5">
            <div className={cn('space-y-4', expanded && 'max-w-3xl mx-auto w-full')}>
              {entries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-6 text-center space-y-2.5 mt-6">
                  <div className="h-11 w-11 mx-auto rounded-full bg-primary/10 text-primary flex items-center justify-center">
                    <Bot className="h-6 w-6" />
                  </div>
                  <div className="text-sm font-semibold text-foreground">
                    E-Cyber AI yordamchisi bilan suhbat
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
                    Savol yoki topshirig‘ingizni yozing yoki ovozda ayting. Masalan: “Qarshi
                    shahrida 168-modda 50 mln dan ko‘p arizalar”, “8600... kartani tahlil qil” yoki
                    “Muddati o‘tgan arizalar nechta?”.
                  </p>
                </div>
              ) : (
                entries.map((entry) => (
                  <ChatTurn
                    key={entry.id}
                    entry={entry}
                    expanded={expanded}
                    onNavigate={handleNavigate}
                    onPaginate={handlePaginate}
                  />
                ))
              )}
              <div ref={scrollEndRef} />
            </div>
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
