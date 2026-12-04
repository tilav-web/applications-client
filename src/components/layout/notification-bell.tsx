import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, CheckCheck, FileSpreadsheet, Loader2, Send, Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/sonner';
import { type NotificationItem, notificationsApi, reportsApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { useImportJobsStore } from '@/store/use-import-jobs-store';

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Hozirgina';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} daqiqa oldin`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} soat oldin`;
  return new Date(iso).toLocaleDateString('uz-UZ', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function extractDigestDate(item: NotificationItem): string {
  const metaDate =
    item.metadata && typeof item.metadata.date === 'string' ? item.metadata.date : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(metaDate)) return metaDate;
  return item.created_at.slice(0, 10);
}

export function NotificationBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: () => notificationsApi.getMine({ limit: 15 }),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });

  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  const { mutate: markRead } = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
    },
  });

  const markAllReadMut = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
    },
  });

  const items = data?.items || [];
  const unreadCount = data?.unreadCount || 0;
  const hasUnreadAssignedAlert = items.some(
    (item) => !item.is_read && item.type === 'CRIME_METHOD_ASSIGNED',
  );

  // Yangi biriktirilgan yo'nalish yoki muhim bildirishnoma kelganda ekranda aniq ko'zga tashlanadigan alert chiqaramiz
  useEffect(() => {
    if (!data?.items) return;
    if (seenNotifIdsRef.current === null) {
      seenNotifIdsRef.current = new Set(data.items.map((n) => n.id));
      return;
    }

    const freshUnread = data.items.filter(
      (item) => !item.is_read && !seenNotifIdsRef.current!.has(item.id),
    );
    for (const item of data.items) {
      seenNotifIdsRef.current.add(item.id);
    }

    for (const item of freshUnread.slice(0, 3)) {
      if (item.type === 'CRIME_METHOD_ASSIGNED' || item.priority === 'CRITICAL') {
        const toastFn = item.priority === 'CRITICAL' ? toast.error : toast.warning;
        toastFn(item.title, {
          description: item.message,
          duration: 12_000,
          action: item.link_url
            ? {
                label: 'Ko‘rish',
                onClick: () => {
                  markRead(item.id);
                  navigate(item.link_url!);
                },
              }
            : undefined,
        });
      }
    }
  }, [data?.items, markRead, navigate]);

  const handleItemClick = (item: NotificationItem) => {
    if (!item.is_read) {
      markRead(item.id);
    }
    setOpen(false);
    if (item.link_url) {
      navigate(item.link_url);
    }
    const importJobId =
      typeof item.metadata?.importJobId === 'string' ? item.metadata.importJobId : null;
    if (importJobId) {
      useImportJobsStore.getState().openJobDialog(importJobId);
    }
  };

  const handleDownloadDigestExcel = async (
    e: React.MouseEvent<HTMLButtonElement>,
    item: NotificationItem,
  ) => {
    e.stopPropagation();
    const digestDate = extractDigestDate(item);
    try {
      setDownloadingId(item.id);
      if (!item.is_read) {
        markRead(item.id);
      }
      const blob = await reportsApi.exportOperationalMatrixExcel({ date: digestDate });
      const url = window.URL.createObjectURL(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = `Viloyat_Tezkor_Svodkasi_${digestDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success(`Svodka Excel (${digestDate}) yuklab olindi`);
    } catch (err) {
      toast.error('Excel svodkani yuklab olishda xatolik', {
        description: getErrorMessage(err),
      });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-lg text-muted-foreground hover:text-foreground hover:bg-primary/10 h-9 w-9 cursor-pointer"
          title="Bildirishnomalar"
        >
          <Bell
            className={`h-4 w-4 ${hasUnreadAssignedAlert ? 'text-amber-600 dark:text-amber-400' : ''}`}
          />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
              {hasUnreadAssignedAlert && (
                <span className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-60 pointer-events-none" />
              )}
              <span className="relative">{unreadCount > 99 ? '99+' : unreadCount}</span>
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-[360px] sm:w-[400px] p-0 overflow-hidden">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border bg-muted/30">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <span className="text-xs font-bold text-foreground">Bildirishnomalar</span>
            {unreadCount > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-600">
                {unreadCount} ta yangi
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => markAllReadMut.mutate()}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Barchasini o‘qish</span>
            </button>
          )}
        </div>

        <div className="max-h-[380px] overflow-y-auto divide-y divide-border/60">
          {items.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-1">
              <Bell className="h-7 w-7 text-muted-foreground/40 mx-auto" />
              <p className="text-xs font-medium text-muted-foreground">
                Hozircha bildirishnomalar yo‘q
              </p>
            </div>
          ) : (
            items.map((item) => {
              const dotClass =
                item.priority === 'CRITICAL'
                  ? 'bg-red-500'
                  : item.priority === 'WARNING'
                    ? 'bg-amber-500'
                    : 'bg-blue-500';
              const isDailyDigest = item.type === 'DAILY_DIGEST';
              const isAssignedMethod = item.type === 'CRIME_METHOD_ASSIGNED';
              const isDownloading = downloadingId === item.id;
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  data-nav-to={item.link_url || undefined}
                  onClick={() => handleItemClick(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleItemClick(item);
                    }
                  }}
                  className={`w-full text-left px-3.5 py-2.5 transition-colors hover:bg-muted/60 cursor-pointer flex items-start gap-2.5 ${
                    isAssignedMethod
                      ? !item.is_read
                        ? 'border-l-4 border-l-amber-500 bg-amber-500/[0.09]'
                        : 'border-l-4 border-l-amber-500/40'
                      : !item.is_read
                        ? 'bg-primary/[0.04]'
                        : ''
                  }`}
                >
                  {isAssignedMethod ? (
                    <BellRing className="mt-0.5 h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${dotClass}`} />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isAssignedMethod && (
                          <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 shrink-0">
                            Yo‘nalishingiz
                          </span>
                        )}
                        <span
                          className={`text-xs truncate ${
                            !item.is_read
                              ? 'font-bold text-foreground'
                              : 'font-medium text-muted-foreground'
                          }`}
                        >
                          {item.title}
                        </span>
                      </div>
                      {item.sent_to_telegram && (
                        <span
                          className="text-[10px] text-sky-500 shrink-0 inline-flex items-center gap-0.5"
                          title="Telegramga ham yuborilgan"
                        >
                          <Send className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] whitespace-pre-line ${
                        isAssignedMethod
                          ? 'text-foreground/90 leading-relaxed'
                          : 'text-muted-foreground line-clamp-3'
                      }`}
                    >
                      {item.message}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-muted-foreground/70">
                        {formatRelativeTime(item.created_at)}
                      </span>
                      {isDailyDigest && (
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={(e) => void handleDownloadDigestExcel(e, item)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isDownloading ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <FileSpreadsheet className="h-3 w-3" />
                          )}
                          <span>Excel (.xlsx) yuklash</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="border-t border-border bg-muted/20 px-3.5 py-2 flex items-center justify-between">
          <button
            type="button"
            data-nav-to="/profile?tab=notifications"
            onClick={() => {
              setOpen(false);
              navigate('/profile?tab=notifications');
            }}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-primary hover:underline cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Telegram va bildirishnoma sozlamalari</span>
          </button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
