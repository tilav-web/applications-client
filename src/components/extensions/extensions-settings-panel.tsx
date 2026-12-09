import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  Mic,
  Pencil,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { type FormEvent, lazy, memo, Suspense, useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';

const AgentLearningQueueCard = lazy(() =>
  import('@/components/extensions/agent-learning-queue-card').then((m) => ({
    default: m.AgentLearningQueueCard,
  })),
);

import {
  VoiceBridgeCardBadge,
  VoiceBridgeExtraWidget,
} from '@/components/extensions/voice-bridge-extra-widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  type AdminExtensionItem,
  type ExtensionConfigField,
  type ExtensionConfigOption,
  extensionsApi,
  type MyExtensionItem,
  type PublicExtensionModelAsset,
} from '@/lib/api/extensions';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { formatBytes } from '@/lib/voice-bridge';
import { useAuthStore } from '@/store';
import type { UserRole } from '@/types/auth';

const AGENT_EXTENSION_CODE = 'local_voice_bridge';

const EMPTY_MY_EXTENSIONS: MyExtensionItem[] = [];
const EMPTY_ADMIN_EXTENSIONS: AdminExtensionItem[] = [];
const EMPTY_SCHEMA: ExtensionConfigField[] = [];
const EMPTY_OPTIONS: ExtensionConfigOption[] = [];
const EMPTY_MODELS: PublicExtensionModelAsset[] = [];

const ROLE_OPTIONS: ReadonlyArray<{ value: UserRole; label: string }> = [
  { value: 'SUPER_ADMIN', label: 'Super Admin' },
  { value: 'BOSS', label: 'Rahbar (BOSS)' },
  { value: 'STAFF', label: 'Xodim (STAFF)' },
  { value: 'DISTRICT_OFFICER', label: 'Tuman xodimi' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'INSPECTOR', label: 'Inspektor' },
  { value: 'OPERATOR', label: 'Operator' },
  { value: 'USER', label: 'Foydalanuvchi' },
];

const MODEL_KIND_META: Record<
  PublicExtensionModelAsset['kind'],
  { label: string; group: 'voice' | 'llm' }
> = {
  vad: { label: 'Nutq detektori', group: 'voice' },
  punct: { label: 'Tinish belgilari', group: 'voice' },
  asr: { label: 'Ovoz modeli', group: 'voice' },
  llm_runtime: { label: 'AI dvigatel', group: 'llm' },
  llm: { label: 'Lokal LLM', group: 'llm' },
};

function isSafeDownloadUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function summarizeConfig(myExt: MyExtensionItem | null): string | null {
  if (!myExt) return null;
  const schema = myExt.config_schema ?? EMPTY_SCHEMA;
  const parts: string[] = [];
  for (const field of schema.slice(0, 3)) {
    const val = myExt.effective_config?.[field.key];
    if (val === undefined || val === null || val === '') continue;
    if (field.type === 'select') {
      const optLabel = field.options?.find((o) => o.value === val)?.label ?? String(val);
      parts.push(optLabel);
    } else if (field.type === 'boolean') {
      parts.push(`${field.label}: ${val ? 'Ha' : "Yo'q"}`);
    } else {
      parts.push(`${field.label}: ${String(val)}`);
    }
  }
  return parts.length > 0 ? parts.join(' • ') : null;
}

interface ConfigFieldsProps {
  extension: MyExtensionItem;
  disabled: boolean;
  onSaveConfig: (code: string, patch: Record<string, unknown>) => Promise<void>;
}

const AgentDynamicConfigFields = memo(function AgentDynamicConfigFields({
  extension,
  disabled,
  onSaveConfig,
}: ConfigFieldsProps) {
  const schema = extension.config_schema ?? EMPTY_SCHEMA;
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});

  if (schema.length === 0) return null;

  const handleNumberOrStringSave = async (field: ExtensionConfigField) => {
    const raw =
      draftValues[field.key] ??
      (extension.effective_config?.[field.key] !== undefined
        ? String(extension.effective_config[field.key])
        : '');

    if (field.type === 'number') {
      const parsed = Number.parseInt(raw, 10);
      if (!Number.isFinite(parsed)) {
        toast.error(`${field.label}: raqam kiriting`);
        return;
      }
      if (field.min !== undefined && parsed < field.min) {
        toast.error(`${field.label}: kamida ${field.min} bo'lishi kerak`);
        return;
      }
      if (field.max !== undefined && parsed > field.max) {
        toast.error(`${field.label}: ko'pi bilan ${field.max} bo'lishi kerak`);
        return;
      }
      await onSaveConfig(extension.code, { [field.key]: parsed });
      return;
    }

    await onSaveConfig(extension.code, { [field.key]: raw.trim() });
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {schema.map((field) => {
        const currentValue = extension.effective_config?.[field.key];

        if (field.type === 'select') {
          const options = field.options ?? EMPTY_OPTIONS;
          return (
            <div key={field.key} className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground block">
                {field.label}
              </label>
              <select
                value={typeof currentValue === 'string' ? currentValue : (options[0]?.value ?? '')}
                disabled={disabled}
                onChange={(e) => void onSaveConfig(extension.code, { [field.key]: e.target.value })}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                {options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          );
        }

        if (field.type === 'boolean') {
          const checked = Boolean(currentValue);
          return (
            <div
              key={field.key}
              className="flex items-center justify-between gap-2 rounded-md border border-border/70 px-3 py-2"
            >
              <span className="text-xs font-medium">{field.label}</span>
              <Button
                type="button"
                size="sm"
                variant={checked ? 'default' : 'outline'}
                disabled={disabled}
                onClick={() => void onSaveConfig(extension.code, { [field.key]: !checked })}
                className="h-7 px-2.5 text-xs"
              >
                {checked ? 'Yoqilgan' : "O'chirilgan"}
              </Button>
            </div>
          );
        }

        const displayVal =
          draftValues[field.key] ??
          (currentValue !== undefined && currentValue !== null ? String(currentValue) : '');

        return (
          <div key={field.key} className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground block">
              {field.label}
            </label>
            <div className="flex gap-1.5">
              <Input
                type={field.type === 'number' ? 'number' : 'text'}
                min={field.min}
                max={field.max}
                placeholder={field.placeholder}
                value={displayVal}
                disabled={disabled}
                onChange={(e) =>
                  setDraftValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
                className="h-9 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() => void handleNumberOrStringSave(field)}
                className="h-9 px-2.5 shrink-0"
              >
                <Check className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
});

const BackendModelRow = memo(function BackendModelRow({
  model,
}: {
  model: PublicExtensionModelAsset;
}) {
  const meta = MODEL_KIND_META[model.kind] ?? { label: 'Model', group: 'voice' };
  const safeUrl = isSafeDownloadUrl(model.download_url) ? model.download_url : null;
  const hasServerHash = Boolean(model.sha256);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-border/70 bg-background/80 px-3.5 py-2.5">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-foreground">{model.name}</span>
          <Badge variant="outline" className="text-[10px] h-4.5 px-1.5 font-normal">
            {meta.label}
          </Badge>
          {model.required && (
            <Badge className="text-[10px] h-4.5 px-1.5 bg-primary/15 text-primary border-primary/25">
              Majburiy
            </Badge>
          )}
          {hasServerHash && (
            <Badge
              variant="outline"
              className="text-[10px] h-4.5 px-1.5 gap-0.5 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
              title={`SHA-256: ${model.sha256}`}
            >
              <CheckCircle2 className="h-2.5 w-2.5" />
              Serverda tayyor
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <code className="text-[10px] bg-muted/70 px-1.5 py-0.5 rounded">{model.filename}</code>
          {model.size_bytes !== null && <span>{formatBytes(model.size_bytes)}</span>}
        </div>
      </div>

      {safeUrl && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          asChild
          className="h-8 gap-1.5 text-xs shrink-0 self-start sm:self-center"
        >
          <a href={safeUrl} download>
            <Download className="h-3.5 w-3.5" />
            Yuklab olish
          </a>
        </Button>
      )}
    </div>
  );
});

interface AdminReleaseEditorProps {
  item: AdminExtensionItem;
  saving: boolean;
  onSave: (dto: {
    version: string;
    download_url: string | null;
    is_globally_enabled: boolean;
    allowed_roles: UserRole[];
  }) => Promise<void>;
}

const AdminReleaseEditor = memo(function AdminReleaseEditor({
  item,
  saving,
  onSave,
}: AdminReleaseEditorProps) {
  const [version, setVersion] = useState(item.version);
  const [downloadUrl, setDownloadUrl] = useState(item.download_url ?? '');
  const [globallyEnabled, setGloballyEnabled] = useState(item.is_globally_enabled);
  const [allowedRoles, setAllowedRoles] = useState<UserRole[]>(item.allowed_roles);

  const toggleRole = (role: UserRole) => {
    setAllowedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (allowedRoles.length === 0) {
      toast.error('Kamida bitta rol tanlang');
      return;
    }
    await onSave({
      version: version.trim() || item.version,
      download_url: downloadUrl.trim() || null,
      is_globally_enabled: globallyEnabled,
      allowed_roles: allowedRoles,
    });
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 pt-3 border-t border-border">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span>Server relizi va ruxsatlar (Super Admin)</span>
        </div>
        <Button
          type="button"
          size="sm"
          variant={globallyEnabled ? 'default' : 'outline'}
          onClick={() => setGloballyEnabled((v) => !v)}
          className="h-7 px-2.5 text-[11px]"
        >
          {globallyEnabled ? 'Global: Faol' : 'Global: O‘chiq'}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Versiya</label>
          <Input
            value={version}
            onChange={(e) => setVersion(e.target.value)}
            placeholder="0.4.0"
            className="h-8 text-xs"
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <label className="text-[11px] font-medium text-muted-foreground">
            Yuklab olish manzili (.exe)
          </label>
          <Input
            value={downloadUrl}
            onChange={(e) => setDownloadUrl(e.target.value)}
            placeholder="/downloads/applications-agent.exe"
            className="h-8 text-xs"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-[11px] font-medium text-muted-foreground block">
          Ruxsat etilgan rollar ({allowedRoles.length}/{ROLE_OPTIONS.length})
        </label>
        <div className="flex flex-wrap gap-1.5">
          {ROLE_OPTIONS.map((opt) => {
            const active = allowedRoles.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleRole(opt.value)}
                className={cn(
                  'px-2 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-muted-foreground border-border hover:border-primary/40',
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={saving} className="h-8 text-xs gap-1.5">
          <Check className="h-3.5 w-3.5" />
          Reliz sozlamalarini saqlash
        </Button>
      </div>
    </form>
  );
});

export function ExtensionsSettingsPanel() {
  const queryClient = useQueryClient();
  const isSuperAdmin = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const myQuery = useQuery({
    queryKey: queryKeys.extensions.mine,
    queryFn: extensionsApi.getMine,
    staleTime: 5 * 60_000,
  });

  const releaseQuery = useQuery({
    queryKey: queryKeys.extensions.release(AGENT_EXTENSION_CODE),
    queryFn: () => extensionsApi.getPublicRelease(AGENT_EXTENSION_CODE),
    staleTime: 5 * 60_000,
  });

  const adminQuery = useQuery({
    queryKey: queryKeys.extensions.admin,
    queryFn: extensionsApi.getAdminAll,
    enabled: isSuperAdmin,
    staleTime: 5 * 60_000,
  });

  const invalidateAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.extensions.mine }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.extensions.release(AGENT_EXTENSION_CODE),
      }),
      isSuperAdmin
        ? queryClient.invalidateQueries({ queryKey: queryKeys.extensions.admin })
        : Promise.resolve(),
    ]);
  }, [queryClient, isSuperAdmin]);

  const updateMyMutation = useMutation({
    mutationFn: ({
      code,
      dto,
    }: {
      code: string;
      dto: { is_enabled?: boolean; user_config?: Record<string, unknown> };
    }) => extensionsApi.updateMine(code, dto),
    onSuccess: async () => {
      await invalidateAll();
      toast.success('Desktop Agent sozlamasi saqlandi');
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Sozlamani saqlashda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  const adminUpdateMutation = useMutation({
    mutationFn: (dto: {
      version: string;
      download_url: string | null;
      is_globally_enabled: boolean;
      allowed_roles: UserRole[];
    }) => extensionsApi.adminUpdate(AGENT_EXTENSION_CODE, dto),
    onSuccess: async () => {
      await invalidateAll();
      toast.success('Agent reliz sozlamalari yangilandi');
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Reliz sozlamalarini saqlashda xatolik';
      toast.error(msg);
    },
  });

  const myExtensions = myQuery.data ?? EMPTY_MY_EXTENSIONS;
  const adminExtensions = adminQuery.data ?? EMPTY_ADMIN_EXTENSIONS;

  const myAgent = useMemo(
    () => myExtensions.find((e) => e.code === AGENT_EXTENSION_CODE) ?? null,
    [myExtensions],
  );
  const adminAgent = useMemo(
    () => adminExtensions.find((e) => e.code === AGENT_EXTENSION_CODE) ?? null,
    [adminExtensions],
  );

  const release = releaseQuery.data ?? null;
  const rawModels = release?.models ?? EMPTY_MODELS;
  const models = useMemo(() => rawModels.filter((m) => Boolean(m.sha256)), [rawModels]);

  const voiceModels = useMemo(
    () => models.filter((m) => (MODEL_KIND_META[m.kind]?.group ?? 'voice') === 'voice'),
    [models],
  );
  const llmModels = useMemo(
    () => models.filter((m) => MODEL_KIND_META[m.kind]?.group === 'llm'),
    [models],
  );

  const version = release?.version ?? myAgent?.version ?? adminAgent?.version ?? '0.4.0';
  const rawDownloadUrl =
    release?.download_url ?? myAgent?.download_url ?? adminAgent?.download_url ?? null;
  const safeDownloadUrl = isSafeDownloadUrl(rawDownloadUrl) ? rawDownloadUrl : null;
  const configSummary = summarizeConfig(myAgent);

  const handleToggleEnabled = useCallback(async () => {
    if (!myAgent) return;
    await updateMyMutation.mutateAsync({
      code: myAgent.code,
      dto: { is_enabled: !myAgent.is_enabled },
    });
  }, [myAgent, updateMyMutation]);

  const handleSaveConfig = useCallback(
    async (code: string, patch: Record<string, unknown>) => {
      await updateMyMutation.mutateAsync({ code, dto: { user_config: patch } });
    },
    [updateMyMutation],
  );

  const isLoading = myQuery.isLoading && releaseQuery.isLoading;

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6 flex items-center gap-2 text-xs text-muted-foreground">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Desktop Agent ma&apos;lumotlari yuklanmoqda...</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* 1. Primary Desktop Agent Download & Status Card */}
      <Card className="border-primary/20 overflow-hidden">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
                <Bot className="h-6 w-6" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-foreground">
                    E-Cyber Desktop Agent
                  </h2>
                  <Badge variant="outline" className="text-[11px]">
                    Windows .exe · v{version}
                  </Badge>
                  {myAgent && (
                    <Badge
                      variant={myAgent.is_enabled ? 'default' : 'secondary'}
                      className="text-[11px]"
                    >
                      {myAgent.is_enabled ? 'Yoqilgan' : "O'chirilgan"}
                    </Badge>
                  )}
                  {myAgent && <VoiceBridgeCardBadge extension={myAgent} />}
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                  Ovozli diktovka, lokal AI tahlil, zanjirli qidiruv va barcha kelajakdagi
                  qo&apos;shimcha imkoniyatlar yagona kompyuter dasturi ichida ishlaydi va avtomatik
                  yangilanadi.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground pt-0.5">
                  {configSummary && <span>{configSummary}</span>}
                  {release?.sha256 && (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="h-3 w-3" />
                      SHA-256 tekshirilgan
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {safeDownloadUrl && (
                <Button type="button" size="sm" asChild className="h-9 gap-1.5 text-xs">
                  <a href={safeDownloadUrl} download>
                    <Download className="h-3.5 w-3.5" />
                    Agentni yuklab olish (.exe)
                  </a>
                </Button>
              )}

              {myAgent && (
                <Button
                  type="button"
                  size="sm"
                  variant={myAgent.is_enabled ? 'outline' : 'secondary'}
                  disabled={updateMyMutation.isPending}
                  onClick={() => void handleToggleEnabled()}
                  className={cn(
                    'h-9 text-xs cursor-pointer',
                    myAgent.is_enabled &&
                      'text-destructive border-destructive/30 hover:bg-destructive/10',
                  )}
                >
                  {myAgent.is_enabled ? "O'chirish" : 'Yoqish'}
                </Button>
              )}

              {(myAgent || adminAgent) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSettingsOpen(true)}
                  className="h-9 gap-1.5 text-xs cursor-pointer"
                >
                  {isSuperAdmin ? (
                    <Pencil className="h-3.5 w-3.5" />
                  ) : (
                    <Settings2 className="h-3.5 w-3.5" />
                  )}
                  Sozlash
                </Button>
              )}
            </div>
          </div>

          {!myAgent && !isSuperAdmin && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Sizning rolingiz uchun Desktop Agent ruxsati hali yoqilmagan.</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Backend AI & Voice Models Catalog */}
      <Card>
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">
                  Serverdagi AI va Ovoz Modellari
                </h3>
                <Badge variant="secondary" className="text-[10px]">
                  {models.length} ta model
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Desktop Agent ishga tushganda kerakli modellarni serverdan o&apos;zi avtomatik
                yuklab oladi. Oflayn ko&apos;chirish uchun quyidan
                to&apos;g&apos;ridan-to&apos;g&apos;ri yuklab olishingiz ham mumkin.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void releaseQuery.refetch()}
              disabled={releaseQuery.isFetching}
              className="h-8 gap-1.5 text-xs self-start sm:self-center cursor-pointer"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', releaseQuery.isFetching && 'animate-spin')} />
              Yangilash
            </Button>
          </div>

          {models.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
              Server model katalogi topilmadi.
            </div>
          ) : (
            <div className="space-y-4">
              {voiceModels.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <Mic className="h-3.5 w-3.5 text-primary" />
                    <span>Ovozdan matnga modellari (ASR / VAD)</span>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                    {voiceModels.map((m) => (
                      <BackendModelRow key={m.id} model={m} />
                    ))}
                  </div>
                </div>
              )}

              {llmModels.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    <span>Lokal AI modellari (LLM & Runtime)</span>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                    {llmModels.map((m) => (
                      <BackendModelRow key={m.id} model={m} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2b. Super Admin AI O'rgatish Navbati (lazy-loaded ONLY for SUPER_ADMIN) */}
      {isSuperAdmin && (
        <Suspense fallback={null}>
          <AgentLearningQueueCard />
        </Suspense>
      )}

      {/* 3. Settings & Admin Modal */}
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Cpu className="h-4 w-4 text-primary" />
              E-Cyber Desktop Agent sozlamalari
            </DialogTitle>
            <DialogDescription className="text-xs">
              Lokal til, port, mikrofon qurilmalari va kompyuterdagi modellarni boshqarish.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-1">
            {myAgent && (
              <>
                <AgentDynamicConfigFields
                  extension={myAgent}
                  disabled={updateMyMutation.isPending}
                  onSaveConfig={handleSaveConfig}
                />
                <VoiceBridgeExtraWidget extension={myAgent} />
              </>
            )}

            {isSuperAdmin && adminAgent && (
              <AdminReleaseEditor
                key={`${adminAgent.version}-${adminAgent.updated_at}`}
                item={adminAgent}
                saving={adminUpdateMutation.isPending}
                onSave={async (dto) => {
                  await adminUpdateMutation.mutateAsync(dto);
                }}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
