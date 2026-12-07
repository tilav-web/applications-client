import { Bot, Loader2 } from 'lucide-react';
import { memo } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { cn } from '@/lib/utils';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

/**
 * Isolated tiny button mounted inside AppHeader (zero AppHeader re-renders,
 * keeps AgentAnalystHud in its own lazy chunk until opened).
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
