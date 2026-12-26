import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  Bell,
  CalendarDays,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FilePlus2,
  Gavel,
  Loader2,
  type LucideIcon,
  NotebookText,
  RefreshCw,
  SearchCheck,
  Send,
  Timer,
  Unlink,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { MyResponsibilities } from '@/components/responsibilities/my-responsibilities';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import {
  type ChannelPrefs,
  type MyNotificationPrefsResponse,
  type NotificationPrefs,
  notificationsApi,
} from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';

import { AppFeedSettings } from './app-feed-settings';
import { ChangeRulesSettings } from './change-rules-settings';

const PREFS_KEY = ['my-notification-prefs'] as const;

const CATALOG_KEY = ['notification-catalog'] as const;
const NO_KINDS: string[] = [];
const CHANNEL_OFF: ChannelPrefs = { bell: false, telegram: false };

interface PrefItem {
  /** `prefs.channels` kaliti */
  key: string;
  icon: LucideIcon;
  label: string;
  desc: string;
}

const PREF_GROUPS: Array<{ title: string; items: PrefItem[] }> = [
  {
    title: 'Menga tegishli yozuvlar',
    items: [
      {
        key: 'new_application',
        icon: FilePlus2,
        label: 'Yangi murojaatlar',
        desc: 'Mas’uliyatingizga mos murojaat kiritilganda',
      },
      {
        key: 'new_criminal_case',
        icon: Gavel,
        label: 'Yangi qo‘zg‘atilgan jinoyatlar',
        desc: 'Mas’uliyatingizga mos jinoyat ishi kiritilganda',
      },
      {
        key: 'new_detected_crime',
        icon: SearchCheck,
        label: 'Yangi aniqlangan jinoyatlar',
        desc: 'Mas’uliyatingizga mos aniqlangan jinoyat kiritilganda',
      },
    ],
  },
  {
    title: 'Tegishli yozuvdagi o‘zgarishlar',
    items: [
      {
        key: 'changed:APPLICATION',
        icon: RefreshCw,
        label: 'Murojaatlar: o‘zgarishlar',
        desc: 'Nima, nimadan nimaga, kim va qachon o‘zgartirgani',
      },
      {
        key: 'changed:CRIMINAL_CASE',
        icon: RefreshCw,
        label: 'Qo‘zg‘atilgan jinoyatlar: o‘zgarishlar',
        desc: 'Qaysi ma’lumotlar ekanini 3-bo‘limda tanlaysiz',
      },
      {
        key: 'changed:DETECTED_CRIME',
        icon: RefreshCw,
        label: 'Aniqlangan jinoyatlar: o‘zgarishlar',
        desc: 'Qaysi ma’lumotlar ekanini 3-bo‘limda tanlaysiz',
      },
    ],
  },
  {
    title: 'Ogohlantirish va hisobot',
    items: [
      {
        key: 'high_value',
        icon: Banknote,
        label: 'Yirik zararli murojaatlar',
        desc: 'Belgilangan limitdan yuqori zarar',
      },
      {
        key: 'cross_case',
        icon: CreditCard,
        label: 'Takroriy firibgar kartalari',
        desc: 'Bir karta 2+ murojaatda yoki boshqa tumanda chiqqanda',
      },
      {
        key: 'watch_match',
        icon: NotebookText,
        label: 'Eslatmadagi izlar',
        desc: 'Eslatmaga olingan karta, telefon yoki profil bazamizda chiqqanda',
      },
      {
        key: 'sla',
        icon: Timer,
        label: 'Muddat nazorati (SLA)',
        desc: 'Muddat tugashiga 72 va 24 soat qolganda, tugaganda',
      },
      {
        key: 'daily_digest',
        icon: CalendarDays,
        label: 'Kunlik svodka',
        desc: 'Har kuni kechqurun qisqa statistik hisobot',
      },
    ],
  },
];

/** Bo'lim sarlavhasi: raqam, nom, izoh, o'ngda amal */
function Section({
  n,
  title,
  desc,
  action,
  children,
}: {
  n: number;
  title: string;
  desc?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
            {n}
          </span>
          <div>
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
            {desc && <p className="text-[11.5px] text-muted-foreground">{desc}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="pl-0 sm:pl-7">{children}</div>
    </section>
  );
}

/** O'chiq kalitga bog'liq bo'lim: xiralashadi va sababini aytadi */
function DependsOn({ on, hint, children }: { on: boolean; hint: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      {!on && (
        <p className="rounded-md border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-[11.5px] text-foreground">
          {hint}
        </p>
      )}
      <div className={cn(!on && 'pointer-events-none select-none opacity-50')} aria-disabled={!on}>
        {children}
      </div>
    </div>
  );
}

export function TelegramProfileCard() {
  const queryClient = useQueryClient();
  const [deepLink, setDeepLink] = useState<string | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: PREFS_KEY,
    queryFn: () => notificationsApi.getPreferences(),
    refetchInterval: (q) => (deepLink && !q.state.data?.telegram_connected ? 5000 : false),
  });

  const { data: catalog, isError: catalogError } = useQuery({
    queryKey: CATALOG_KEY,
    queryFn: () => notificationsApi.getCatalog(),
    staleTime: 10 * 60_000,
  });

  const generateLinkMut = useMutation({
    mutationFn: () => notificationsApi.generateTelegramLink(),
    onSuccess: (res) => {
      if (!res.available || !res.deep_link) {
        toast.error(res.message || 'Telegram Bot hali faollashtirilmagan');
        return;
      }
      setDeepLink(res.deep_link);
      window.open(res.deep_link, '_blank', 'noopener,noreferrer');
    },
    onError: (err) => {
      toast.error('Havola yaratishda xatolik', { description: getErrorMessage(err) });
    },
  });

  const unlinkMut = useMutation({
    mutationFn: () => notificationsApi.unlinkTelegram(),
    onSuccess: () => {
      setDeepLink(null);
      void queryClient.invalidateQueries({ queryKey: PREFS_KEY });
      toast.success('Telegram hisobi uzildi');
    },
    onError: (err) => {
      toast.error('Uzishda xatolik', { description: getErrorMessage(err) });
    },
  });

  // Kalitlar darhol (optimistik) o'zgaradi; xato bo'lsa — qaytariladi
  const updatePrefsMut = useMutation({
    mutationFn: (patch: Partial<NotificationPrefs>) => notificationsApi.updatePreferences(patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: PREFS_KEY });
      const prev = queryClient.getQueryData<MyNotificationPrefsResponse>(PREFS_KEY);
      if (prev)
        queryClient.setQueryData<MyNotificationPrefsResponse>(PREFS_KEY, {
          ...prev,
          prefs: {
            ...prev.prefs,
            ...patch,
            channels: { ...prev.prefs.channels, ...patch.channels },
            changes: { ...prev.prefs.changes, ...patch.changes },
          },
        });
      return { prev };
    },
    onSuccess: (res, patch) => {
      queryClient.setQueryData(PREFS_KEY, res);
      if (patch.app_feed) toast.success('Xabar mazmuni saqlandi');
      if (patch.changes) toast.success('O‘zgarish xabarlari saqlandi');
    },
    onError: (err, _patch, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(PREFS_KEY, ctx.prev);
      toast.error('Saqlashda xatolik', { description: getErrorMessage(err) });
    },
  });

  const testMut = useMutation({
    mutationFn: () => notificationsApi.sendTest(),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
      toast.success(
        res.sentToTelegram
          ? 'Sinov xabari tizimga va Telegramga yuborildi'
          : 'Sinov xabari tizim ichida yuborildi',
      );
    },
    onError: (err) => {
      toast.error('Sinov xabari yuborilmadi', { description: getErrorMessage(err) });
    },
  });

  const prefs = data?.prefs;
  const isConnected = Boolean(data?.telegram_connected);
  const linking = Boolean(deepLink) && !isConnected;
  const channelOf = (key: string): ChannelPrefs => prefs?.channels[key] ?? CHANNEL_OFF;
  const telegramOn = isConnected && Boolean(prefs?.telegram_enabled);
  // Telegram ulanmagan bo'lsa uning kaliti hisobga olinmaydi: xabar baribir kelmaydi
  const isAnyOn = (key: string) => channelOf(key).bell || (channelOf(key).telegram && telegramOn);
  const setChannel = (key: string, patch: Partial<ChannelPrefs>) =>
    updatePrefsMut.mutate({ channels: { [key]: { ...channelOf(key), ...patch } } });
  const enabledCount = PREF_GROUPS.flatMap((g) => g.items).filter((i) => isAnyOn(i.key)).length;
  const silentKinds =
    catalog?.sections.map((x) => x.kind).filter((kind) => !isAnyOn(`changed:${kind}`)) ?? NO_KINDS;
  const totalCount = PREF_GROUPS.flatMap((g) => g.items).length;

  return (
    <Card className="border-border/80 bg-card/60">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Bell className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base">Bildirishnomalar</CardTitle>
              <CardDescription className="text-xs">
                Qaysi hodisalar haqida, qayerga va qanday ma’lumot bilan xabar kelishini sozlang
              </CardDescription>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => testMut.mutate()}
            loading={testMut.isPending}
            className="gap-1.5 text-xs cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            Sinov xabari
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {isLoading || !prefs ? (
          <div className="space-y-3">
            <div className="h-20 rounded-xl bg-muted/40 animate-pulse" />
            <div className="h-40 rounded-xl bg-muted/40 animate-pulse" />
          </div>
        ) : (
          <>
            {/* 1. Telegram */}
            <Section
              n={1}
              title="Telegram"
              desc="Xabarlar tizimdagi qo‘ng‘iroqcha (🔔) bilan birga telefoningizga ham keladi"
            >
              <div
                className={cn(
                  'rounded-xl border p-3.5',
                  isConnected ? 'border-success/30 bg-success/5' : 'border-info/30 bg-info/5',
                )}
              >
                {isConnected ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-foreground">Ulangan</div>
                      <div className="text-xs text-muted-foreground">
                        <span className="font-mono text-foreground">
                          {data?.telegram_username
                            ? `@${data.telegram_username}`
                            : data?.telegram_first_name || 'Telegram foydalanuvchi'}
                        </span>
                        {data?.bot_username && <> · bot @{data.bot_username}</>}
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                      Telegramga yuborish
                      <Switch
                        checked={prefs.telegram_enabled}
                        onCheckedChange={(v) => updatePrefsMut.mutate({ telegram_enabled: v })}
                        aria-label="Telegramga yuborish"
                      />
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => unlinkMut.mutate()}
                      loading={unlinkMut.isPending}
                      className="h-7 gap-1 text-xs text-danger hover:bg-danger/10 hover:text-danger cursor-pointer"
                    >
                      <Unlink className="h-3 w-3" />
                      Uzish
                    </Button>
                  </div>
                ) : data?.bot_available ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <ol className="flex-1 space-y-1 text-xs text-foreground">
                      <li className={cn(linking && 'text-muted-foreground line-through')}>
                        <b>1.</b> “Telegramni ulash” tugmasini bosing
                      </li>
                      <li className={cn(linking && 'font-semibold')}>
                        <b>2.</b> Ochilgan <span className="font-mono">@{data.bot_username}</span>{' '}
                        botida <b>Start</b> ni bosing
                      </li>
                      <li className="text-muted-foreground">
                        <b>3.</b> Shu sahifa o‘zi “Ulangan” ga o‘tadi
                      </li>
                    </ol>
                    {linking ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-xs text-info">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Kutilmoqda…
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            void copyTextToClipboard(deepLink!).then((ok) =>
                              ok
                                ? toast.success('Havola nusxalandi')
                                : toast.error('Havolani nusxalab bo‘lmadi'),
                            );
                          }}
                          className="h-7 gap-1 text-xs cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          Nusxa
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(deepLink!, '_blank', 'noopener,noreferrer')}
                          className="h-7 gap-1 text-xs cursor-pointer"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Qayta ochish
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void refetch()}
                          className="h-7 text-xs cursor-pointer"
                        >
                          Tekshirish
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        onClick={() => generateLinkMut.mutate()}
                        loading={generateLinkMut.isPending}
                        className="gap-1.5 bg-info text-info-foreground hover:bg-info/90 cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                        Telegramni ulash
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-warning">
                    Telegram Bot hali Super Admin tomonidan sozlanmagan. Hozircha xabarlar faqat
                    tizim ichida (🔔) keladi.
                  </p>
                )}
              </div>
            </Section>

            {/* 2. Hodisalar */}
            <Section
              n={2}
              title="Nimalar haqida xabar olaman"
              desc={`${enabledCount} / ${totalCount} ta yoqilgan · o‘zgarish darhol saqlanadi`}
              action={
                updatePrefsMut.isPending && updatePrefsMut.variables?.channels ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Saqlanmoqda
                  </span>
                ) : null
              }
            >
              {!telegramOn && (
                <p className="mb-2 text-[11.5px] text-muted-foreground">
                  {isConnected
                    ? 'Telegram kalitlari ishlashi uchun yuqorida “Telegramga yuborish”ni yoqing.'
                    : 'Telegram kalitlari ishlashi uchun avval Telegramni ulang.'}
                </p>
              )}
              <div className="grid gap-3 lg:grid-cols-3">
                {PREF_GROUPS.map((g) => (
                  <div
                    key={g.title}
                    className="rounded-xl border border-border/70 bg-background/60"
                  >
                    <div className="flex items-center gap-2 border-b border-border/60 px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <span className="flex-1">{g.title}</span>
                      <span className="flex w-9 justify-center" title="Tizimdagi qo‘ng‘iroqcha">
                        <Bell className="h-3.5 w-3.5" aria-label="Qo‘ng‘iroqcha" />
                      </span>
                      <span className="flex w-9 justify-center" title="Telegram">
                        <Send className="h-3.5 w-3.5" aria-label="Telegram" />
                      </span>
                    </div>
                    <ul className="divide-y divide-border/50">
                      {g.items.map((item) => {
                        const Icon = item.icon;
                        const ch = channelOf(item.key);
                        const on = isAnyOn(item.key);
                        return (
                          <li key={item.key}>
                            <div className="flex items-center gap-2 px-3 py-2.5">
                              <span
                                className={cn(
                                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors',
                                  on
                                    ? 'bg-primary/10 text-primary'
                                    : 'bg-muted text-muted-foreground',
                                )}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-xs font-semibold text-foreground">
                                  {item.label}
                                </span>
                                <span className="block text-[11px] leading-snug text-muted-foreground">
                                  {item.desc}
                                </span>
                              </span>
                              <Switch
                                checked={ch.bell}
                                onCheckedChange={(v) => setChannel(item.key, { bell: v })}
                                aria-label={`${item.label}: qo‘ng‘iroqcha`}
                              />
                              <Switch
                                checked={ch.telegram && telegramOn}
                                disabled={!telegramOn}
                                onCheckedChange={(v) => setChannel(item.key, { telegram: v })}
                                aria-label={`${item.label}: Telegram`}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </Section>

            {/* 3. Qaysi o'zgarishlar */}
            <Section
              n={3}
              title="Qaysi o‘zgarishlar haqida"
              desc="Har bo‘limda qaysi ma’lumot o‘zgarsa yoki qo‘shilsa xabar kelishini belgilang"
            >
              {catalog ? (
                <ChangeRulesSettings
                  sections={catalog.sections}
                  value={prefs.changes}
                  silentKinds={silentKinds}
                  saving={updatePrefsMut.isPending && Boolean(updatePrefsMut.variables?.changes)}
                  onSave={(changes) => updatePrefsMut.mutate({ changes })}
                />
              ) : catalogError ? (
                <p className="text-xs text-danger">Maydonlar ro‘yxatini yuklab bo‘lmadi</p>
              ) : (
                <div className="h-40 animate-pulse rounded-xl bg-muted/40" />
              )}
            </Section>

            {/* 4. Mas'uliyat */}
            <Section
              n={4}
              title="Mening mas’uliyatim"
              desc={
                data?.district_scope
                  ? `Tumanlaringiz: ${data.district_scope.join(', ') || 'biriktirilmagan'}. Tumanlarni faqat admin belgilaydi.`
                  : 'Qaysi yozuvlar sizga tegishli ekanini belgilang'
              }
            >
              <MyResponsibilities />
            </Section>

            {/* 5. Xabar mazmuni */}
            <Section
              n={5}
              title="Yangi murojaat xabari mazmuni"
              desc="Xabarda qaysi ma’lumotlar bo‘lishini belgilang"
            >
              <DependsOn
                on={isAnyOn('new_application')}
                hint="“Yangi murojaatlar” o‘chiq. Xabar kelishi uchun yuqorida yoqing."
              >
                <AppFeedSettings
                  key={JSON.stringify(prefs.app_feed)}
                  value={prefs.app_feed}
                  saving={updatePrefsMut.isPending && Boolean(updatePrefsMut.variables?.app_feed)}
                  onSave={(app_feed) => updatePrefsMut.mutate({ app_feed })}
                />
              </DependsOn>
            </Section>
          </>
        )}
      </CardContent>
    </Card>
  );
}
