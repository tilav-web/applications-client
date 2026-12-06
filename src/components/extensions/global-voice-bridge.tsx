import { Mic, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import {
  getEditableFieldLabel,
  getVoiceBridgeWsUrl,
  insertTextIntoEditable,
  isEditableTextTarget,
  type VoiceBridgeWsEvent,
} from '@/lib/voice-bridge';
import {
  DEFAULT_VOICE_BRIDGE_PORT,
  EMPTY_EXTENSION_ENTRY,
  useExtensionsStore,
  type VoiceBridgeLang,
} from '@/store';

interface AnchorRect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
}

const WAVE_BAR_DELAYS = ['0ms', '140ms', '280ms', '90ms'] as const;

function readTargetRect(el: HTMLInputElement | HTMLTextAreaElement): AnchorRect | null {
  if (!el.isConnected) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 24 || rect.height < 18) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) {
    return null;
  }
  return {
    top: rect.top,
    left: rect.left,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
    viewportWidth: vw,
    viewportHeight: vh,
  };
}

export function GlobalVoiceBridge() {
  const { pathname } = useLocation();
  const prevPathRef = useRef(pathname);
  const entry = useExtensionsStore((s) => s.entries.local_voice_bridge ?? EMPTY_EXTENSION_ENTRY);
  const voiceBridgePort =
    typeof entry.config.port === 'number' ? entry.config.port : DEFAULT_VOICE_BRIDGE_PORT;
  const voiceBridgeLang =
    typeof entry.config.lang === 'string' ? (entry.config.lang as VoiceBridgeLang) : 'uz-Latn';
  const voiceBridgeToken = entry.localSecrets.auth_token ?? '';

  const activeTargetRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const styledTargetRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const listeningRef = useRef(false);
  const connectingRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  const [anchorRect, setAnchorRect] = useState<AnchorRect | null>(null);
  const [targetLabel, setTargetLabel] = useState('');
  const [listening, setListening] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [partialText, setPartialText] = useState('');

  const measureTarget = useCallback(() => {
    const el = activeTargetRef.current;
    if (!el) {
      setAnchorRect(null);
      return;
    }
    setAnchorRect(readTargetRect(el));
  }, []);

  const scheduleMeasure = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      measureTarget();
    });
  }, [measureTarget]);

  const closeSocket = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ action: 'stop' }));
        }
        ws.close(1000, 'cleanup');
      } catch {
        // Ignore close errors
      }
    }
    listeningRef.current = false;
    connectingRef.current = false;
    setListening(false);
    setConnecting(false);
    setPartialText('');
  }, []);

  const stopListening = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ action: 'stop' }));
    }
    listeningRef.current = false;
    connectingRef.current = false;
    setListening(false);
    setConnecting(false);
    setPartialText('');
  }, []);

  const startListening = useCallback(() => {
    const target = activeTargetRef.current;
    if (!target || !target.isConnected) {
      toast.info('Avval matn kiritiladigan maydonni bosing');
      return;
    }

    const existing = wsRef.current;
    if (existing && existing.readyState === WebSocket.OPEN) {
      existing.send(JSON.stringify({ action: 'start', lang: voiceBridgeLang }));
      return;
    }

    closeSocket();
    connectingRef.current = true;
    setConnecting(true);
    measureTarget();

    const ws = new WebSocket(getVoiceBridgeWsUrl(voiceBridgePort, voiceBridgeToken));
    wsRef.current = ws;

    ws.onopen = () => {
      connectingRef.current = false;
      setConnecting(false);
      ws.send(JSON.stringify({ action: 'start', lang: voiceBridgeLang }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as VoiceBridgeWsEvent;
        if (msg.type === 'status') {
          const isNowListening = msg.state === 'listening';
          listeningRef.current = isNowListening;
          setListening(isNowListening);
          if (!isNowListening) {
            setPartialText('');
          }
          scheduleMeasure();
        } else if (msg.type === 'partial') {
          setPartialText(msg.text || '');
        } else if (msg.type === 'final') {
          setPartialText('');
          const currentEl = activeTargetRef.current;
          if (currentEl) {
            insertTextIntoEditable(currentEl, msg.text);
            scheduleMeasure();
          }
        } else if (msg.type === 'error') {
          toast.error(msg.message);
        }
      } catch {
        // Ignore malformed payloads
      }
    };

    ws.onerror = () => {
      connectingRef.current = false;
      listeningRef.current = false;
      setConnecting(false);
      setListening(false);
      toast.error(
        `Local Voice Bridge (127.0.0.1:${voiceBridgePort}) bilan bog'lanib bo'lmadi. .exe ishga tushganini tekshiring.`,
      );
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      connectingRef.current = false;
      listeningRef.current = false;
      setListening(false);
      setConnecting(false);
      setPartialText('');
    };
  }, [
    closeSocket,
    measureTarget,
    scheduleMeasure,
    voiceBridgeLang,
    voiceBridgePort,
    voiceBridgeToken,
  ]);

  const toggleListening = useCallback(() => {
    if (listeningRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [startListening, stopListening]);

  // Apply direct visual highlight state onto the active DOM <input> / <textarea>
  useEffect(() => {
    const prev = styledTargetRef.current;
    const current = activeTargetRef.current;

    if (prev && prev !== current) {
      prev.removeAttribute('data-voice-state');
    }

    if (current && current.isConnected) {
      if (listening) {
        current.setAttribute('data-voice-state', 'listening');
      } else if (connecting) {
        current.setAttribute('data-voice-state', 'connecting');
      } else {
        current.removeAttribute('data-voice-state');
      }
      styledTargetRef.current = current;
    } else {
      if (prev) prev.removeAttribute('data-voice-state');
      styledTargetRef.current = null;
    }
  }, [anchorRect, listening, connecting]);

  // Track focused editable element, geometry, scroll/resize, and Alt+V / Esc shortcuts
  useEffect(() => {
    let resizeObserver: ResizeObserver | null = null;

    const observeElement = (el: HTMLInputElement | HTMLTextAreaElement | null) => {
      resizeObserver?.disconnect();
      resizeObserver = null;
      if (el && typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => scheduleMeasure());
        resizeObserver.observe(el);
      }
    };

    const syncFromElement = (el: EventTarget | null) => {
      if (isEditableTextTarget(el)) {
        const changed = activeTargetRef.current !== el;
        activeTargetRef.current = el;
        setTargetLabel(getEditableFieldLabel(el));
        setAnchorRect(readTargetRect(el));
        if (changed) {
          observeElement(el);
        }
      }
    };

    syncFromElement(document.activeElement);

    const onFocusIn = (e: FocusEvent) => {
      syncFromElement(e.target);
    };

    const onFocusOut = () => {
      window.requestAnimationFrame(() => {
        if (listeningRef.current || connectingRef.current) return;
        const active = document.activeElement;
        if (isEditableTextTarget(active)) {
          syncFromElement(active);
        } else {
          if (styledTargetRef.current) {
            styledTargetRef.current.removeAttribute('data-voice-state');
            styledTargetRef.current = null;
          }
          activeTargetRef.current = null;
          observeElement(null);
          setAnchorRect(null);
        }
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'v' || e.key === 'V')) {
        if (activeTargetRef.current?.isConnected || isEditableTextTarget(document.activeElement)) {
          if (isEditableTextTarget(document.activeElement)) {
            syncFromElement(document.activeElement);
          }
          e.preventDefault();
          toggleListening();
        }
      } else if (e.key === 'Escape' && listeningRef.current) {
        stopListening();
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', scheduleMeasure, { capture: true, passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (styledTargetRef.current) {
        styledTargetRef.current.removeAttribute('data-voice-state');
        styledTargetRef.current = null;
      }
      resizeObserver?.disconnect();
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', scheduleMeasure, { capture: true });
      window.removeEventListener('resize', scheduleMeasure);
      closeSocket();
    };
  }, [closeSocket, scheduleMeasure, stopListening, toggleListening]);

  // Reset active target and stop dictation only when route actually changes
  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    if (styledTargetRef.current) {
      styledTargetRef.current.removeAttribute('data-voice-state');
      styledTargetRef.current = null;
    }
    activeTargetRef.current = null;
    setAnchorRect(null);
    if (listeningRef.current || connectingRef.current) {
      stopListening();
    }
  }, [pathname, stopListening]);

  if (!anchorRect) {
    return null;
  }

  const isActive = listening || connecting;
  const isMultiline = anchorRect.height >= 56;
  const isWideEnoughForLabel = anchorRect.width >= 190;

  // Idle mode: compact inline trigger tucked cleanly inside the right edge of the focused input
  if (!isActive) {
    const triggerTop = isMultiline
      ? anchorRect.top + 6
      : anchorRect.top + Math.max(2, (anchorRect.height - 24) / 2);
    const triggerRight = Math.max(8, anchorRect.viewportWidth - anchorRect.right + 6);

    return (
      <div
        className="pointer-events-auto fixed z-[60]"
        style={{
          top: `${triggerTop}px`,
          right: `${triggerRight}px`,
        }}
      >
        <button
          type="button"
          title="Ovozli yozishni boshlash (Alt + V)"
          aria-label="Ovozli yozishni boshlash (Alt + V)"
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleListening}
          className={cn(
            'inline-flex h-6 items-center gap-1.5 border border-border/80 bg-background/95 text-[11px] font-medium text-muted-foreground shadow-xs transition-colors cursor-pointer',
            'hover:border-primary/60 hover:bg-primary hover:text-primary-foreground',
            isWideEnoughForLabel ? 'px-2' : 'w-6 justify-center px-0',
          )}
        >
          <Mic className="h-3 w-3 shrink-0" />
          {isWideEnoughForLabel && <span className="font-mono text-[10px]">Alt+V</span>}
        </button>
      </div>
    );
  }

  // Active mode: sleek dictation dock flush-attached directly below (or above) the active input
  const panelWidth = Math.max(260, Math.min(anchorRect.width, anchorRect.viewportWidth - 24));
  const clampedLeft = Math.max(
    12,
    Math.min(anchorRect.left, anchorRect.viewportWidth - panelWidth - 12),
  );
  const placeAbove = anchorRect.viewportHeight - anchorRect.bottom < 86 && anchorRect.top > 86;

  return (
    <div
      role="region"
      aria-label="Ovozli yozish boshqaruvi"
      className="pointer-events-auto fixed z-[60] border border-primary/55 bg-card text-foreground shadow-lg"
      style={{
        width: `${panelWidth}px`,
        left: `${clampedLeft}px`,
        ...(placeAbove
          ? { bottom: `${anchorRect.viewportHeight - anchorRect.top}px` }
          : { top: `${anchorRect.bottom}px` }),
      }}
    >
      <div className="h-0.5 w-full bg-gradient-to-r from-primary via-sky-400 to-primary" />

      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-primary/5 border-b border-border/50">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-4 items-center gap-0.5 shrink-0" aria-hidden="true">
            {WAVE_BAR_DELAYS.map((delay) => (
              <span
                key={delay}
                className={cn(
                  'w-0.5 bg-primary',
                  listening ? 'h-3.5 voice-wave-bar' : 'h-1.5 opacity-60',
                )}
                style={listening ? { animationDelay: delay } : undefined}
              />
            ))}
          </div>

          <span className="text-xs font-semibold text-primary truncate">
            {connecting ? 'Ulanmoqda...' : targetLabel || 'Ovozli yozish'}
          </span>

          <span className="hidden sm:inline-flex border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] text-primary shrink-0">
            {voiceBridgeLang}
          </span>
        </div>

        <button
          type="button"
          disabled={connecting}
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleListening}
          className="inline-flex h-6 shrink-0 items-center gap-1.5 border border-destructive/40 bg-destructive/10 px-2.5 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive hover:text-destructive-foreground cursor-pointer disabled:opacity-50"
        >
          <Square className="h-2.5 w-2.5 fill-current" />
          <span>To&apos;xtatish (Esc)</span>
        </button>
      </div>

      <div className="px-3 py-2 text-xs leading-relaxed">
        {partialText ? (
          <p className="text-foreground font-medium break-words">{partialText}</p>
        ) : (
          <p className="text-muted-foreground">
            {connecting
              ? `127.0.0.1:${voiceBridgePort} ga ulanmoqda...`
              : 'Gapiring — tanilgan matn kursor turgan joyga avtomatik yoziladi...'}
          </p>
        )}
      </div>
    </div>
  );
}
