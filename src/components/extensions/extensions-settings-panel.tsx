import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Download,
  Laptop,
  Mic,
  Plus,
  Puzzle,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { type ComponentType, type FormEvent, memo, useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';

import {
  type ExtensionExtraWidgetProps,
  VoiceBridgeExtraWidget,
} from '@/components/extensions/voice-bridge-extra-widget';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  type AdminCreateExtensionDto,
  type AdminExtensionItem,
  type ExtensionConfigField,
  type ExtensionConfigOption,
  type ExtensionKind,
  extensionsApi,
  type MyExtensionItem,
} from '@/lib/api/extensions';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store';
import type { UserRole } from '@/types/auth';

const EMPTY_MY_EXTENSIONS: MyExtensionItem[] = [];
const EMPTY_ADMIN_EXTENSIONS: AdminExtensionItem[] = [];
const EMPTY_SCHEMA: ExtensionConfigField[] = [];
const EMPTY_OPTIONS: ExtensionConfigOption[] = [];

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

const KIND_META: Record<
  ExtensionKind,
  { label: string; icon: ComponentType<{ className?: string }> }
> = {
  local_bridge: { label: 'Lokal dastur (.exe)', icon: Laptop },
  server_tool: { label: 'Server vositasi', icon: Server },
  ui_helper: { label: 'Interfeys yordamchisi', icon: Sparkles },
};

const EXTENSION_ICON_OVERRIDES: Record<string, ComponentType<{ className?: string }>> = {
  local_voice_bridge: Mic,
};

const EXTENSION_EXTRA_WIDGETS: Record<string, ComponentType<ExtensionExtraWidgetProps>> = {
  local_voice_bridge: VoiceBridgeExtraWidget,
};

interface UnifiedExtensionItem {
  code: string;
  name: string;
  description: string | null;
  kind: ExtensionKind;
  version: string;
  download_url: string | null;
  myExtension: MyExtensionItem | null;
  adminExtension: AdminExtensionItem | null;
}

interface ConfigFieldsProps {
  extension: MyExtensionItem;
  disabled: boolean;
  onSaveConfig: (code: string, patch: Record<string, unknown>) => Promise<void>;
}

const ExtensionDynamicConfigFields = memo(function ExtensionDynamicConfigFields({
  extension,
  disabled,
  onSaveConfig,
}: ConfigFieldsProps) {
  const schema = extension.config_schema ?? EMPTY_SCHEMA;
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});

  if (schema.length === 0) {
    return null;
  }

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
      if (typeof field.min === 'number' && parsed < field.min) {
        toast.error(`${field.label} kamida ${field.min} bo'lishi kerak`);
        return;
      }
      if (typeof field.max === 'number' && parsed > field.max) {
        toast.error(`${field.label} ko'pi bilan ${field.max} bo'lishi kerak`);
        return;
      }
      await onSaveConfig(extension.code, { [field.key]: parsed });
      return;
    }

    await onSaveConfig(extension.code, { [field.key]: raw.trim() });
  };

  return (
    <div className="grid grid-cols-1 gap-4 rounded-xl border border-border/60 bg-muted/20 p-4 md:grid-cols-2">
      {schema.map((field) => {
        const currentValue = extension.effective_config?.[field.key];
        const fieldId = `ext-${extension.code}-${field.key}`;

        if (field.type === 'select') {
          return (
            <div key={field.key} className="space-y-1.5">
              <label htmlFor={fieldId} className="text-xs font-medium text-muted-foreground">
                {field.label}
              </label>
              <select
                id={fieldId}
                disabled={disabled}
                value={typeof currentValue === 'string' ? currentValue : ''}
                onChange={(e) => void onSaveConfig(extension.code, { [field.key]: e.target.value })}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
              >
                {(field.options ?? EMPTY_OPTIONS).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {field.description && (
                <p className="text-[11px] text-muted-foreground">{field.description}</p>
              )}
            </div>
          );
        }

        if (field.type === 'boolean') {
          const checked = Boolean(currentValue);
          return (
            <div
              key={field.key}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background/80 px-3 py-2"
            >
              <div className="space-y-0.5">
                <div className="text-xs font-medium text-foreground">{field.label}</div>
                {field.description && (
                  <div className="text-[11px] text-muted-foreground">{field.description}</div>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                variant={checked ? 'default' : 'outline'}
                disabled={disabled}
                onClick={() => void onSaveConfig(extension.code, { [field.key]: !checked })}
                className="h-7 px-3 text-xs cursor-pointer"
              >
                {checked ? 'Faol' : "O'chiq"}
              </Button>
            </div>
          );
        }

        const displayVal =
          draftValues[field.key] ??
          (currentValue !== undefined && currentValue !== null ? String(currentValue) : '');

        return (
          <div key={field.key} className="space-y-1.5">
            <label htmlFor={fieldId} className="text-xs font-medium text-muted-foreground">
              {field.label}
            </label>
            <div className="flex gap-2">
              <Input
                id={fieldId}
                data-voice-ignore="true"
                disabled={disabled}
                value={displayVal}
                placeholder={field.placeholder}
                onChange={(e) =>
                  setDraftValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                }
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={disabled}
                onClick={() => void handleNumberOrStringSave(field)}
                className="cursor-pointer"
              >
                Saqlash
              </Button>
            </div>
            {field.description && (
              <p className="text-[11px] text-muted-foreground">{field.description}</p>
            )}
          </div>
        );
      })}
    </div>
  );
});

interface UnifiedExtensionCardProps {
  item: UnifiedExtensionItem;
  isSuperAdmin: boolean;
  isSavingMine: boolean;
  isSavingAdmin: boolean;
  onToggleEnabled: (ext: MyExtensionItem) => Promise<void>;
  onSaveConfig: (code: string, patch: Record<string, unknown>) => Promise<void>;
  onToggleGlobalEnabled: (ext: AdminExtensionItem) => void;
  onToggleRoleAccess: (ext: AdminExtensionItem, role: UserRole) => void;
  onSelectAllRoles: (ext: AdminExtensionItem) => void;
}

const UnifiedExtensionCard = memo(function UnifiedExtensionCard({
  item,
  isSuperAdmin,
  isSavingMine,
  isSavingAdmin,
  onToggleEnabled,
  onSaveConfig,
  onToggleGlobalEnabled,
  onToggleRoleAccess,
  onSelectAllRoles,
}: UnifiedExtensionCardProps) {
  const kindInfo = KIND_META[item.kind] ?? KIND_META.local_bridge;
  const Icon = EXTENSION_ICON_OVERRIDES[item.code] ?? kindInfo.icon;
  const ExtraWidget = EXTENSION_EXTRA_WIDGETS[item.code];
  const myExt = item.myExtension;
  const adminExt = item.adminExtension;
  const isGloballyDisabled = adminExt ? !adminExt.is_globally_enabled : false;

  return (
    <Card
      className={cn(
        'overflow-hidden border-border/70 bg-card/95 shadow-sm transition-colors',
        myExt?.is_enabled && 'border-primary/35',
        isGloballyDisabled && 'border-amber-500/35 opacity-95',
      )}
    >
      <CardHeader className="flex flex-col gap-3 border-b border-border/50 bg-muted/15 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-colors',
              myExt?.is_enabled
                ? 'bg-primary/15 text-primary ring-primary/30'
                : 'bg-muted text-muted-foreground ring-border/80',
            )}
          >
            <Icon className="h-5 w-5" />
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base leading-snug">{item.name}</CardTitle>
              <Badge variant="outline" className="text-[11px] font-normal">
                {kindInfo.label} • v{item.version}
              </Badge>
              <Badge variant="secondary" className="font-mono text-[10px] font-normal">
                {item.code}
              </Badge>
              {isGloballyDisabled && (
                <Badge variant="destructive" className="text-[11px]">
                  Tizimda o&apos;chirilgan
                </Badge>
              )}
            </div>
            {item.description && (
              <CardDescription className="text-xs leading-relaxed">
                {item.description}
              </CardDescription>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {item.download_url && (
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <a href={item.download_url} download>
                <Download className="h-3.5 w-3.5" />
                Yuklab olish
              </a>
            </Button>
          )}

          {myExt && (
            <>
              <Badge
                variant={myExt.is_enabled ? 'default' : 'secondary'}
                className={cn('text-xs', myExt.is_enabled && 'bg-primary text-primary-foreground')}
              >
                {myExt.is_enabled ? 'Yoqilgan' : "O'chirilgan"}
              </Badge>

              <Button
                type="button"
                size="sm"
                disabled={isSavingMine}
                variant={myExt.is_enabled ? 'destructive' : 'default'}
                onClick={() => void onToggleEnabled(myExt)}
                className="cursor-pointer"
              >
                {myExt.is_enabled ? "O'chirish" : 'Yoqish'}
              </Button>
            </>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {myExt ? (
          <>
            <ExtensionDynamicConfigFields
              extension={myExt}
              disabled={isSavingMine}
              onSaveConfig={onSaveConfig}
            />

            {ExtraWidget && <ExtraWidget extension={myExt} />}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-border/70 bg-muted/15 px-3.5 py-2.5 text-xs text-muted-foreground">
            Sizning joriy rolingiz uchun bu imkoniyat faol emas yoki tizim bo&apos;yicha
            o&apos;chirilgan. Quyida rollar ruxsatini boshqarishingiz mumkin.
          </div>
        )}

        {isSuperAdmin && adminExt && (
          <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <span className="text-xs font-semibold text-foreground">
                  Rollar ruxsati va tizim holati
                </span>
                <Badge variant="outline" className="text-[11px] font-normal">
                  {adminExt.allowed_roles.length}/{ROLE_OPTIONS.length} rol
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {adminExt.allowed_roles.length < ROLE_OPTIONS.length && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isSavingAdmin}
                    onClick={() => onSelectAllRoles(adminExt)}
                    className="h-7 px-2.5 text-xs text-muted-foreground cursor-pointer"
                  >
                    Barcha rollarga ruxsat
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant={adminExt.is_globally_enabled ? 'default' : 'outline'}
                  disabled={isSavingAdmin}
                  onClick={() => onToggleGlobalEnabled(adminExt)}
                  className="h-7 px-3 text-xs cursor-pointer"
                >
                  {adminExt.is_globally_enabled ? 'Tizimda faol' : "Tizimda o'chirilgan"}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {ROLE_OPTIONS.map((roleOpt) => {
                const active = adminExt.allowed_roles.includes(roleOpt.value);
                return (
                  <button
                    key={roleOpt.value}
                    type="button"
                    disabled={isSavingAdmin}
                    aria-pressed={active}
                    onClick={() => onToggleRoleAccess(adminExt, roleOpt.value)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50',
                      active
                        ? 'border-primary/40 bg-primary/12 text-primary hover:bg-primary/18'
                        : 'border-border/70 bg-background/80 text-muted-foreground hover:border-border hover:text-foreground',
                    )}
                  >
                    {active && <Check className="h-3 w-3 shrink-0" />}
                    <span>{roleOpt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
});

export function ExtensionsSettingsPanel() {
  const queryClient = useQueryClient();
  const userRole = useAuthStore((s) => s.user?.role);
  const isSuperAdmin = userRole === 'SUPER_ADMIN';

  const {
    data: myExtensionsData,
    isLoading: isLoadingMine,
    isError: isMineError,
    refetch: refetchMine,
  } = useQuery({
    queryKey: queryKeys.extensions.mine,
    queryFn: extensionsApi.getMine,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const { data: adminExtensionsData } = useQuery({
    queryKey: queryKeys.extensions.admin,
    queryFn: extensionsApi.getAdminAll,
    enabled: isSuperAdmin,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const myExtensions = myExtensionsData ?? EMPTY_MY_EXTENSIONS;
  const adminExtensions = adminExtensionsData ?? EMPTY_ADMIN_EXTENSIONS;

  const unifiedExtensions = useMemo<UnifiedExtensionItem[]>(() => {
    const myByCode = new Map(myExtensions.map((item) => [item.code, item]));

    if (isSuperAdmin && adminExtensions.length > 0) {
      const seen = new Set<string>();
      const merged: UnifiedExtensionItem[] = adminExtensions.map((adminExt) => {
        seen.add(adminExt.code);
        return {
          code: adminExt.code,
          name: adminExt.name,
          description: adminExt.description,
          kind: adminExt.kind,
          version: adminExt.version,
          download_url: adminExt.download_url,
          myExtension: myByCode.get(adminExt.code) ?? null,
          adminExtension: adminExt,
        };
      });

      for (const myExt of myExtensions) {
        if (!seen.has(myExt.code)) {
          merged.push({
            code: myExt.code,
            name: myExt.name,
            description: myExt.description,
            kind: myExt.kind,
            version: myExt.version,
            download_url: myExt.download_url,
            myExtension: myExt,
            adminExtension: null,
          });
        }
      }
      return merged;
    }

    return myExtensions.map((myExt) => ({
      code: myExt.code,
      name: myExt.name,
      description: myExt.description,
      kind: myExt.kind,
      version: myExt.version,
      download_url: myExt.download_url,
      myExtension: myExt,
      adminExtension: null,
    }));
  }, [isSuperAdmin, adminExtensions, myExtensions]);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newKind, setNewKind] = useState<ExtensionKind>('server_tool');
  const [newDownloadUrl, setNewDownloadUrl] = useState('');

  const updateMyMutation = useMutation({
    mutationFn: ({
      code,
      payload,
    }: {
      code: string;
      payload: { is_enabled?: boolean; user_config?: Record<string, unknown> };
    }) => extensionsApi.updateMine(code, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData<MyExtensionItem[]>(queryKeys.extensions.mine, (prev) =>
        (prev ?? EMPTY_MY_EXTENSIONS).map((item) => (item.code === updated.code ? updated : item)),
      );
    },
  });

  const adminCreateMutation = useMutation({
    mutationFn: (dto: AdminCreateExtensionDto) => extensionsApi.adminCreate(dto),
    onSuccess: (created) => {
      queryClient.setQueryData<AdminExtensionItem[]>(queryKeys.extensions.admin, (prev) => [
        ...(prev ?? EMPTY_ADMIN_EXTENSIONS),
        created,
      ]);
      void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.mine });
      setShowCreateForm(false);
      setNewCode('');
      setNewName('');
      setNewDesc('');
      setNewDownloadUrl('');
      toast.success(`"${created.name}" qo'shildi`);
    },
    onError: () => {
      toast.error("Yangi qo'shimchani yaratishda xatolik yuz berdi");
    },
  });

  const adminUpdateMutation = useMutation({
    mutationFn: ({
      code,
      dto,
    }: {
      code: string;
      dto: { is_globally_enabled?: boolean; allowed_roles?: UserRole[] };
    }) => extensionsApi.adminUpdate(code, dto),
    onSuccess: (updated) => {
      queryClient.setQueryData<AdminExtensionItem[]>(queryKeys.extensions.admin, (prev) =>
        (prev ?? EMPTY_ADMIN_EXTENSIONS).map((item) =>
          item.code === updated.code ? updated : item,
        ),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.extensions.mine });
      toast.success('Rollar ruxsati yangilandi');
    },
    onError: () => {
      toast.error('Sozlamani saqlashda xatolik yuz berdi');
    },
  });

  const { mutateAsync: updateMineAsync } = updateMyMutation;
  const { mutate: adminUpdateMutate } = adminUpdateMutation;

  const handleToggleEnabled = useCallback(
    async (ext: MyExtensionItem) => {
      const next = !ext.is_enabled;
      try {
        await updateMineAsync({
          code: ext.code,
          payload: { is_enabled: next },
        });
        toast.success(next ? `${ext.name} yoqildi` : `${ext.name} o'chirildi`);
      } catch {
        toast.error('Serverga saqlashda xatolik yuz berdi');
      }
    },
    [updateMineAsync],
  );

  const handleSaveConfig = useCallback(
    async (code: string, patch: Record<string, unknown>) => {
      try {
        await updateMineAsync({
          code,
          payload: { user_config: patch },
        });
        toast.success('Sozlama saqlandi');
      } catch {
        toast.error('Sozlamani saqlab bo‘lmadi');
      }
    },
    [updateMineAsync],
  );

  const handleToggleGlobalEnabled = useCallback(
    (ext: AdminExtensionItem) => {
      adminUpdateMutate({
        code: ext.code,
        dto: { is_globally_enabled: !ext.is_globally_enabled },
      });
    },
    [adminUpdateMutate],
  );

  const handleToggleRoleAccess = useCallback(
    (ext: AdminExtensionItem, role: UserRole) => {
      const exists = ext.allowed_roles.includes(role);
      const nextRoles = exists
        ? ext.allowed_roles.filter((r) => r !== role)
        : [...ext.allowed_roles, role];
      adminUpdateMutate({
        code: ext.code,
        dto: { allowed_roles: nextRoles },
      });
    },
    [adminUpdateMutate],
  );

  const handleSelectAllRoles = useCallback(
    (ext: AdminExtensionItem) => {
      adminUpdateMutate({
        code: ext.code,
        dto: { allowed_roles: ROLE_OPTIONS.map((r) => r.value) },
      });
    },
    [adminUpdateMutate],
  );

  const handleCreateExtension = (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = newCode.trim().toLowerCase();
    if (!/^[a-z0-9_]{2,80}$/.test(cleanCode)) {
      toast.error('Kod faqat kichik lotin harfi, raqam va _ dan iborat bo‘lishi kerak');
      return;
    }
    if (!newName.trim()) {
      toast.error('Nom kiritilishi shart');
      return;
    }
    adminCreateMutation.mutate({
      code: cleanCode,
      name: newName.trim(),
      description: newDesc.trim() || null,
      kind: newKind,
      download_url: newDownloadUrl.trim() || null,
      allowed_roles: ['SUPER_ADMIN', 'STAFF', 'DISTRICT_OFFICER'],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-card/90 px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Puzzle className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">Qo&apos;shimcha imkoniyatlar</h2>
            <p className="text-xs text-muted-foreground">
              {isSuperAdmin
                ? 'Har bir modulning shaxsiy sozlamalari, lokal dastur va rollar ruxsati bitta kartada'
                : 'Sizning rolingiz uchun ruxsat etilgan qo‘shimcha vositalar va sozlamalar'}
            </p>
          </div>
        </div>

        {isSuperAdmin && (
          <Button
            type="button"
            size="sm"
            variant={showCreateForm ? 'ghost' : 'outline'}
            onClick={() => setShowCreateForm((v) => !v)}
            className="gap-1.5 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {showCreateForm ? 'Formani yopish' : "Yangi qo'shimcha"}
          </Button>
        )}
      </div>

      {isSuperAdmin && showCreateForm && (
        <Card className="border-primary/30 bg-card/95 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Yangi qo&apos;shimcha imkoniyat qo&apos;shish</CardTitle>
            <CardDescription className="text-xs">
              Katalogga yangi modul qo&apos;shing — yaratilgach rollar ruxsatini kartaning
              o&apos;zidan boshqarishingiz mumkin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreateExtension}
              className="grid grid-cols-1 gap-3 md:grid-cols-2"
            >
              <div className="space-y-1">
                <label htmlFor="new-ext-code" className="text-xs font-medium">
                  Unikal kod (snake_case)
                </label>
                <Input
                  id="new-ext-code"
                  data-voice-ignore="true"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="masalan: pdf_transfer_parser"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="new-ext-name" className="text-xs font-medium">
                  Nomi
                </label>
                <Input
                  id="new-ext-name"
                  data-voice-ignore="true"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="PDF O'tkazma Analizatori"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="new-ext-kind" className="text-xs font-medium">
                  Turi
                </label>
                <select
                  id="new-ext-kind"
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as ExtensionKind)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                >
                  <option value="server_tool">Server vositasi</option>
                  <option value="local_bridge">Lokal dastur (.exe)</option>
                  <option value="ui_helper">Interfeys yordamchisi</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="new-ext-dl" className="text-xs font-medium">
                  Yuklab olish havolasi (ixtiyoriy)
                </label>
                <Input
                  id="new-ext-dl"
                  data-voice-ignore="true"
                  value={newDownloadUrl}
                  onChange={(e) => setNewDownloadUrl(e.target.value)}
                  placeholder="/downloads/..."
                />
              </div>
              <div className="space-y-1 md:col-span-2">
                <label htmlFor="new-ext-desc" className="text-xs font-medium">
                  Tavsif
                </label>
                <Input
                  id="new-ext-desc"
                  data-voice-ignore="true"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Qisqacha vazifasi"
                />
              </div>
              <div className="md:col-span-2 flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowCreateForm(false)}
                  className="cursor-pointer"
                >
                  Bekor qilish
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={adminCreateMutation.isPending}
                  className="cursor-pointer"
                >
                  Katalogga qo&apos;shish
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {isLoadingMine ? (
        <div className="p-8 text-center text-xs text-muted-foreground">
          Qo&apos;shimcha imkoniyatlar yuklanmoqda...
        </div>
      ) : isMineError && unifiedExtensions.length === 0 ? (
        <Card className="border-destructive/40 bg-card/90 shadow-sm">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5 text-xs">
            <span className="text-muted-foreground">
              Qo&apos;shimcha imkoniyatlar ro&apos;yxatini serverdan yuklab bo&apos;lmadi.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refetchMine()}
              className="gap-1.5 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Qayta urinish
            </Button>
          </CardContent>
        </Card>
      ) : unifiedExtensions.length === 0 ? (
        <Card className="border-border/70 bg-card/90 shadow-sm">
          <CardContent className="flex items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
            <Puzzle className="h-4 w-4 text-muted-foreground/70" />
            <span>
              Sizning rolingiz ({userRole || '—'}) uchun hozircha faol qo&apos;shimcha imkoniyatlar
              mavjud emas.
            </span>
          </CardContent>
        </Card>
      ) : (
        unifiedExtensions.map((item) => (
          <UnifiedExtensionCard
            key={item.code}
            item={item}
            isSuperAdmin={isSuperAdmin}
            isSavingMine={updateMyMutation.isPending}
            isSavingAdmin={adminUpdateMutation.isPending}
            onToggleEnabled={handleToggleEnabled}
            onSaveConfig={handleSaveConfig}
            onToggleGlobalEnabled={handleToggleGlobalEnabled}
            onToggleRoleAccess={handleToggleRoleAccess}
            onSelectAllRoles={handleSelectAllRoles}
          />
        ))
      )}
    </div>
  );
}
