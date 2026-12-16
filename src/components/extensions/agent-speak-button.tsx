import { Loader2, Square, Volume2 } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { cn } from '@/lib/utils';
import { synthesizeVoiceBridgeSpeech } from '@/lib/voice-bridge';
import { DEFAULT_VOICE_BRIDGE_PORT, useExtensionsStore } from '@/store';

type SpeakState = 'idle' | 'loading' | 'playing';

/** Bir vaqtda faqat bitta javob o'qiladi: yangisi boshlanganda oldingisi to'xtaydi. */
let activeStop: (() => void) | null = null;

export const AgentSpeakButton = memo(function AgentSpeakButton({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const port = useExtensionsStore((s) => {
    const p = s.entries.local_voice_bridge?.config.port;
    return typeof p === 'number' ? p : DEFAULT_VOICE_BRIDGE_PORT;
  });
  const token = useExtensionsStore((s) => s.entries.local_voice_bridge?.localSecrets.auth_token);
  const [state, setState] = useState<SpeakState>('idle');
  const stopRef = useRef<(() => void) | null>(null);

  // Komponent yopilganda (chat tozalansa) ovozni to'xtatish
  useEffect(() => () => stopRef.current?.(), []);

  const start = () => {
    activeStop?.();
    const controller = new AbortController();
    let audio: HTMLAudioElement | null = null;
    let url: string | null = null;

    const stop = () => {
      controller.abort();
      if (audio) {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.src = '';
      }
      if (url) URL.revokeObjectURL(url);
      if (activeStop === stop) activeStop = null;
      setState('idle');
      stopRef.current = null;
    };
    activeStop = stop;
    stopRef.current = stop;
    setState('loading');

    synthesizeVoiceBridgeSpeech(port, token, text, controller.signal)
      .then((blob) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        audio = new Audio(url);
        audio.onended = stop;
        audio.onerror = stop;
        setState('playing');
        return audio.play();
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        stop();
        const message =
          err instanceof TypeError
            ? 'Agent ishlamayapti — Applications Agent dasturini ishga tushiring'
            : err instanceof Error
              ? err.message
              : String(err);
        toast.error("Javobni o'qib bo'lmadi", { description: message });
      });
  };

  const label = state === 'idle' ? 'Ovoz bilan tinglash' : "To'xtatish";

  return (
    <button
      type="button"
      onClick={state === 'idle' ? start : () => stopRef.current?.()}
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex items-center justify-center rounded-md p-1 align-middle text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer',
        state !== 'idle' && 'text-primary',
        className,
      )}
    >
      {state === 'loading' ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : state === 'playing' ? (
        <Square className="h-3 w-3 fill-current" />
      ) : (
        <Volume2 className="h-3.5 w-3.5" />
      )}
    </button>
  );
});
