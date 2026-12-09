import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  Mic,
  RefreshCw,
  Save,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { memo, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ensureAgentAutoAuth } from '@/lib/agent/auto-auth';
import type { MyExtensionItem } from '@/lib/api/extensions';
import {
  type AudioDeviceInfo,
  checkVoiceBridgeHealth,
  compareSemver,
  formatBytes,
  getVoiceBridgeDesktopAppUrl,
  getVoiceBridgeDevices,
  getVoiceBridgeModelStatus,
  type ModelDownloadProgress,
  updateVoiceBridgeConfig,
  type VoiceBridgeHealth,
  type VoiceBridgeModelInfo,
} from '@/lib/voice-bridge';
import {
  DEFAULT_VOICE_BRIDGE_PORT,
  EMPTY_EXTENSION_ENTRY,
  useAuthStore,
  useExtensionsStore,
} from '@/store';
import { useAgentHudStore } from '@/store/use-agent-hud-store';

const EMPTY_DEVICES: AudioDeviceInfo[] = [];
const EMPTY_MODELS: VoiceBridgeModelInfo[] = [];
const WAKE_WORD_PRESETS = ['Agent', 'Kiber', 'Jarvis', 'Alisa', 'Yordamchi'] as const;

export interface ExtensionExtraWidgetProps {
  extension: MyExtensionItem;
}

function getEffectiveVoiceParams(extension: MyExtensionItem) {
  return {
    port:
      typeof extension.effective_config?.port === 'number'
        ? extension.effective_config.port
        : DEFAULT_VOICE_BRIDGE_PORT,
    lang:
      typeof extension.effective_config?.lang === 'string'
        ? extension.effective_config.lang
        : 'uz-Latn',
  };
}

function isModelDownloadActive(progress: ModelDownloadProgress | null | undefined): boolean {
  return progress?.state === 'downloading' || progress?.state === 'verifying';
}

function getModelKindLabel(kind: string | undefined): string {
  switch (kind) {
    case 'asr':
      return 'Til modeli';
    case 'vad':
      return 'Nutq detektori';
    case 'punct':
      return 'Tinish belgilari';
    default:
      return 'Model';
  }
}

function openDesktopAgentAdmin(port: number, actionLabel: string) {
  const url = getVoiceBridgeDesktopAppUrl(port);
  window.open(url, '_blank', 'noopener,noreferrer');
  toast.info(
    `${actionLabel} xavfsizlik sababli faqat lokal Applications Agent oynasida (127.0.0.1:${port}/app) bajariladi.`,
  );
}

/**
 * Lightweight inline status badge + 1-click desktop-agent update link shown on the compact extension card.
 */
export const VoiceBridgeCardBadge = memo(function VoiceBridgeCardBadge({
  extension,
}: ExtensionExtraWidgetProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const userRole = useAuthStore((s) => s.user?.role ?? null);
  const isRoot = useAuthStore((s) => s.user?.is_root === true);
  const entry = useExtensionsStore((s) => s.entries[extension.code] ?? EMPTY_EXTENSION_ENTRY);
  const { port } = getEffectiveVoiceParams(extension);
  const authToken = entry.localSecrets.auth_token ?? '';

  const [health, setHealth] = useState<VoiceBridgeHealth | null>(null);
  const [probed, setProbed] = useState(false);

  useEffect(() => {
    if (!extension.is_enabled) {
      setHealth(null);
      setProbed(false);
      return;
    }
    let cancelled = false;
    void checkVoiceBridgeHealth(port, authToken)
      .then(async (res) => {
        if (cancelled) return;
        if (res.state === 'protected' && isAuthenticated) {
          const autoToken = await ensureAgentAutoAuth(port, { userId, userRole, isRoot });
          if (cancelled) return;
          if (autoToken && autoToken !== authToken) {
            const unlocked = await checkVoiceBridgeHealth(port, autoToken).catch(() => res);
            if (!cancelled) {
              setHealth(unlocked);
              setProbed(true);
            }
            return;
          }
        }
        setHealth(res);
        setProbed(true);
      })
      .catch(() => {
        if (!cancelled) {
          setHealth(null);
          setProbed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [extension.is_enabled, port, authToken, isAuthenticated, userId, userRole, isRoot]);

  if (!extension.is_enabled || !probed) {
    return null;
  }

  const targetLatestVersion =
    health?.latest_version && compareSemver(extension.version, health.latest_version) > 0
      ? health.latest_version
      : extension.version;
  const hasNewerVersion =
    Boolean(health) &&
    (Boolean(health?.update_available) ||
      (health ? compareSemver(health.version, targetLatestVersion) > 0 : false));
  const isDownloadingModel = isModelDownloadActive(health?.model_download);
  const isProtected = health?.state === 'protected';
  const modelsMissing =
    Boolean(health) && !isProtected && health?.voice_ready === false && !isDownloadingModel;

  const handleOpenUpdateInAgent = () => {
    openDesktopAgentAdmin(port, `Agentni yangilash (v${targetLatestVersion})`);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {health ? (
        <Badge className="gap-1 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[11px]">
          <CheckCircle2 className="h-3 w-3" />
          Ulangan (v{health.version})
        </Badge>
      ) : (
        <Badge
          variant="outline"
          className="gap-1 text-amber-600 dark:text-amber-400 border-amber-500/40 text-[11px]"
        >
          <WifiOff className="h-3 w-3" />
          .exe ishga tushmagan
        </Badge>
      )}

      {isDownloadingModel && health?.model_download && (
        <Badge
          variant="outline"
          className="gap-1 border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[11px]"
        >
          <Loader2 className="h-3 w-3 animate-spin" />
          Model yuklanmoqda ({health.model_download.percent}%)
        </Badge>
      )}

      {isProtected && (
        <Badge
          variant="outline"
          title="Desktop Agent xavfsizlik tokeni bilan himoyalangan. 'Sozlash' tugmasini bosib Agent Auth Tokenni kiriting."
          className="gap-1 border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[11px]"
        >
          <AlertTriangle className="h-3 w-3" />
          Token kiritilmagan (Sozlash)
        </Badge>
      )}

      {health && !isProtected && health.wake_word_enabled && health.wake_word && (
        <Badge
          variant="outline"
          className="gap-1 border-primary/35 bg-primary/10 text-primary text-[11px]"
        >
          <Mic className="h-3 w-3" />“{health.wake_word.split(',')[0]?.trim() || health.wake_word}”
          faol
        </Badge>
      )}

      {modelsMissing && (
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[11px]"
        >
          <AlertTriangle className="h-3 w-3" />
          Modellar yuklanmagan
        </Badge>
      )}

      {hasNewerVersion && (
        <Button
          type="button"
          size="sm"
          onClick={handleOpenUpdateInAgent}
          className="h-6 gap-1 px-2 text-[11px] bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
        >
          <ArrowUpCircle className="h-3 w-3" />
          Yangilash (v{targetLatestVersion})
        </Button>
      )}
    </div>
  );
});

/**
 * Full local bridge controls & on-demand AI model manager rendered inside the Edit Settings dialog.
 */
export const VoiceBridgeExtraWidget = memo(function VoiceBridgeExtraWidget({
  extension,
}: ExtensionExtraWidgetProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const userRole = useAuthStore((s) => s.user?.role ?? null);
  const isRoot = useAuthStore((s) => s.user?.is_root === true);
  const entry = useExtensionsStore((s) => s.entries[extension.code] ?? EMPTY_EXTENSION_ENTRY);
  const setExtensionSecret = useExtensionsStore((s) => s.setExtensionSecret);

  const { port: effectivePort, lang: effectiveLang } = getEffectiveVoiceParams(extension);
  const authToken = entry.localSecrets.auth_token ?? '';

  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<VoiceBridgeHealth | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<ModelDownloadProgress | null>(null);
  const [devices, setDevices] = useState<AudioDeviceInfo[]>(EMPTY_DEVICES);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [serverUrlDraft, setServerUrlDraft] = useState('');
  const [wakeWordDraft, setWakeWordDraft] = useState('Agent');
  const [wakeEnabledDraft, setWakeEnabledDraft] = useState(false);
  const [savingWake, setSavingWake] = useState(false);

  const handleCheckConnection = useCallback(
    async (silent = false) => {
      setChecking(true);
      setCheckError(null);
      try {
        let activeToken = authToken;
        let res = await checkVoiceBridgeHealth(effectivePort, activeToken);
        if (res.state === 'protected' && isAuthenticated) {
          const autoToken = await ensureAgentAutoAuth(effectivePort, {
            userId,
            userRole,
            isRoot,
            force: !silent,
          });
          if (autoToken && autoToken !== activeToken) {
            activeToken = autoToken;
            res = await checkVoiceBridgeHealth(effectivePort, activeToken);
          }
        }
        setHealth(res);
        setDownloadProgress(res.model_download ?? null);
        if (res.update_server_url) {
          setServerUrlDraft(res.update_server_url);
        }
        if (res.state !== 'protected') {
          if (res.wake_word) setWakeWordDraft(res.wake_word);
          setWakeEnabledDraft(Boolean(res.wake_word_enabled));
        }
        const devs = await getVoiceBridgeDevices(effectivePort, activeToken).catch(
          () => EMPTY_DEVICES,
        );
        setDevices(devs);
        if (!silent) {
          toast.success(`Applications Agent ulandi (v${res.version})`);
        }
      } catch {
        setHealth(null);
        setDownloadProgress(null);
        setDevices(EMPTY_DEVICES);
        setCheckError(
          `127.0.0.1:${effectivePort} portida agent topilmadi. Avval applications-agent.exe ni ishga tushiring.`,
        );
        if (!silent) {
          toast.error('Applications Agent ishga tushmagan');
        }
      } finally {
        setChecking(false);
      }
    },
    [effectivePort, authToken, isAuthenticated, userId, userRole, isRoot],
  );

  useEffect(() => {
    let cancelled = false;
    void checkVoiceBridgeHealth(effectivePort, authToken)
      .then(async (initialRes) => {
        if (cancelled) return;
        let activeToken = authToken;
        let res = initialRes;
        if (res.state === 'protected' && isAuthenticated) {
          const autoToken = await ensureAgentAutoAuth(effectivePort, {
            userId,
            userRole,
            isRoot,
          });
          if (cancelled) return;
          if (autoToken && autoToken !== activeToken) {
            activeToken = autoToken;
            res = await checkVoiceBridgeHealth(effectivePort, activeToken).catch(() => res);
            if (cancelled) return;
          }
        }
        setHealth(res);
        setDownloadProgress(res.model_download ?? null);
        if (res.update_server_url) {
          setServerUrlDraft(res.update_server_url);
        }
        if (res.state !== 'protected') {
          if (res.wake_word) setWakeWordDraft(res.wake_word);
          setWakeEnabledDraft(Boolean(res.wake_word_enabled));
        }
        setCheckError(null);
        const devs = await getVoiceBridgeDevices(effectivePort, activeToken).catch(
          () => EMPTY_DEVICES,
        );
        if (!cancelled) {
          setDevices(devs);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setHealth(null);
        setDownloadProgress(null);
        setDevices(EMPTY_DEVICES);
        setCheckError(
          `127.0.0.1:${effectivePort} portida agent topilmadi. Avval applications-agent.exe ni ishga tushiring.`,
        );
      });

    return () => {
      cancelled = true;
    };
  }, [effectivePort, authToken, isAuthenticated, userId, userRole, isRoot]);

  const isConnected = Boolean(health);
  const currentBridgeLang = health?.active_lang;
  const shouldPollProgress = isConnected && isModelDownloadActive(downloadProgress);

  useEffect(() => {
    if (!shouldPollProgress) return;
    let cancelled = false;

    const pollOnce = () => {
      void getVoiceBridgeModelStatus(effectivePort, authToken)
        .then((progress) => {
          if (cancelled) return;
          setDownloadProgress(progress);
          if (
            progress.state === 'done' ||
            progress.state === 'idle' ||
            progress.state === 'error'
          ) {
            void handleCheckConnection(true);
          }
        })
        .catch(() => undefined);
    };

    pollOnce();
    const timer = window.setInterval(pollOnce, 500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [shouldPollProgress, effectivePort, authToken, handleCheckConnection]);

  useEffect(() => {
    if (!isConnected || currentBridgeLang === effectiveLang) return;
    void updateVoiceBridgeConfig(effectivePort, { active_lang: effectiveLang }, authToken).catch(
      () => undefined,
    );
  }, [isConnected, currentBridgeLang, effectivePort, effectiveLang, authToken]);

  const handleDeviceChange = async (deviceName: string) => {
    const nextDevice = deviceName || null;
    try {
      await updateVoiceBridgeConfig(effectivePort, { device_name: nextDevice }, authToken);
      setHealth((prev) => (prev ? { ...prev, device: nextDevice } : prev));
      toast.success(`Mikrofon tanlandi: ${nextDevice || 'Standart'}`);
    } catch {
      toast.error('Mikrofon sozlamasini saqlab bo‘lmadi');
    }
  };

  const handleSaveWakeSettings = async (
    nextEnabled: boolean = wakeEnabledDraft,
    nextWord: string = wakeWordDraft,
  ) => {
    const cleaned = nextWord.trim();
    if (!cleaned) {
      toast.error('AI Agent ismini kiriting (masalan: Agent, Kiber, Jarvis)');
      return;
    }
    setSavingWake(true);
    try {
      await updateVoiceBridgeConfig(
        effectivePort,
        {
          wake_word: cleaned,
          wake_word_enabled: nextEnabled,
        },
        authToken,
      );
      setWakeWordDraft(cleaned);
      setWakeEnabledDraft(nextEnabled);
      setHealth((prev) =>
        prev
          ? {
              ...prev,
              wake_word: cleaned,
              wake_word_enabled: nextEnabled,
              wake_listening: nextEnabled,
            }
          : prev,
      );
      useAgentHudStore.getState().setConnected(true, cleaned);
      toast.success(
        nextEnabled
          ? `Ovozli uyg'otish yoqildi — endi “${cleaned.split(',')[0]?.trim()}” deb chaqirishingiz mumkin`
          : `AI Agent ismi saqlandi (“${cleaned}”), fon tinglash o'chirildi`,
      );
    } catch {
      toast.error("Agent ismi va ovozli uyg'otish sozlamasini saqlab bo'lmadi");
    } finally {
      setSavingWake(false);
    }
  };

  const handleSaveUpdateServer = () => {
    openDesktopAgentAdmin(effectivePort, 'Kuzatiladigan server manzilini o‘zgartirish');
  };

  const handleApplyUpdate = () => {
    openDesktopAgentAdmin(effectivePort, 'Agentni yangilash');
  };

  const handleInstallModels = (ids: string[]) => {
    openDesktopAgentAdmin(effectivePort, `Lokal AI modellarni o‘rnatish (${ids.join(', ')})`);
  };

  const handleDeleteModel = (modelId: string) => {
    openDesktopAgentAdmin(effectivePort, `"${modelId}" modelini o‘chirish`);
  };

  const targetLatestVersion =
    health?.latest_version && compareSemver(extension.version, health.latest_version) > 0
      ? health.latest_version
      : extension.version;
  const hasNewerVersion =
    Boolean(health) &&
    (Boolean(health?.update_available) ||
      (health ? compareSemver(health.version, targetLatestVersion) > 0 : false));

  const models = health?.models ?? EMPTY_MODELS;
  const isDownloading = isModelDownloadActive(downloadProgress);
  const isProtected = health?.state === 'protected';
  const voiceReady = health ? !isProtected && health.voice_ready !== false : false;

  return (
    <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {health ? (
            <Badge className="gap-1.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Lokal agent ulangan (v{health.version})
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1.5 text-amber-500 border-amber-500/40">
              <WifiOff className="h-3.5 w-3.5" />
              Lokal agent ishga tushmagan
            </Badge>
          )}
          {health && isProtected && (
            <Badge
              variant="outline"
              className="gap-1 border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400"
            >
              <AlertTriangle className="h-3 w-3" />
              Token talab qilinadi
            </Badge>
          )}
          {health && !isProtected && !voiceReady && !isDownloading && (
            <Badge
              variant="outline"
              className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
            >
              <AlertTriangle className="h-3 w-3" />
              Ovoz modellari yuklanmagan
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleCheckConnection(false)}
            disabled={checking}
            className="gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            Tekshirish
          </Button>

          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs">
            <a
              href={getVoiceBridgeDesktopAppUrl(effectivePort)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Lokal agent
            </a>
          </Button>
        </div>
      </div>

      {hasNewerVersion && health && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-300 font-medium">
            <ArrowUpCircle className="h-4 w-4 shrink-0" />
            <span>
              Yangi versiya mavjud (v{targetLatestVersion}) — sizda v{health.version}.
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={handleApplyUpdate}
            className="h-7 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" />
            Lokal agentda yangilash
          </Button>
        </div>
      )}

      {health && isProtected && (
        <div className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-2 text-xs text-sky-700 dark:text-sky-200">
          Desktop Agent xavfsizlik tokeni bilan himoyalangan. Ovoz va lokal AI modellari ulanganini
          ko&apos;rish hamda boshqarish uchun quyidagi <strong>Agent Auth Token</strong> maydoniga
          Desktop Agent sozlamalaridagi tokenni kiriting.
        </div>
      )}

      {checkError && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-200">
          {checkError}
        </div>
      )}

      {/* On-demand AI Model Manager */}
      {health && models.length > 0 && (
        <div className="space-y-2.5 rounded-lg border border-border/60 bg-background/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold text-foreground">Lokal AI modellar</span>
              {voiceReady ? (
                <Badge
                  variant="outline"
                  className="text-[10px] border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                >
                  Tayyor
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                >
                  Yuklab olish kerak
                </Badge>
              )}
            </div>

            {!voiceReady && (
              <Button
                type="button"
                size="sm"
                disabled={isDownloading}
                onClick={() => handleInstallModels(['uz'])}
                className="h-7 gap-1.5 text-xs cursor-pointer"
              >
                {isDownloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isDownloading ? 'Yuklanmoqda...' : "Lokal agentda o'rnatish (~35 MB)"}
              </Button>
            )}
          </div>

          {health.models_dir && (
            <p className="text-[11px] text-muted-foreground break-all">
              Papka: <code className="text-foreground/80">{health.models_dir}</code>
            </p>
          )}

          {isDownloading && downloadProgress && (
            <div className="space-y-1.5 rounded-md border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2 text-sky-700 dark:text-sky-300 font-medium">
                <span className="truncate">
                  {downloadProgress.state === 'verifying'
                    ? `Tekshirilmoqda (SHA-256): ${downloadProgress.model_name ?? downloadProgress.model_id ?? ''}`
                    : `Yuklanmoqda: ${downloadProgress.model_name ?? downloadProgress.model_id ?? 'model'}`}
                </span>
                <span className="shrink-0 tabular-nums">{downloadProgress.percent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-500/20">
                <div
                  className="h-full rounded-full bg-sky-500 transition-[width] duration-200"
                  style={{ width: `${Math.min(100, Math.max(2, downloadProgress.percent))}%` }}
                />
              </div>
              {downloadProgress.downloaded_bytes > 0 && (
                <div className="text-[11px] text-sky-700/80 dark:text-sky-300/80 tabular-nums">
                  {formatBytes(downloadProgress.downloaded_bytes)}
                  {downloadProgress.total_bytes
                    ? ` / ${formatBytes(downloadProgress.total_bytes)}`
                    : ''}
                </div>
              )}
            </div>
          )}

          {downloadProgress?.state === 'error' && downloadProgress.message && !isDownloading && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
              {downloadProgress.message}
            </div>
          )}

          <div className="divide-y divide-border/50 rounded-md border border-border/50 bg-background/60">
            {models.map((model) => {
              const isInstalled =
                model.installed !== undefined ? model.installed : model.source !== 'remote';
              const isEmbedded = model.source === 'embedded';
              const sizeDisplay = formatBytes(model.local_size_bytes ?? model.size_bytes);

              return (
                <div
                  key={model.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-foreground">{model.name || model.id}</span>
                      <Badge variant="outline" className="text-[10px] font-normal">
                        {getModelKindLabel(model.kind)}
                      </Badge>
                      {isInstalled ? (
                        <Badge className="text-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                          {isEmbedded ? 'Ichki' : "O'rnatilgan"}
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px]">
                          Yuklanmagan
                        </Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      <code>{model.id}</code> • {sizeDisplay}
                      {model.langs.length > 0 ? ` • ${model.langs.join(', ')}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isInstalled ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isDownloading}
                        onClick={() => handleInstallModels([model.id])}
                        className="h-7 gap-1 px-2.5 text-[11px] cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        Agentda yuklash
                      </Button>
                    ) : !isEmbedded ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isDownloading}
                        title="Modelni lokal agent oynasidan o'chirish"
                        aria-label={`${model.id} modelini o'chirish`}
                        onClick={() => handleDeleteModel(model.id)}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* AI Agent Name & Hands-Free Wake Word Settings */}
      {health && !isProtected && (
        <div className="space-y-3 border border-primary/25 bg-primary/5 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Mic className="h-4 w-4 text-primary" />
                <span className="text-xs font-semibold text-foreground">
                  AI Agent ismi va ovozli uyg&apos;otish
                </span>
                <Badge
                  variant="outline"
                  className={
                    wakeEnabledDraft
                      ? 'text-[10px] border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'text-[10px]'
                  }
                >
                  {wakeEnabledDraft ? 'Faol — eshitmoqda' : "O'chiq"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Yoqilganda agent ismini aytishingiz bilan (masalan, “
                {wakeWordDraft.split(',')[0]?.trim() || 'Agent'}”) avtomatik yonib eshitadi.
              </p>
            </div>

            <Button
              type="button"
              size="sm"
              variant={wakeEnabledDraft ? 'default' : 'outline'}
              disabled={savingWake}
              onClick={() => void handleSaveWakeSettings(!wakeEnabledDraft, wakeWordDraft)}
              className="h-7 px-3 text-xs cursor-pointer"
            >
              {savingWake && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
              {wakeEnabledDraft ? "O'chirish" : 'Yoqish'}
            </Button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Input
                id="vb-wake-word"
                data-voice-ignore="true"
                value={wakeWordDraft}
                onChange={(e) => setWakeWordDraft(e.target.value)}
                maxLength={80}
                placeholder="Masalan: Kiber yoki Agent, Jarvis"
                className="h-8 text-xs bg-background"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={savingWake || !wakeWordDraft.trim()}
                onClick={() => void handleSaveWakeSettings(wakeEnabledDraft, wakeWordDraft)}
                className="h-8 gap-1.5 text-xs shrink-0 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Saqlash
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground mr-1">Tezkor tanlash:</span>
              {WAKE_WORD_PRESETS.map((preset) => {
                const isSelected = wakeWordDraft
                  .split(',')
                  .some((part) => part.trim().toLowerCase() === preset.toLowerCase());
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={savingWake}
                    onClick={() => {
                      setWakeWordDraft(preset);
                      void handleSaveWakeSettings(true, preset);
                    }}
                    className={`px-2 py-0.5 text-[11px] border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground font-medium'
                        : 'border-border bg-background text-foreground hover:border-primary/50 hover:bg-primary/10'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="vb-device" className="text-xs font-medium text-muted-foreground">
          Mikrofon qurilmasi (faqat shu kompyuter uchun)
        </label>
        <select
          id="vb-device"
          value={health?.device ?? ''}
          disabled={!health}
          onChange={(e) => void handleDeviceChange(e.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
        >
          <option value="">
            {health ? 'Standart tizim mikrofoni' : 'Avval ulanishni tekshiring'}
          </option>
          {devices.map((dev) => (
            <option key={dev.name} value={dev.name}>
              {dev.is_default ? `${dev.name} (Standart)` : dev.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="vb-update-server" className="text-xs font-medium text-muted-foreground">
            Kuzatiladigan server (Yangilanish va modellar manzili)
          </label>
          <div className="flex gap-2">
            <Input
              id="vb-update-server"
              data-voice-ignore="true"
              readOnly
              disabled={!health}
              value={serverUrlDraft}
              placeholder="http://10.106.0.132:83"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!health}
              onClick={handleSaveUpdateServer}
              className="cursor-pointer"
            >
              Agentda o‘zgartirish
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="vb-token" className="text-xs font-medium text-muted-foreground">
            Agent Auth Token (faqat shu brauzerda saqlanadi)
          </label>
          <Input
            id="vb-token"
            data-voice-ignore="true"
            type="password"
            value={authToken}
            onChange={(e) => setExtensionSecret(extension.code, 'auth_token', e.target.value)}
            placeholder="Desktop Agent tokenini kiriting"
          />
        </div>
      </div>
    </div>
  );
});
