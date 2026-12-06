import { Mic, Square, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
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

export function GlobalVoiceBridge() {
  const entry = useExtensionsStore((s) => s.entries.local_voice_bridge ?? EMPTY_EXTENSION_ENTRY);
  const voiceBridgePort =
    typeof entry.config.port === 'number' ? entry.config.port : DEFAULT_VOICE_BRIDGE_PORT;
  const voiceBridgeLang =
    typeof entry.config.lang === 'string' ? (entry.config.lang as VoiceBridgeLang) : 'uz-Latn';
  const voiceBridgeToken = entry.localSecrets.auth_token ?? '';

  const activeTargetRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const listeningRef = useRef(false);

  const [hasTarget, setHasTarget] = useState(false);
  const [targetLabel, setTargetLabel] = useState('');
  const [listening, setListening] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [partialText, setPartialText] = useState('');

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
    setListening(false);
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
    setConnecting(true);

    const ws = new WebSocket(getVoiceBridgeWsUrl(voiceBridgePort, voiceBridgeToken));
    wsRef.current = ws;

    ws.onopen = () => {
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
        } else if (msg.type === 'partial') {
          setPartialText(msg.text || '');
        } else if (msg.type === 'final') {
          setPartialText('');
          const currentEl = activeTargetRef.current;
          if (currentEl) {
            insertTextIntoEditable(currentEl, msg.text);
          }
        } else if (msg.type === 'error') {
          toast.error(msg.message);
        }
      } catch {
        // Ignore malformed payloads
      }
    };

    ws.onerror = () => {
      setConnecting(false);
      listeningRef.current = false;
      setListening(false);
      toast.error(
        `Local Voice Bridge (127.0.0.1:${voiceBridgePort}) bilan bog'lanib bo'lmadi. .exe ishga tushganini tekshiring.`,
      );
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      listeningRef.current = false;
      setListening(false);
      setConnecting(false);
      setPartialText('');
    };
  }, [closeSocket, voiceBridgeLang, voiceBridgePort, voiceBridgeToken]);

  const toggleListening = useCallback(() => {
    if (listeningRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [startListening, stopListening]);

  // Track last focused editable <input> / <textarea> across the app
  useEffect(() => {
    const syncFromElement = (el: EventTarget | null) => {
      if (isEditableTextTarget(el)) {
        activeTargetRef.current = el;
        setHasTarget(true);
        setTargetLabel(getEditableFieldLabel(el));
      }
    };

    syncFromElement(document.activeElement);

    const onFocusIn = (e: FocusEvent) => {
      syncFromElement(e.target);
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
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKeyDown);
      closeSocket();
    };
  }, [closeSocket, stopListening, toggleListening]);

  if (!hasTarget && !listening && !connecting) {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 max-w-[min(420px,calc(100vw-2rem))]"
      role="region"
      aria-label="Ovozli yozish boshqaruvi"
    >
      {(listening || partialText) && (
        <div className="w-full rounded-xl border border-primary/30 bg-card/95 px-3.5 py-2 text-xs shadow-lg backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-primary mb-0.5">
            <span>{targetLabel || 'Matn maydoni'}</span>
            <span className="animate-pulse">Tinglanmoqda...</span>
          </div>
          <p className="text-foreground break-words">
            {partialText || 'Gapiring, so‘zlar shu yerda ko‘rinadi...'}
          </p>
        </div>
      )}

      <div className="flex items-center gap-1.5 rounded-full border border-border/80 bg-card/95 p-1.5 shadow-xl backdrop-blur-md">
        <Button
          type="button"
          size="sm"
          disabled={connecting}
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleListening}
          className={cn(
            'rounded-full gap-2 px-3.5 cursor-pointer',
            listening && 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
          )}
        >
          {listening ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>To&apos;xtatish</span>
            </>
          ) : (
            <>
              <Mic className="h-3.5 w-3.5" />
              <span>{connecting ? 'Ulanmoqda...' : 'Ovozli yozish (Alt+V)'}</span>
            </>
          )}
        </Button>

        {!listening && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Panelni yashirish"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              activeTargetRef.current = null;
              setHasTarget(false);
            }}
            className="h-7 w-7 rounded-full text-muted-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}
