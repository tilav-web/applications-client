import {
  CheckCircle2,
  ExternalLink,
  Keyboard,
  RefreshCw,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react';
import { memo, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { MyExtensionItem } from '@/lib/api/extensions';
import {
  type AudioDeviceInfo,
  checkVoiceBridgeHealth,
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

export const VoiceBridgeExtraWidget = memo(function VoiceBridgeExtraWidget({
  extension,
}: ExtensionExtraWidgetProps) {
  const entry = useExtensionsStore((s) => s.entries[extension.code] ?? EMPTY_EXTENSION_ENTRY);
  const setExtensionSecret = useExtensionsStore((s) => s.setExtensionSecret);

  const effectivePort =
    typeof extension.effective_config?.port === 'number'
      ? extension.effective_config.port
      : DEFAULT_VOICE_BRIDGE_PORT;
  const effectiveLang =
    typeof extension.effective_config?.lang === 'string'
      ? extension.effective_config.lang
      : 'uz-Latn';
  const authToken = entry.localSecrets.auth_token ?? '';

  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<VoiceBridgeHealth | null>(null);
  const [devices, setDevices] = useState<AudioDeviceInfo[]>(EMPTY_DEVICES);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [showToken, setShowToken] = useState(false);

  const handleCheckConnection = useCallback(
    async (silent = false) => {
      setChecking(true);
      setCheckError(null);
      try {
        const res = await checkVoiceBridgeHealth(effectivePort, authToken);
        setHealth(res);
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

  // Only probe localhost automatically when this extension is enabled
  useEffect(() => {
    if (!extension.is_enabled) {
      setHealth(null);
      setDevices(EMPTY_DEVICES);
      setCheckError(null);
      return;
    }
    let cancelled = false;

    void checkVoiceBridgeHealth(effectivePort, authToken)
      .then(async (res) => {
        if (cancelled) return;
        setHealth(res);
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
  }, [extension.is_enabled, effectivePort, authToken]);

  // Sync language change to running local bridge when connected
  useEffect(() => {
    if (!health) return;
    void updateVoiceBridgeConfig(effectivePort, { active_lang: effectiveLang }, authToken).catch(
      () => undefined,
    );
  }, [health, effectivePort, effectiveLang, authToken]);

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

  return (
    <div className="space-y-4 border-t border-border/50 pt-4">
      <div className="flex flex-wrap items-center gap-2.5">
        {health ? (
          <Badge className="gap-1.5 bg-emerald-500/15 text-emerald-500 border-emerald-500/30">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Lokal servis ulangan (v{health.version})
          </Badge>
        ) : extension.is_enabled ? (
          <Badge variant="outline" className="gap-1.5 text-amber-500 border-amber-500/40">
            <WifiOff className="h-3.5 w-3.5" />
            Lokal servis ishga tushmagan
          </Badge>
        ) : null}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void handleCheckConnection(false)}
          disabled={checking}
          className="gap-2 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
          Ulanishni tekshirish
        </Button>

        <Button asChild variant="ghost" size="sm" className="gap-1.5 text-xs">
          <a href={`${getVoiceBridgeBaseUrl(effectivePort)}/test`} target="_blank" rel="noreferrer">
            <ExternalLink className="h-3.5 w-3.5" />
            Lokal sinov sahifasi
          </a>
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowToken((v) => !v)}
          className="ml-auto gap-1.5 text-xs text-muted-foreground cursor-pointer"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Lokal token
        </Button>
      </div>

      {checkError && extension.is_enabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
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

      {showToken && (
        <div className="rounded-xl border border-border/60 bg-muted/30 p-3.5 space-y-1.5">
          <label htmlFor="vb-token" className="text-xs font-medium text-muted-foreground">
            Ixtiyoriy Auth Token (faqat shu brauzerda saqlanadi, serverga yuborilmaydi)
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
      )}

      <div className="rounded-xl border border-border/60 bg-muted/30 p-3.5 text-xs text-muted-foreground space-y-2">
        <div className="flex items-center gap-2 font-semibold text-foreground">
          <Keyboard className="h-3.5 w-3.5 text-primary" />
          <span>Qanday ishlatiladi?</span>
        </div>
        <ol className="list-decimal pl-4 space-y-1">
          <li>
            Yuqoridagi yuklab olish tugmasi orqali <code>local-voice-bridge.exe</code> ni
            kompyuteringizda ishga tushiring (soat yonida ko&apos;k mikrofon belgisi chiqadi).
          </li>
          <li>
            Ushbu kartada <strong>Yoqish</strong> tugmasini bosing.
          </li>
          <li>
            Istalgan sahifadagi <strong>Fabula</strong>, izoh yoki matn maydoniga kursor
            qo&apos;ying — pastki o&apos;ng burchakda mikrofon tugmasi chiqadi (yoki{' '}
            <kbd className="rounded border px-1 py-0.5 font-mono text-[11px]">Alt</kbd> +{' '}
            <kbd className="rounded border px-1 py-0.5 font-mono text-[11px]">V</kbd> bosing).
          </li>
        </ol>
      </div>
    </div>
  );
});
