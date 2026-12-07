import {
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  Loader2,
  Mic,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, memo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { openGlobalSearchModal } from '@/components/intelligence/global-search-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { executeAgentAction } from '@/lib/agent/action-executor';
import { runAnalystQuery } from '@/lib/agent/analyst-engine';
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

/**
 * Isolated tiny button mounted inside AppHeader (zero AppHeader re-renders).
 */
export const AgentHeaderButton = memo(function AgentHeaderButton() {
  const { connected, wakeWord, status, panelOpen, entriesCount, togglePanel } = useAgentHudStore(
    useShallow((s) => ({
      connected: s.connected,
      wakeWord: s.wakeWord,
      status: s.status,
      panelOpen: s.panelOpen,
      entriesCount: s.entries.length,
      togglePanel: s.togglePanel,
    })),
  );

  const isArmed = status === 'armed';
  const isAnalyzing = status === 'analyzing';

  return (
    <button
      type="button"
      onClick={togglePanel}
      title={
        connected
          ? `E-Cyber Tahliliy Agent (Kalit so‘z: "${wakeWord}")`
          : 'E-Cyber Tahliliy Agent (Desktop agent ulanmagan)'
      }
      className={cn(
        'relative flex items-center gap-1.5 h-9 px-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer shrink-0',
        panelOpen
          ? 'border-primary bg-primary/10 text-primary shadow-2xs'
          : isArmed
            ? 'border-destructive/50 bg-destructive/10 text-destructive animate-pulse'
            : 'border-border/80 bg-muted/40 hover:bg-muted/80 hover:border-primary/40 text-foreground',
      )}
    >
      {isAnalyzing ? (
        <Loader2 className="h-3.5 w-3.5 text-primary animate-spin shrink-0" />
      ) : (
        <Bot className="h-3.5 w-3.5 text-primary shrink-0" />
      )}
      <span className="hidden lg:inline">
        {isArmed ? 'Eshitmoqda...' : isAnalyzing ? 'Tahlil...' : 'Agent'}
      </span>
      <span
        className={cn(
          'h-2 w-2 rounded-full shrink-0',
          isArmed
            ? 'bg-destructive'
            : isAnalyzing
              ? 'bg-amber-500 animate-pulse'
              : connected
                ? 'bg-emerald-500'
                : 'bg-muted-foreground/40',
        )}
      />
      {entriesCount > 0 && !panelOpen && (
        <span className="hidden sm:inline-flex items-center justify-center h-4 min-w-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold">
          {entriesCount}
        </span>
      )}
    </button>
  );
});

const AnalystCard = memo(function AnalystCard({
  entry,
  onNavigate,
}: {
  entry: AnalystCardEntry;
  onNavigate: (route: string) => void;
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
    <div className="rounded-xl border border-border/80 bg-background p-3 space-y-2.5 shadow-2xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] text-muted-foreground truncate">“{entry.question}”</div>
          <div className="text-xs font-semibold text-foreground mt-0.5 flex items-center gap-1.5">
            <span className="truncate">{entry.topic}</span>
            {entry.mode === 'llm' && (
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 gap-0.5 shrink-0">
                <Sparkles className="h-2.5 w-2.5 text-primary" />
                Lokal AI
              </Badge>
            )}
          </div>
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
        <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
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
            <div className="grid grid-cols-2 gap-1.5">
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
            <div className="text-xs leading-relaxed text-foreground/90">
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
        </>
      )}
    </div>
  );
});

/**
 * Live Agent HUD:
 * 1. Compact live-hearing indicator right below AppHeader when wake word triggers (never blocks forms/tables).
 * 2. Slide-over E-Cyber Analyst Panel with verified KPIs, local Qwen2.5 insights, quick prompts, and 1-click links.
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
    entries,
    setPanelOpen,
    setHeardText,
    setStatus,
    clearEntries,
  } = useAgentHudStore(
    useShallow((s) => ({
      connected: s.connected,
      wakeWord: s.wakeWord,
      status: s.status,
      lastHeardText: s.lastHeardText,
      panelOpen: s.panelOpen,
      entries: s.entries,
      setPanelOpen: s.setPanelOpen,
      setHeardText: s.setHeardText,
      setStatus: s.setStatus,
      clearEntries: s.clearEntries,
    })),
  );

  const [questionInput, setQuestionInput] = useState('');

  const isOnDetailPage =
    (/^\/applications\/[^/]+/.test(location.pathname) &&
      !location.pathname.startsWith('/applications/create') &&
      !location.pathname.startsWith('/applications/edit')) ||
    /^\/cards\/[^/]+/.test(location.pathname) ||
    /^\/citizens\/[^/]+/.test(location.pathname);

  const askQuestion = (rawText: string) => {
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
          void runAnalystQuery(res, { port, token, userRole, currentRoute: location.pathname });
          return;
        }
        executeAgentAction(res, {
          isAuthenticated,
          userRole,
          isRoot,
          navigate: (to) => {
            void navigate(to);
          },
          navigateBack: () => {
            void navigate(-1);
          },
          openGlobalSearch: (sq) => openGlobalSearchModal(sq),
          onAnalyze: (ar) => {
            void runAnalystQuery(ar, { port, token, userRole, currentRoute: location.pathname });
          },
        });
      })
      .catch(() => {
        const lower = q.toLowerCase();
        let toolId = 'analytics.overview';
        const params: Record<string, string> = { question: q };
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

  const quickPrompts: Array<{ label: string; query: string }> = [
    { label: 'Bugungi statistika', query: 'Bugun nechta ariza tushdi?' },
    { label: 'Muddati o‘tganlar', query: 'Muddati o‘tgan arizalar nechta?' },
    { label: 'Top tumanlar', query: 'Bu oy qaysi tumanda eng ko‘p ariza tushdi?' },
  ];
  if (isOnDetailPage) {
    quickPrompts.unshift({
      label: 'Bu sahifani tahlil qil',
      query: 'Bu sahifadagi ma‘lumotlarni tahlil qilib ber',
    });
  }
  if (userRole === 'SUPER_ADMIN') {
    quickPrompts.push({ label: 'Audit xavfsizlik', query: 'Bugungi audit holati qanday?' });
  }

  return (
    <>
      {/* 1. Compact live-hearing HUD pill (top-right, below header, zero interference with forms/tables) */}
      {!panelOpen && (status === 'armed' || status === 'analyzing' || Boolean(lastHeardText)) && (
        <div className="fixed top-[72px] right-4 z-40 max-w-sm rounded-xl border border-primary/30 bg-card/95 backdrop-blur-md px-3 py-2 shadow-lg flex items-center gap-2.5">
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
            Ochish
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

      {/* 2. Slide-over E-Cyber Analyst Panel */}
      {panelOpen && (
        <aside
          aria-label="E-Cyber Tahliliy Agent"
          className="fixed top-16 right-0 bottom-0 z-40 w-full sm:w-[420px] border-l border-border bg-card shadow-2xl flex flex-col"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-border/80 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-foreground truncate">
                  E-Cyber Tahliliy Agent
                </div>
                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      status === 'armed'
                        ? 'bg-destructive animate-pulse'
                        : connected
                          ? 'bg-emerald-500'
                          : 'bg-muted-foreground/50',
                    )}
                  />
                  <span>
                    {status === 'armed'
                      ? `"${wakeWord}" eshitmoqda...`
                      : status === 'analyzing'
                        ? 'Lokal AI tahlil qilmoqda...'
                        : connected
                          ? `Kalit so‘z: "${wakeWord}"`
                          : 'Desktop agent ulanmagan'}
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
                  title="Tarixni tozalash"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setPanelOpen(false)}
                title="Yopish"
                className="h-8 w-8"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Live heard transcript strip */}
          {lastHeardText && (
            <div className="px-4 py-1.5 bg-muted/40 border-b border-border/60 flex items-center justify-between gap-2 text-[11px] shrink-0">
              <span className="text-muted-foreground truncate">
                Eshitildi: <strong className="text-foreground">“{lastHeardText}”</strong>
              </span>
              <button
                type="button"
                onClick={() => setHeardText(null)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Quick 1-click analytical prompts */}
          <div className="px-4 py-2.5 border-b border-border/60 flex flex-wrap gap-1.5 shrink-0 bg-muted/15">
            {quickPrompts.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => askQuestion(p.query)}
                className="rounded-full border border-border bg-background hover:border-primary/50 hover:text-primary px-2.5 py-1 text-[11px] font-medium text-foreground/85 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Analyst Answer Cards */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {entries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-5 text-center space-y-2 mt-4">
                <Bot className="h-7 w-7 mx-auto text-primary/70" />
                <div className="text-xs font-semibold text-foreground">
                  Tahliliy savol bering — ovozda yoki yozib
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Masalan: “{wakeWord}, bugun nechta ariza tushdi?”, “{wakeWord}, Qarshi tumani
                  bo‘yicha hisobot ber”, “{wakeWord}, 8600... kartani tahlil qil” yoki biror arizani
                  ochib “{wakeWord}, bu arizani tushuntirib ber”.
                </p>
              </div>
            ) : (
              entries.map((entry) => (
                <AnalystCard
                  key={entry.id}
                  entry={entry}
                  onNavigate={(route) => {
                    void navigate(route);
                  }}
                />
              ))
            )}
          </div>

          {/* Bottom Question Input */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-border/80 bg-background/80 flex items-center gap-2 shrink-0"
          >
            <Input
              data-voice-ignore="true"
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
              placeholder="Savol yozing (masalan: Bugun nechta ariza tushdi?)"
              className="h-9 text-xs"
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={dispatchAgentVoicePrompt}
              title="Ovoz bilan so‘rash (Alt + K)"
              className="h-9 w-9 shrink-0 cursor-pointer"
            >
              <Mic className="h-4 w-4" />
            </Button>
            <Button
              type="submit"
              size="icon"
              disabled={!questionInput.trim() || status === 'analyzing'}
              title="Tahlil qilish"
              className="h-9 w-9 shrink-0 cursor-pointer"
            >
              {status === 'analyzing' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </form>
        </aside>
      )}
    </>
  );
});
