import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Loader2, Send, X } from 'lucide-react';
import { memo, useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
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

  return (
    <div
      className="flex shrink-0 items-center gap-3 border-b border-info/20 bg-info/10 px-3 py-1.5 text-xs sm:px-5 print:hidden"
      role="status"
      data-testid="telegram-connect-banner"
    >
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-info text-info-foreground">
        <Send className="h-3 w-3" />
      </span>
      <span className="min-w-0 flex-1 text-foreground">
        {deepLink ? (
          <span className="inline-flex items-center gap-1.5">
            <Loader2 className="h-3 w-3 animate-spin text-info" />
            Telegramda <b>@{data.bot_username}</b> botida <b>Start</b> tugmasini bosing — ulanish
            avtomatik tekshirilmoqda…
          </span>
        ) : (
          <>
            <b>Telegram ulanmagan.</b>{' '}
            <span className="text-muted-foreground">
              Yangi arizalar, muddatlar va muhim ogohlantirishlar telefoningizga ham kelsin.
            </span>
          </>
        )}
      </span>
      {deepLink ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => window.open(deepLink, '_blank', 'noopener,noreferrer')}
          className="h-7 shrink-0 gap-1 border-info/30 text-xs cursor-pointer"
        >
          <ExternalLink className="h-3 w-3" />
          Havolani ochish
        </Button>
      ) : (
        <Button
          type="button"
          size="sm"
          onClick={() => linkMut.mutate()}
          loading={linkMut.isPending}
          className="h-7 shrink-0 gap-1.5 bg-info text-xs text-info-foreground hover:bg-info/90 cursor-pointer"
        >
          <Send className="h-3 w-3" />
          Telegramni ulash
        </Button>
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
        className="shrink-0 rounded p-1 text-muted-foreground hover:bg-info/15 hover:text-foreground cursor-pointer"
        aria-label="Bu seans davomida yashirish"
        title="Bu seans davomida yashirish"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
});
