import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import {
  getVoiceBridgeWsUrl,
  isEditableTextTarget,
  type LiveEditableRange,
  sendVoiceBridgeWsAuth,
  upsertLiveTextInEditable,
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

const ORB_BARS = [
  { delay: '0ms', heightClass: 'h-2.5' },
  { delay: '150ms', heightClass: 'h-4' },
  { delay: '290ms', heightClass: 'h-3' },
  { delay: '90ms', heightClass: 'h-2' },
] as const;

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
  const liveRangeRef = useRef<LiveEditableRange | null>(null);
  const isApplyingVoiceRef = useRef(false);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const listeningRef = useRef(false);
  const connectingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const focusOutRafRef = useRef<number | null>(null);

  const [anchorRect, setAnchorRect] = useState<AnchorRect | null>(null);
  const [listening, setListening] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const measureTarget = useCallback(() => {
    if (!listeningRef.current && !connectingRef.current) {
      return;
    }
    const el = activeTargetRef.current;
    if (!el) {
      setAnchorRect(null);
      return;
    }
    setAnchorRect(readTargetRect(el));
  }, []);

  const scheduleMeasure = useCallback(() => {
    if (!listeningRef.current && !connectingRef.current) {
      return;
    }
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      measureTarget();
    });
  }, [measureTarget]);

  const observeTarget = useCallback(
    (el: HTMLInputElement | HTMLTextAreaElement | null) => {
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      if (el && typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(() => scheduleMeasure());
        ro.observe(el);
        resizeObserverRef.current = ro;
      }
    },
    [scheduleMeasure],
  );

  const clearVisualState = useCallback(() => {
    if (styledTargetRef.current) {
      styledTargetRef.current.removeAttribute('data-voice-state');
      styledTargetRef.current = null;
    }
  }, []);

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
    liveRangeRef.current = null;
    resizeObserverRef.current?.disconnect();
    resizeObserverRef.current = null;
    setListening(false);
    setConnecting(false);
    setAnchorRect(null);
    clearVisualState();
  }, [clearVisualState]);

  const stopListening = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ action: 'stop' }));
    }
    listeningRef.current = false;
    connectingRef.current = false;
    liveRangeRef.current = null;
    resizeObserverRef.current?.disconnect();
    resizeObserverRef.current = null;
    setListening(false);
    setConnecting(false);
    setAnchorRect(null);
    clearVisualState();
  }, [clearVisualState]);

  const startListening = useCallback(
    (targetEl?: HTMLInputElement | HTMLTextAreaElement | null) => {
      const target = targetEl ?? activeTargetRef.current;
      if (!target || !target.isConnected) {
        return;
      }

      activeTargetRef.current = target;
      observeTarget(target);
      setAnchorRect(readTargetRect(target));

      const existing = wsRef.current;
      if (existing && existing.readyState === WebSocket.OPEN) {
        connectingRef.current = true;
        setConnecting(true);
        existing.send(JSON.stringify({ action: 'start', lang: voiceBridgeLang }));
        return;
      }

      closeSocket();
      activeTargetRef.current = target;
      connectingRef.current = true;
      setConnecting(true);
      setAnchorRect(readTargetRect(target));

      const ws = new WebSocket(getVoiceBridgeWsUrl(voiceBridgePort));
      wsRef.current = ws;

      ws.onopen = () => {
        if (wsRef.current !== ws) return;
        if (!activeTargetRef.current || !activeTargetRef.current.isConnected) {
          closeSocket();
          return;
        }
        sendVoiceBridgeWsAuth(ws, voiceBridgeToken);
        ws.send(JSON.stringify({ action: 'start', lang: voiceBridgeLang }));
      };

      ws.onmessage = (event) => {
        if (wsRef.current !== ws) return;
        try {
          const msg = JSON.parse(String(event.data)) as VoiceBridgeWsEvent;
          if (msg.type === 'status') {
            const isNowListening = msg.state === 'listening';
            connectingRef.current = false;
            listeningRef.current = isNowListening;
            setConnecting(false);
            setListening(isNowListening);
            if (!isNowListening) {
              liveRangeRef.current = null;
            }
            scheduleMeasure();
          } else if (msg.type === 'partial' || msg.type === 'replace') {
            const currentEl = activeTargetRef.current;
            if (listeningRef.current && currentEl) {
              isApplyingVoiceRef.current = true;
              try {
                liveRangeRef.current = upsertLiveTextInEditable(
                  currentEl,
                  msg.text || '',
                  liveRangeRef.current,
                  false,
                );
              } finally {
                isApplyingVoiceRef.current = false;
              }
              scheduleMeasure();
            }
          } else if (msg.type === 'final') {
            const currentEl = activeTargetRef.current;
            if (listeningRef.current && currentEl) {
              isApplyingVoiceRef.current = true;
              try {
                liveRangeRef.current = upsertLiveTextInEditable(
                  currentEl,
                  msg.text,
                  liveRangeRef.current,
                  true,
                );
              } finally {
                isApplyingVoiceRef.current = false;
              }
              scheduleMeasure();
            } else {
              liveRangeRef.current = null;
            }
          } else if (msg.type === 'error') {
            toast.error(msg.message);
            stopListening();
          }
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onerror = () => {
        if (wsRef.current !== ws) return;
        connectingRef.current = false;
        listeningRef.current = false;
        liveRangeRef.current = null;
        resizeObserverRef.current?.disconnect();
        resizeObserverRef.current = null;
        setConnecting(false);
        setListening(false);
        setAnchorRect(null);
        clearVisualState();
        toast.error(
          `Local Voice Bridge (127.0.0.1:${voiceBridgePort}) bilan bog'lanib bo'lmadi. .exe ishga tushganini tekshiring.`,
        );
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) return;
        wsRef.current = null;
        connectingRef.current = false;
        listeningRef.current = false;
        liveRangeRef.current = null;
        resizeObserverRef.current?.disconnect();
        resizeObserverRef.current = null;
        setConnecting(false);
        setListening(false);
        setAnchorRect(null);
        clearVisualState();
      };
    },
    [
      clearVisualState,
      closeSocket,
      observeTarget,
      scheduleMeasure,
      stopListening,
      voiceBridgeLang,
      voiceBridgePort,
      voiceBridgeToken,
    ],
  );

  // Sync direct glowing attribute onto the active <input> / <textarea>
  useEffect(() => {
    const prev = styledTargetRef.current;
    const current = activeTargetRef.current;

    if (prev && prev !== current) {
      prev.removeAttribute('data-voice-state');
    }

    if (current && current.isConnected && (listening || connecting)) {
      current.setAttribute('data-voice-state', listening ? 'listening' : 'connecting');
      styledTargetRef.current = current;
    } else {
      if (prev) prev.removeAttribute('data-voice-state');
      styledTargetRef.current = null;
    }
  }, [anchorRect, listening, connecting]);

  // Listen to Alt+V, Esc, outside clicks, focus changes, scroll and resize
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      if (isEditableTextTarget(e.target)) {
        // Switching directly into a different field stops any previous field's dictation
        if (
          activeTargetRef.current &&
          activeTargetRef.current !== e.target &&
          (listeningRef.current || connectingRef.current)
        ) {
          stopListening();
        }
        activeTargetRef.current = e.target;
        // Avoid attaching ResizeObserver or re-rendering while completely idle
        if (listeningRef.current || connectingRef.current) {
          observeTarget(e.target);
          setAnchorRect(readTargetRect(e.target));
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!listeningRef.current && !connectingRef.current) return;
      const activeEl = activeTargetRef.current;
      if (!activeEl || e.target !== activeEl) {
        stopListening();
      }
    };

    const onFocusOut = () => {
      if (!listeningRef.current && !connectingRef.current) return;
      if (focusOutRafRef.current !== null) {
        window.cancelAnimationFrame(focusOutRafRef.current);
      }
      focusOutRafRef.current = window.requestAnimationFrame(() => {
        focusOutRafRef.current = null;
        const activeEl = activeTargetRef.current;
        if (!activeEl || document.activeElement !== activeEl) {
          stopListening();
        }
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.code === 'KeyV' || e.key === 'v' || e.key === 'V')) {
        const focused = isEditableTextTarget(document.activeElement)
          ? document.activeElement
          : null;
        if (listeningRef.current || connectingRef.current) {
          e.preventDefault();
          stopListening();
          return;
        }
        if (focused) {
          e.preventDefault();
          startListening(focused);
        } else if (activeTargetRef.current?.isConnected) {
          e.preventDefault();
          activeTargetRef.current.focus();
          startListening(activeTargetRef.current);
        }
      } else if (e.key === 'Escape' && (listeningRef.current || connectingRef.current)) {
        e.preventDefault();
        stopListening();
      }
    };

    const onInput = (e: Event) => {
      if (isApplyingVoiceRef.current) return;
      if (liveRangeRef.current && e.target === liveRangeRef.current.el) {
        liveRangeRef.current = null;
      }
    };

    const onVoiceDictateEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ elementId?: string }>).detail;
      const targetEl = detail?.elementId ? document.getElementById(detail.elementId) : null;
      if (isEditableTextTarget(targetEl)) {
        targetEl.focus();
        activeTargetRef.current = targetEl;
        startListening(targetEl);
      }
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('input', onInput, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('app:voice-dictate', onVoiceDictateEvent);
    window.addEventListener('scroll', scheduleMeasure, { capture: true, passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (focusOutRafRef.current !== null) {
        window.cancelAnimationFrame(focusOutRafRef.current);
        focusOutRafRef.current = null;
      }
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('app:voice-dictate', onVoiceDictateEvent);
      window.removeEventListener('scroll', scheduleMeasure, { capture: true });
      window.removeEventListener('resize', scheduleMeasure);
      closeSocket();
    };
  }, [closeSocket, observeTarget, scheduleMeasure, startListening, stopListening]);

  // Stop immediately on route change
  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    activeTargetRef.current = null;
    observeTarget(null);
    setAnchorRect(null);
    if (listeningRef.current || connectingRef.current) {
      stopListening();
    }
  }, [observeTarget, pathname, stopListening]);

  // Render NOTHING when idle — zero extra buttons anywhere
  if (!anchorRect || (!listening && !connecting)) {
    return null;
  }

  const isMultiline = anchorRect.height >= 56;
  const orbSize = anchorRect.height >= 44 ? 32 : 24;
  const orbTop = isMultiline
    ? anchorRect.top + 8
    : anchorRect.top + Math.max(2, (anchorRect.height - orbSize) / 2);
  const orbRight = Math.max(8, anchorRect.viewportWidth - anchorRect.right + 8);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed z-[60] flex items-center justify-center voice-status-orb"
      style={{
        width: `${orbSize}px`,
        height: `${orbSize}px`,
        top: `${orbTop}px`,
        right: `${orbRight}px`,
      }}
    >
      <div className="flex items-center justify-center gap-[2px]">
        {ORB_BARS.map((bar) => (
          <span
            key={bar.delay}
            className={cn(
              'w-[2.5px] bg-white voice-orb-bar',
              anchorRect.height >= 44 ? bar.heightClass : 'h-3',
              connecting && 'opacity-70',
            )}
            style={{ animationDelay: bar.delay }}
          />
        ))}
      </div>
    </div>
  );
}
