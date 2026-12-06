import { ArrowUpCircle, CheckCircle2, ExternalLink, RefreshCw, WifiOff } from 'lucide-react';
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
  getVoiceBridgeBaseUrl,
  getVoiceBridgeDevices,
  updateVoiceBridgeConfig,
  type VoiceBridgeHealth,
} from '@/lib/voice-bridge';
import { DEFAULT_VOICE_BRIDGE_PORT, EMPTY_EXTENSION_ENTRY, useExtensionsStore } from '@/store';

const EMPTY_DEVICES: AudioDeviceInfo[] = [];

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
 * Full local bridge controls rendered inside the Edit Settings dialog.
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
  const [health, setHealth] = useState<VoiceBridgeHealth | null>(null);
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
        if (res.update_server_url) {
          setServerUrlDraft(res.update_server_url);
        }
        const devs = await getVoiceBridgeDevices(effectivePort, authToken).catch(
          () => EMPTY_DEVICES,
        );
        setDevices(devs);
        if (!silent) {
          toast.success(`Local Voice Bridge ulandi (v${res.version})`);
        }
      } catch {
        setHealth(null);
        setDevices(EMPTY_DEVICES);
        setCheckError(
          `127.0.0.1:${effectivePort} portida dastur topilmadi. Avval .exe ni ishga tushiring.`,
        );
        if (!silent) {
          toast.error('Local Voice Bridge ishga tushmagan');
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
        setDevices(EMPTY_DEVICES);
        setCheckError(
          `127.0.0.1:${effectivePort} portida dastur topilmadi. Avval .exe ni ishga tushiring.`,
        );
      });

    return () => {
      cancelled = true;
    };
  }, [effectivePort, authToken]);

  const isConnected = Boolean(health);
  const currentBridgeLang = health?.active_lang;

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
      toast.error('Server manzilini lokal dasturga saqlab bo‘lmadi');
    }
  };

  const handleApplyUpdate = async () => {
    setUpdating(true);
    try {
      const res = await applyVoiceBridgeUpdate(effectivePort, authToken);
      toast.success(`Yangi versiya (v${res.version}) yuklandi — dastur qayta ishga tushmoqda...`);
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

  const targetLatestVersion =
    health?.latest_version && compareSemver(extension.version, health.latest_version) > 0
      ? health.latest_version
      : extension.version;
  const hasNewerVersion =
    Boolean(health) &&
    (Boolean(health?.update_available) ||
      (health ? compareSemver(health.version, targetLatestVersion) > 0 : false));

  return (
    <div className="space-y-4 rounded-xl border border-border/60 bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {health ? (
            <Badge className="gap-1.5 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Lokal servis ulangan (v{health.version})
            </Badge>
          ) : (
            <Badge variant="outline" className="gap-1.5 text-amber-500 border-amber-500/40">
              <WifiOff className="h-3.5 w-3.5" />
              Lokal servis ishga tushmagan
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
            Kuzatiladigan server (Yangilanish manzili)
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
