import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  BellRing,
  CheckCheck,
  ChevronRight,
  FileSpreadsheet,
  Loader2,
  Send,
  Settings,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';

import { ChangeLines } from '@/components/notifications/change-lines';
import { parseChangeNotice } from '@/components/notifications/change-notice';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { type NotificationItem, notificationsApi, reportsApi } from '@/lib/api';
import { formatDayMonthTime } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/use-auth-store';
import { useImportJobsStore } from '@/store/use-import-jobs-store';
import { canUseWatchNotes, useWatchNotesStore } from '@/store/use-watch-notes-store';

const NOTIFICATIONS_PAGE_SIZE = 20;

const RESPONSIBILITY_NOTICES: ReadonlySet<NotificationItem['type']> = new Set([
  'NEW_APPLICATION',
  'NEW_CRIMINAL_CASE',
  'NEW_DETECTED_CRIME',
  'RESPONSIBILITY_ASSIGNED',
  'CRIME_METHOD_ASSIGNED',
  'WATCH_MATCH',
]);

/** Hodimning mas'uliyatiga tegishli xabar — ro'yxatda ajralib turadi va toast chiqadi */
function isResponsibilityNotice(type: NotificationItem['type']): boolean {
  return RESPONSIBILITY_NOTICES.has(type);
}

/** Iz bir necha yozuvda chiqqan bo'lsa, ro'yxati turgan eslatmaning o'zi ochiladi */
function openNoteOf(item: NotificationItem): boolean {
  const noteId = item.metadata?.note_id;
  if (item.type !== 'WATCH_MATCH' || typeof noteId !== 'string') return false;
  if (item.metadata?.count === 1 || !canUseWatchNotes(useAuthStore.getState().user?.role)) {
    return false;
  }
  useWatchNotesStore.getState().open({ mode: 'view', id: noteId });
  return true;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'Hozirgina';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} daqiqa oldin`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} soat oldin`;
  return formatDayMonthTime(iso);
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
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);

  // Fon rejimida unreadCount va muhim bildirishnoma toastlari uchun yengil query
  const { data: previewData } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: () => notificationsApi.getMine({ limit: 15 }),
    refetchInterval: 45_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });

  // O'ng sheet ochilganda 20 tadan cheksiz scroll (infinite scroll) bilan yuklash
  const {
    data: infiniteData,
    isLoading: isSheetLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ['my-notifications-infinite', filterMode],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      notificationsApi.getMine({
        page: pageParam,
        limit: NOTIFICATIONS_PAGE_SIZE,
        unreadOnly: filterMode === 'unread',
      }),
    getNextPageParam: (lastPage) => {
      const { page, totalPages } = lastPage.meta;
      return page < totalPages ? page + 1 : undefined;
    },
    enabled: open,
    staleTime: 20_000,
  });

  const { mutate: markRead } = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['my-notifications-infinite'] });
    },
  });

  const markAllReadMut = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['my-notifications-infinite'] });
    },
  });

  const previewItems = previewData?.items || [];
  const unreadCount = open
    ? (infiniteData?.pages[0]?.unreadCount ?? previewData?.unreadCount ?? 0)
    : (previewData?.unreadCount ?? 0);
  const totalCount = open
    ? (infiniteData?.pages[0]?.meta.total ?? previewData?.meta.total ?? previewItems.length)
    : (previewData?.meta.total ?? previewItems.length);

  const infinitePages = infiniteData?.pages;
  const sheetItems = useMemo(() => {
    if (!infinitePages) return [];
    const seen = new Set<string>();
    const merged: NotificationItem[] = [];
    for (const page of infinitePages) {
      for (const item of page.items) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [infinitePages]);

  const hasUnreadMine = previewItems.some(
    (item) => !item.is_read && isResponsibilityNotice(item.type),
  );

  // Yangi biriktirilgan yo'nalish yoki muhim bildirishnoma kelganda ekranda aniq alert chiqarish
  useEffect(() => {
    if (!previewData?.items) return;
    if (seenNotifIdsRef.current === null) {
      seenNotifIdsRef.current = new Set(previewData.items.map((n) => n.id));
      return;
    }

    const freshUnread = previewData.items.filter(
      (item) => !item.is_read && !seenNotifIdsRef.current!.has(item.id),
    );
    for (const item of previewData.items) {
      seenNotifIdsRef.current.add(item.id);
    }

    for (const item of freshUnread.slice(0, 3)) {
      if (isResponsibilityNotice(item.type) || item.priority === 'CRITICAL') {
        const toastFn = item.priority === 'CRITICAL' ? toast.error : toast.info;
        toastFn(item.title, {
          description: item.message,
          duration: 12_000,
          action: item.link_url
            ? {
                label: 'Ko‘rish',
                onClick: () => {
                  markRead(item.id);
                  if (!openNoteOf(item)) navigate(item.link_url!);
                },
              }
            : undefined,
        });
      }
    }
  }, [previewData?.items, markRead, navigate]);

  // Esc tugmasi bosilganda o'ng panelni yopish
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  // Infinite scroll IntersectionObserver (har pastga tushganda keyingi 20 tani yuklaydi)
  useEffect(() => {
    if (!open || !hasNextPage || isFetchingNextPage) return;
    const sentinelEl = sentinelRef.current;
    const rootEl = scrollContainerRef.current;
    if (!sentinelEl || !rootEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextPage();
        }
      },
      { root: rootEl, rootMargin: '120px' },
    );

    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [open, hasNextPage, isFetchingNextPage, fetchNextPage, sheetItems.length]);

  const handleItemClick = (item: NotificationItem) => {
    if (!item.is_read) {
      markRead(item.id);
    }
    // O'zgargan yozuvning ochiq yoki keshdagi sahifasi ham yangi holatni ko'rsatsin
    const recordId = item.metadata?.record_id;
    if (typeof recordId === 'string') {
      void queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes(recordId) });
    }
    if (openNoteOf(item)) {
      setOpen(false);
    } else if (item.link_url) {
      setOpen(false);
      navigate(item.link_url);
    }
    const importJobId =
      typeof item.metadata?.importJobId === 'string' ? item.metadata.importJobId : null;
    if (importJobId) {
      setOpen(false);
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
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Bildirishnomalarni ochish"
        className={cn(
          'relative rounded-lg text-muted-foreground hover:text-foreground hover:bg-primary/10 h-9 w-9 cursor-pointer',
          open && 'bg-primary/12 text-primary',
        )}
        title="Bildirishnomalar"
      >
        <Bell className={`h-4 w-4 ${hasUnreadMine ? 'text-warning ' : ''}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-danger-foreground text-[10px] font-bold flex items-center justify-center shadow-sm">
            {hasUnreadMine && (
              <span className="absolute inset-0 rounded-full bg-danger animate-ping opacity-60 pointer-events-none" />
            )}
            <span className="relative">{unreadCount > 99 ? '99+' : unreadCount}</span>
          </span>
        )}
      </Button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* Kichik ekranlarda orqa fonni yumshoq xiralashtirish (katta ekranlarda UI ga halal bermaydi) */}
            <div
              aria-hidden="true"
              onClick={() => setOpen(false)}
              className="fixed inset-x-0 top-16 bottom-0 z-30 bg-black/25 backdrop-blur-[1px] lg:hidden animate-in fade-in duration-150"
            />

            <aside
              role="complementary"
              aria-label="Bildirishnomalar paneli"
              className="fixed top-16 bottom-0 right-0 z-40 w-[390px] sm:w-[440px] max-w-[92vw] bg-card border-l border-border shadow-[-12px_0_36px_rgba(15,23,42,0.14)] dark:shadow-[-12px_0_36px_rgba(0,0,0,0.5)] flex flex-col animate-in fade-in slide-in-from-right duration-200"
            >
              {/* Chap chekkasiga yopishgan yig'ish tugmasi (>) */}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Bildirishnomalar panelini yopish"
                title="Panelni yopish (Esc)"
                className="flex absolute top-1/2 -translate-y-1/2 -left-7 h-20 w-7 items-center justify-center border border-r-0 border-border border-l-2 border-l-primary/70 bg-card hover:bg-primary hover:text-primary-foreground hover:border-primary text-muted-foreground shadow-[-6px_2px_16px_rgba(15,23,42,0.12)] transition-all cursor-pointer group"
              >
                <ChevronRight className="h-5 w-5 text-primary group-hover:text-primary-foreground transition-transform group-hover:translate-x-0.5" />
              </button>

              {/* Sarlavha va tezkor amallar */}
              <div className="shrink-0 px-4 py-3 border-b border-border bg-muted/25 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="h-7 w-7 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Bell className="h-4 w-4" />
                    </div>
                    {unreadCount > 0 ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-danger/12 text-danger font-mono whitespace-nowrap">
                        {unreadCount} ta yangi
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
                        Barchasi o‘qilgan
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {unreadCount > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={markAllReadMut.isPending}
                        onClick={() => markAllReadMut.mutate()}
                        title="Barchasini o‘qilgan deb belgilash"
                        aria-label="Barchasini o‘qilgan deb belgilash"
                        className="h-7 w-7 text-primary hover:bg-primary/10 cursor-pointer"
                      >
                        {markAllReadMut.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCheck className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setOpen(false)}
                      title="Yopish (Esc)"
                      aria-label="Yopish"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Barchasi / O'qilmagan filtri */}
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-lg bg-muted/70 p-0.5 border border-border/60">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterMode('all');
                        scrollContainerRef.current?.scrollTo({ top: 0 });
                      }}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                        filterMode === 'all'
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Barchasi
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterMode('unread');
                        scrollContainerRef.current?.scrollTo({ top: 0 });
                      }}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer',
                        filterMode === 'unread'
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      O‘qilmagan ({unreadCount})
                    </button>
                  </div>

                  <span className="text-[11px] font-mono text-muted-foreground">
                    {sheetItems.length} / {totalCount}
                  </span>
                </div>
              </div>

              {/* Infinite scroll ro'yxat */}
              <div
                ref={scrollContainerRef}
                className="flex-1 overflow-y-auto divide-y divide-border/60"
              >
                {isSheetLoading && sheetItems.length === 0 ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    <span className="text-xs">Bildirishnomalar yuklanmoqda...</span>
                  </div>
                ) : sheetItems.length === 0 ? (
                  <div className="py-14 px-4 text-center space-y-1.5">
                    <Bell className="h-8 w-8 text-muted-foreground/35 mx-auto" />
                    <p className="text-xs font-medium text-muted-foreground">
                      {filterMode === 'unread'
                        ? 'O‘qilmagan bildirishnomalar yo‘q'
                        : 'Hozircha bildirishnomalar yo‘q'}
                    </p>
                  </div>
                ) : (
                  <>
                    {sheetItems.map((item) => {
                      const dotClass =
                        item.priority === 'CRITICAL'
                          ? 'bg-danger'
                          : item.priority === 'WARNING'
                            ? 'bg-warning'
                            : 'bg-info';
                      // Excel hisobot butun tizim bo'yicha — server uni faqat rahbariyat svodkasiga qo'shadi
                      const hasDigestExcel =
                        item.type === 'DAILY_DIGEST' && Boolean(item.metadata?.excelExportType);
                      const isMine = isResponsibilityNotice(item.type);
                      const isDownloading = downloadingId === item.id;
                      const change = parseChangeNotice(item);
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
                          className={`w-full text-left px-4 py-3 transition-colors hover:bg-muted/60 cursor-pointer flex items-start gap-2.5 ${
                            isMine
                              ? !item.is_read
                                ? 'border-l-4 border-l-warning bg-warning/[0.09]'
                                : 'border-l-4 border-l-warning/40'
                              : !item.is_read
                                ? 'bg-primary/[0.04]'
                                : ''
                          }`}
                        >
                          {isMine ? (
                            <BellRing className="mt-0.5 h-3.5 w-3.5 text-warning shrink-0" />
                          ) : (
                            <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${dotClass}`} />
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {isMine && (
                                  <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-warning/20 text-warning shrink-0">
                                    Sizga tegishli
                                  </span>
                                )}
                                <span
                                  className={`text-xs ${change ? 'wrap-break-word' : 'truncate'} ${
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
                            {change ? (
                              <ChangeLines notice={change} />
                            ) : (
                              <p
                                className={`text-[11px] whitespace-pre-line ${
                                  isMine
                                    ? 'text-foreground/90 leading-relaxed'
                                    : 'text-muted-foreground line-clamp-3'
                                }`}
                              >
                                {item.message}
                              </p>
                            )}
                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <span className="text-[10px] text-muted-foreground/70">
                                {formatRelativeTime(item.created_at)}
                              </span>
                              {hasDigestExcel && (
                                <button
                                  type="button"
                                  disabled={isDownloading}
                                  onClick={(e) => void handleDownloadDigestExcel(e, item)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-success/10 hover:bg-success/20 text-success border border-success/30 text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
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
                    })}

                    {/* Infinite scroll sentinel */}
                    <div ref={sentinelRef} className="py-3 px-4 text-center">
                      {isFetchingNextPage ? (
                        <div className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                          <span>Keyingi 20 ta yuklanmoqda...</span>
                        </div>
                      ) : hasNextPage ? (
                        <button
                          type="button"
                          onClick={() => void fetchNextPage()}
                          className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          Yana 20 ta yuklash ({Math.max(0, totalCount - sheetItems.length)} ta
                          qoldi)
                        </button>
                      ) : (
                        <span className="text-[10px] text-muted-foreground/70 font-mono">
                          Barcha {sheetItems.length} ta bildirishnoma ko‘rsatildi
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Footer: Sozlamalar */}
              <div className="shrink-0 border-t border-border bg-muted/20 px-4 py-2.5 flex items-center justify-between">
                <button
                  type="button"
                  data-nav-to="/profile?tab=notifications"
                  onClick={() => {
                    setOpen(false);
                    navigate('/profile?tab=notifications');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>Telegram va bildirishnoma sozlamalari</span>
                </button>
              </div>
            </aside>
          </>,
          document.body,
        )}
    </>
  );
}
