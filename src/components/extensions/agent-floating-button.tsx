import { Bot, Loader2 } from 'lucide-react';
import { memo } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { cn } from '@/lib/utils';
import { EMPTY_EXTENSION_ENTRY, useExtensionsStore } from '@/store';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

/**
 * Floating bottom-right Robot launcher button.
 * Appears when the desktop agent is connected or the `local_voice_bridge` extension is enabled,
 * and opens the compact/expandable AI Chat widget while keeping the heavy chat bundle lazy-loaded.
 */
export const AgentFloatingButton = memo(function AgentFloatingButton() {
  const extEnabled = useExtensionsStore(
    (s) => (s.entries.local_voice_bridge ?? EMPTY_EXTENSION_ENTRY).enabled,
  );
  const { connected, wakeWord, status, panelOpen, entriesCount, setPanelOpen } = useAgentHudStore(
    useShallow((s) => ({
      connected: s.connected,
      wakeWord: s.wakeWord,
      status: s.status,
      panelOpen: s.panelOpen,
      entriesCount: s.entries.length,
      setPanelOpen: s.setPanelOpen,
    })),
  );

  // Show only when agent is installed/connected or extension is enabled, and hide while chat is open
  if ((!connected && !extEnabled) || panelOpen) {
    return null;
  }

  const isArmed = status === 'armed';
  const isAnalyzing = status === 'analyzing';

  return (
    <button
      type="button"
      onClick={() => setPanelOpen(true)}
      aria-label="E-Cyber AI Agent chatini ochish"
      title={
        connected
          ? `E-Cyber AI Agent (Faol · "${wakeWord}") — Chatni ochish`
          : 'E-Cyber AI Agent — Chatni ochish'
      }
      className={cn(
        'print:hidden fixed bottom-5 right-5 z-40 h-13 w-13 rounded-full flex items-center justify-center shadow-lg transition-all duration-200 cursor-pointer border',
        'hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
        isArmed
          ? 'bg-destructive text-destructive-foreground border-destructive/60 shadow-destructive/30 animate-pulse'
          : 'bg-primary text-primary-foreground border-primary/40 shadow-primary/30 hover:bg-primary/95',
      )}
    >
      {isAnalyzing ? <Loader2 className="h-6 w-6 animate-spin" /> : <Bot className="h-6 w-6" />}

      {/* Live connection / status indicator dot */}
      <span
        className={cn(
          'absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-background',
          isArmed
            ? 'bg-destructive'
            : isAnalyzing
              ? 'bg-warning animate-pulse'
              : connected
                ? 'bg-success'
                : 'bg-muted-foreground/70',
        )}
      />

      {/* Message history badge */}
      {entriesCount > 0 && (
        <span className="absolute -bottom-1 -left-1 inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-full bg-background text-primary border border-primary/30 text-[10px] font-bold shadow-xs">
          {entriesCount}
        </span>
      )}
    </button>
  );
});
