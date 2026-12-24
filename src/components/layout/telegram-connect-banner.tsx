import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Send, X } from 'lucide-react';
import { memo, useEffect, useState } from 'react';

import { toast } from '@/components/ui/sonner';
import { notificationsApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';

const DISMISS_KEY = 'tg-connect-banner-dismissed';
const MY_NOTIFICATION_PREFS_KEY = ['my-notification-prefs'] as const;

function readDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Header ostidagi ingichka banner: hodim Telegram botga ulanmaguncha barcha sahifalarda turadi.
 * Bosilganda bir martalik havola ochiladi, ulanish 5 soniyada bir tekshiriladi.
 * "×" — faqat joriy seans uchun yashiradi.
 */
export const TelegramConnectBanner = memo(function TelegramConnectBanner() {
  const queryClient = useQueryClient();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [deepLink, setDeepLink] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: MY_NOTIFICATION_PREFS_KEY,
    queryFn: () => notificationsApi.getPreferences(),
    staleTime: 5 * 60_000,
    refetchInterval: (q) => (deepLink && !q.state.data?.telegram_connected ? 5000 : false),
    refetchIntervalInBackground: false,
  });

  const linkMut = useMutation({
    mutationFn: () => notificationsApi.generateTelegramLink(),
    onSuccess: (res) => {
      if (!res.available || !res.deep_link) {
        toast.error(res.message || 'Telegram Bot hali faollashtirilmagan');
        return;
      }
      setDeepLink(res.deep_link);
      window.open(res.deep_link, '_blank', 'noopener,noreferrer');
    },
    onError: (err) => toast.error('Havola yaratilmadi', { description: getErrorMessage(err) }),
  });

  const connected = Boolean(data?.telegram_connected);
  useEffect(() => {
    if (!connected || !deepLink) return;
    // Shu banner orqali ulandi — bir marta xabar berib, havolani tozalaymiz
    toast.success('Telegram ulandi — xabarlar endi botga ham keladi');
    setDeepLink(null);
    void queryClient.invalidateQueries({ queryKey: MY_NOTIFICATION_PREFS_KEY });
  }, [connected, deepLink, queryClient]);

  if (!data || dismissed || !data.bot_available || connected) return null;

  // Bir qatorli, ko'zga tashlanmaydigan havola (header ostida)
  return (
    <div
      className="flex shrink-0 items-center justify-center gap-1.5 border-b border-border/60 px-3 py-1 text-[11.5px] text-muted-foreground print:hidden"
      role="status"
      data-testid="telegram-connect-banner"
    >
      <Send className="h-3 w-3 text-info" />
      {deepLink ? (
        <span className="inline-flex items-center gap-1">
          <Loader2 className="h-3 w-3 animate-spin text-info" />
          Botda <b className="text-foreground">Start</b> ni bosing…{' '}
          <button
            type="button"
            onClick={() => window.open(deepLink, '_blank', 'noopener,noreferrer')}
            className="text-info underline underline-offset-2 hover:text-info/80 cursor-pointer"
          >
            havolani qayta ochish
          </button>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => linkMut.mutate()}
          disabled={linkMut.isPending}
          className="text-info underline underline-offset-2 hover:text-info/80 disabled:opacity-60 cursor-pointer"
        >
          Telegram botga ulaning — muhim xabarlar telefoningizga ham kelsin
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          try {
            sessionStorage.setItem(DISMISS_KEY, '1');
          } catch {
            /* private mode */
          }
          setDismissed(true);
        }}
        className="ml-1 rounded p-0.5 text-muted-foreground/70 hover:text-foreground cursor-pointer"
        aria-label="Bu seans davomida yashirish"
        title="Bu seans davomida yashirish"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
});
