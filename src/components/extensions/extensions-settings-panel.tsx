import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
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
import { type ComponentType, type FormEvent, memo, useState } from 'react';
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
  type ExtensionKind,
  extensionsApi,
  type MyExtensionItem,
} from '@/lib/api/extensions';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/store';
import type { UserRole } from '@/types/auth';

const EMPTY_MY_EXTENSIONS: MyExtensionItem[] = [];
const EMPTY_ADMIN_EXTENSIONS: AdminExtensionItem[] = [];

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
  const schema = extension.config_schema ?? [];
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
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
                {(field.options ?? []).map((opt) => (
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
              className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2"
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

interface GenericExtensionCardProps {
  extension: MyExtensionItem;
  isSaving: boolean;
  onToggleEnabled: (ext: MyExtensionItem) => Promise<void>;
  onSaveConfig: (code: string, patch: Record<string, unknown>) => Promise<void>;
}

const GenericExtensionCard = memo(function GenericExtensionCard({
  extension,
  isSaving,
  onToggleEnabled,
  onSaveConfig,
}: GenericExtensionCardProps) {
  const kindInfo = KIND_META[extension.kind] ?? KIND_META.local_bridge;
  const Icon = EXTENSION_ICON_OVERRIDES[extension.code] ?? kindInfo.icon;
  const ExtraWidget = EXTENSION_EXTRA_WIDGETS[extension.code];

  return (
    <Card className="border-border/70 bg-card/90 shadow-sm">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base">{extension.name}</CardTitle>
                <Badge variant="outline" className="text-[11px] font-normal">
                  {kindInfo.label} • v{extension.version}
                </Badge>
              </div>
              {extension.description && (
                <CardDescription className="text-xs mt-0.5">
                  {extension.description}
                </CardDescription>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={extension.is_enabled ? 'default' : 'secondary'} className="text-xs">
            {extension.is_enabled ? 'Yoqilgan' : "O'chirilgan"}
          </Badge>

          <Button
            type="button"
            size="sm"
            disabled={isSaving}
            variant={extension.is_enabled ? 'destructive' : 'default'}
            onClick={() => void onToggleEnabled(extension)}
            className="cursor-pointer"
          >
            {extension.is_enabled ? "O'chirish" : 'Yoqish'}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {extension.download_url && (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-2">
              <a href={extension.download_url} download>
                <Download className="h-3.5 w-3.5" />
                Yuklab olish ({extension.code})
              </a>
            </Button>
          </div>
        )}

        <ExtensionDynamicConfigFields
          extension={extension}
          disabled={isSaving}
          onSaveConfig={onSaveConfig}
        />

        {ExtraWidget && <ExtraWidget extension={extension} />}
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

  const handleToggleEnabled = async (ext: MyExtensionItem) => {
    const next = !ext.is_enabled;
    try {
      await updateMyMutation.mutateAsync({
        code: ext.code,
        payload: { is_enabled: next },
      });
      toast.success(next ? `${ext.name} yoqildi` : `${ext.name} o'chirildi`);
    } catch {
      toast.error('Serverga saqlashda xatolik yuz berdi');
    }
  };

  const handleSaveConfig = async (code: string, patch: Record<string, unknown>) => {
    try {
      await updateMyMutation.mutateAsync({
        code,
        payload: { user_config: patch },
      });
      toast.success('Sozlama saqlandi');
    } catch {
      toast.error('Sozlamani saqlab bo‘lmadi');
    }
  };

  const toggleRoleAccess = (ext: AdminExtensionItem, role: UserRole) => {
    const exists = ext.allowed_roles.includes(role);
    const nextRoles = exists
      ? ext.allowed_roles.filter((r) => r !== role)
      : [...ext.allowed_roles, role];
    adminUpdateMutation.mutate({
      code: ext.code,
      dto: { allowed_roles: nextRoles },
    });
  };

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
      {isLoadingMine ? (
        <div className="p-8 text-center text-xs text-muted-foreground">
          Qo&apos;shimcha imkoniyatlar yuklanmoqda...
        </div>
      ) : isMineError ? (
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
      ) : myExtensions.length === 0 ? (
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
        myExtensions.map((ext) => (
          <GenericExtensionCard
            key={ext.id}
            extension={ext}
            isSaving={updateMyMutation.isPending}
            onToggleEnabled={handleToggleEnabled}
            onSaveConfig={handleSaveConfig}
          />
        ))
      )}

      {/* Super Admin: Dynamic Catalog & Role Access Matrix */}
      {isSuperAdmin && (
        <Card className="border-border/70 bg-card/90 shadow-sm">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">
                  Qo&apos;shimcha imkoniyatlar katalogi va rollar (Super Admin)
                </CardTitle>
              </div>
              <CardDescription className="text-xs mt-1">
                Barcha qo&apos;shimcha imkoniyatlar backend modelidan boshqariladi — yangi modul
                qo&apos;shish yoki rollar bo&apos;yicha ruxsat berish mumkin.
              </CardDescription>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowCreateForm((v) => !v)}
              className="gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {showCreateForm ? 'Yopish' : "Yangi qo'shimcha"}
            </Button>
          </CardHeader>

          <CardContent className="space-y-4">
            {showCreateForm && (
              <form
                onSubmit={handleCreateExtension}
                className="grid grid-cols-1 gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 md:grid-cols-2"
              >
                <div className="space-y-1">
                  <label htmlFor="new-ext-code" className="text-xs font-medium">
                    Unikal kod (`snake_case`)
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
                <div className="md:col-span-2 flex justify-end">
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
            )}

            {adminExtensions.map((ext) => (
              <div
                key={ext.id}
                className="rounded-xl border border-border/60 bg-muted/20 p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">{ext.name}</span>
                      <Badge variant="outline" className="text-[11px] font-normal">
                        {KIND_META[ext.kind]?.label ?? ext.kind}
                      </Badge>
                    </div>
                    <div className="text-[11px] font-mono text-muted-foreground">
                      code: {ext.code} • v{ext.version}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={ext.is_globally_enabled ? 'default' : 'outline'}
                    disabled={adminUpdateMutation.isPending}
                    onClick={() =>
                      adminUpdateMutation.mutate({
                        code: ext.code,
                        dto: { is_globally_enabled: !ext.is_globally_enabled },
                      })
                    }
                    className="cursor-pointer text-xs"
                  >
                    {ext.is_globally_enabled ? 'Tizimda faol' : "Tizimda o'chirilgan"}
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ROLE_OPTIONS.map((roleOpt) => {
                    const active = ext.allowed_roles.includes(roleOpt.value);
                    return (
                      <Button
                        key={roleOpt.value}
                        type="button"
                        size="sm"
                        variant={active ? 'secondary' : 'outline'}
                        disabled={adminUpdateMutation.isPending}
                        onClick={() => toggleRoleAccess(ext, roleOpt.value)}
                        className={`h-7 px-2.5 text-xs cursor-pointer ${
                          active ? 'border-primary/40 bg-primary/15 text-primary' : 'opacity-65'
                        }`}
                      >
                        {roleOpt.label}
                      </Button>
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
