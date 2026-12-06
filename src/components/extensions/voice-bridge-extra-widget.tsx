import {
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { MyExtensionItem } from '@/lib/api/extensions';
import {
  applyVoiceBridgeUpdate,
  type AudioDeviceInfo,
  checkVoiceBridgeHealth,
  compareSemver,
  deleteVoiceBridgeModel,
  formatBytes,
  getVoiceBridgeBaseUrl,
  getVoiceBridgeDevices,
  getVoiceBridgeModelStatus,
  installVoiceBridgeModels,
  type ModelDownloadProgress,
  updateVoiceBridgeConfig,
  type VoiceBridgeHealth,
  type VoiceBridgeModelInfo,
} from '@/lib/voice-bridge';
import { DEFAULT_VOICE_BRIDGE_PORT, EMPTY_EXTENSION_ENTRY, useExtensionsStore } from '@/store';

const EMPTY_DEVICES: AudioDeviceInfo[] = [];
const EMPTY_MODELS: VoiceBridgeModelInfo[] = [];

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

/**
 * Lightweight inline status badge + 1-click update pill shown on the compact extension card.
 */
export const VoiceBridgeCardBadge = memo(function VoiceBridgeCardBadge({
  extension,
}: ExtensionExtraWidgetProps) {
  const entry = useExtensionsStore((s) => s.entries[extension.code] ?? EMPTY_EXTENSION_ENTRY);
  const { port } = getEffectiveVoiceParams(extension);
  const authToken = entry.localSecrets.auth_token ?? '';

  const [health, setHealth] = useState<VoiceBridgeHealth | null>(null);
  const [probed, setProbed] = useState(false);
  const [updating, setUpdating] = useState(false);

  const probe = useCallback(async () => {
    try {
      const res = await checkVoiceBridgeHealth(port, authToken);
      setHealth(res);
    } catch {
      setHealth(null);
    } finally {
      setProbed(true);
    }
  }, [port, authToken]);

  useEffect(() => {
    if (!extension.is_enabled) {
      setHealth(null);
      setProbed(false);
      return;
    }
    let cancelled = false;
    void checkVoiceBridgeHealth(port, authToken)
      .then((res) => {
        if (!cancelled) {
          setHealth(res);
          setProbed(true);
        }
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
  }, [extension.is_enabled, port, authToken]);

  const retryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, []);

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
  const modelsMissing = Boolean(health) && health?.voice_ready === false && !isDownloadingModel;

  const handleUpdate = async () => {
    setUpdating(true);
    try {
      const res = await applyVoiceBridgeUpdate(port, authToken);
      toast.success(`Yangi versiya (v${res.version}) yuklandi — qayta ishga tushmoqda...`);
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        void probe();
      }, 3000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Yangilashda xatolik yuz berdi');
    } finally {
      setUpdating(false);
    }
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
          disabled={updating}
          onClick={() => void handleUpdate()}
          className="h-6 gap-1 px-2 text-[11px] bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
        >
          <ArrowUpCircle className="h-3 w-3" />
          {updating ? 'Yangilanmoqda...' : `Yangilash (v${targetLatestVersion})`}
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
  const entry = useExtensionsStore((s) => s.entries[extension.code] ?? EMPTY_EXTENSION_ENTRY);
  const setExtensionSecret = useExtensionsStore((s) => s.setExtensionSecret);

  const { port: effectivePort, lang: effectiveLang } = getEffectiveVoiceParams(extension);
  const authToken = entry.localSecrets.auth_token ?? '';

  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [installingModelIds, setInstallingModelIds] = useState<string[] | null>(null);
  const [deletingModelId, setDeletingModelId] = useState<string | null>(null);
  const [health, setHealth] = useState<VoiceBridgeHealth | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<ModelDownloadProgress | null>(null);
  const [devices, setDevices] = useState<AudioDeviceInfo[]>(EMPTY_DEVICES);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [serverUrlDraft, setServerUrlDraft] = useState('');
  const reconnectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };
  }, []);

  const handleCheckConnection = useCallback(
    async (silent = false) => {
      setChecking(true);
      setCheckError(null);
      try {
        const res = await checkVoiceBridgeHealth(effectivePort, authToken);
        setHealth(res);
        setDownloadProgress(res.model_download ?? null);
        if (res.update_server_url) {
          setServerUrlDraft(res.update_server_url);
        }
        const devs = await getVoiceBridgeDevices(effectivePort, authToken).catch(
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
    [effectivePort, authToken],
  );

  useEffect(() => {
    let cancelled = false;
    void checkVoiceBridgeHealth(effectivePort, authToken)
      .then(async (res) => {
        if (cancelled) return;
        setHealth(res);
        setDownloadProgress(res.model_download ?? null);
        if (res.update_server_url) {
          setServerUrlDraft(res.update_server_url);
        }
        setCheckError(null);
        const devs = await getVoiceBridgeDevices(effectivePort, authToken).catch(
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
  }, [effectivePort, authToken]);

  const isConnected = Boolean(health);
  const currentBridgeLang = health?.active_lang;
  const shouldPollProgress =
    isConnected && (installingModelIds !== null || isModelDownloadActive(downloadProgress));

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
            if (installingModelIds === null) {
              void handleCheckConnection(true);
            }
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
  }, [shouldPollProgress, effectivePort, authToken, installingModelIds, handleCheckConnection]);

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

  const handleSaveUpdateServer = async () => {
    const trimmed = serverUrlDraft.trim();
    if (!trimmed) {
      toast.error('Server manzilini kiriting');
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        toast.error('Server manzili faqat http:// yoki https:// bilan boshlanishi kerak');
        return;
      }
    } catch {
      toast.error('Server manzili noto‘g‘ri URL formatida');
      return;
    }
    try {
      await updateVoiceBridgeConfig(effectivePort, { update_server_url: trimmed }, authToken);
      toast.success(`Kuzatiladigan server saqlandi: ${trimmed}`);
      await handleCheckConnection(true);
    } catch {
      toast.error('Server manzilini lokal agentga saqlab bo‘lmadi');
    }
  };

  const handleApplyUpdate = async () => {
    setUpdating(true);
    try {
      const res = await applyVoiceBridgeUpdate(effectivePort, authToken);
      toast.success(`Yangi versiya (v${res.version}) yuklandi — agent qayta ishga tushmoqda...`);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        void handleCheckConnection(true);
      }, 3000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Yangilashda xatolik yuz berdi');
    } finally {
      setUpdating(false);
    }
  };

  const handleInstallModels = async (ids: string[]) => {
    setInstallingModelIds(ids);
    setDownloadProgress({
      state: 'downloading',
      model_id: ids[0] ?? null,
      model_name: null,
      downloaded_bytes: 0,
      total_bytes: null,
      percent: 0,
      message: 'Yuklab olish boshlanmoqda...',
    });
    try {
      const res = await installVoiceBridgeModels(effectivePort, ids, authToken);
      setHealth((prev) =>
        prev
          ? {
              ...prev,
              voice_ready: res.voice_ready,
              models: res.models,
            }
          : prev,
      );
      setDownloadProgress({
        state: 'done',
        model_id: ids[ids.length - 1] ?? null,
        model_name: null,
        downloaded_bytes: 0,
        total_bytes: null,
        percent: 100,
        message: "Modellar muvaffaqiyatli o'rnatildi",
      });
      toast.success(`Modellar yuklandi (${res.installed.join(', ')})`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Modellarni yuklab olishda xatolik';
      setDownloadProgress({
        state: 'error',
        model_id: ids[0] ?? null,
        model_name: null,
        downloaded_bytes: 0,
        total_bytes: null,
        percent: 0,
        message,
      });
      toast.error(message);
    } finally {
      setInstallingModelIds(null);
    }
  };

  const handleDeleteModel = async (modelId: string) => {
    setDeletingModelId(modelId);
    try {
      const res = await deleteVoiceBridgeModel(effectivePort, modelId, authToken);
      setHealth((prev) =>
        prev
          ? {
              ...prev,
              voice_ready: res.voice_ready,
              models: res.models,
            }
          : prev,
      );
      toast.success(`"${modelId}" modeli diskdan o'chirildi`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Modelni o'chirib bo'lmadi");
    } finally {
      setDeletingModelId(null);
    }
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
  const isDownloading = installingModelIds !== null || isModelDownloadActive(downloadProgress);
  const voiceReady = health ? health.voice_ready !== false : false;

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
          {health && !voiceReady && !isDownloading && (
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
              href={`${getVoiceBridgeBaseUrl(effectivePort)}/test`}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Lokal sinov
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
            disabled={updating}
            onClick={() => void handleApplyUpdate()}
            className="h-7 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" />
            {updating ? 'Yangilanmoqda...' : 'Yangilash'}
          </Button>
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
                onClick={() => void handleInstallModels(['uz'])}
                className="h-7 gap-1.5 text-xs cursor-pointer"
              >
                {isDownloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isDownloading ? 'Yuklanmoqda...' : "O'zbek tilini o'rnatish (~35 MB)"}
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
              const isBusyThis =
                (installingModelIds?.includes(model.id) ?? false) || deletingModelId === model.id;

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
                        disabled={isDownloading || deletingModelId !== null}
                        onClick={() => void handleInstallModels([model.id])}
                        className="h-7 gap-1 px-2.5 text-[11px] cursor-pointer"
                      >
                        {isBusyThis ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        Yuklab olish
                      </Button>
                    ) : !isEmbedded ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isDownloading || deletingModelId !== null}
                        title="Modelni diskdan o'chirish"
                        aria-label={`${model.id} modelini o'chirish`}
                        onClick={() => void handleDeleteModel(model.id)}
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive cursor-pointer"
                      >
                        {deletingModelId === model.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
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
              disabled={!health}
              value={serverUrlDraft}
              onChange={(e) => setServerUrlDraft(e.target.value)}
              placeholder="http://10.106.0.132:83"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!health}
              onClick={() => void handleSaveUpdateServer()}
              className="cursor-pointer"
            >
              Saqlash
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="vb-token" className="text-xs font-medium text-muted-foreground">
            Ixtiyoriy Auth Token (faqat shu brauzerda)
          </label>
          <Input
            id="vb-token"
            data-voice-ignore="true"
            type="password"
            value={authToken}
            onChange={(e) => setExtensionSecret(extension.code, 'auth_token', e.target.value)}
            placeholder="Bo'sh qoldirish mumkin"
          />
        </div>
      </div>
    </div>
  );
});
