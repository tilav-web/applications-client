import { DocumentEditor } from '@onlyoffice/document-editor-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Eye, FileCode2, Loader2, Save, Sparkles, Upload, X } from 'lucide-react';
import { type ComponentProps, useEffect, useId, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { getTemplateScopeMeta, templatesApi } from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';

import { VariablePaletteDrawer } from './variable-palette-drawer';

interface OnlyOfficeConnector {
  disconnect: () => void;
  executeMethod: (name: string, params: unknown[]) => void;
}

interface OnlyOfficeDocEditorInstance {
  serviceCommand?: (command: string, data?: unknown) => void;
  createConnector: () => OnlyOfficeConnector;
}

interface OnlyOfficeWindow {
  DocEditor?: {
    instances?: Record<string, OnlyOfficeDocEditorInstance | undefined>;
  };
}

interface TemplateEditorModalProps {
  templateId: string | null;
  initialVariant?: 'lotin' | 'krill';
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export function TemplateEditorModal({
  templateId,
  initialVariant = 'lotin',
  isOpen,
  onClose,
  onSaved,
}: TemplateEditorModalProps) {
  const queryClient = useQueryClient();
  const [variant, setVariant] = useState<'lotin' | 'krill'>(initialVariant);
  const [showVariablesDrawer, setShowVariablesDrawer] = useState(true);
  const [, setIsEditorReady] = useState(false);
  const [isModified, setIsModified] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isUploadingVariant, setIsUploadingVariant] = useState(false);
  const variantFileInputRef = useRef<HTMLInputElement | null>(null);
  const connectorRef = useRef<OnlyOfficeConnector | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isOpen) {
      setVariant(initialVariant);
    }
  }, [isOpen, initialVariant, templateId]);

  const editorInstanceId = useId().replace(/[^a-zA-Z0-9]/g, '_');
  const editorId = `tpl_editor_${editorInstanceId}_${variant}`;

  // 1. Fetch ONLYOFFICE Config for Template + Variant
  const {
    data: configData,
    isLoading: isConfigLoading,
    isError: isConfigError,
    error: configError,
    refetch: refetchConfig,
  } = useQuery({
    queryKey: ['template-config', templateId, variant],
    queryFn: () => (templateId ? templatesApi.getConfig(templateId, variant) : null),
    enabled: !!templateId && isOpen,
  });

  const templateScope = configData?.templateScope;
  const scopeMeta = getTemplateScopeMeta(templateScope);

  const isReadOnlyMode =
    configData?.editorConfig?.mode === 'view' || configData?.document?.permissions?.edit === false;

  // 2. Fetch Scope-Aware Variables Dictionary for Drawer
  const { data: variablesCategories = [] } = useQuery({
    queryKey: ['template-variables', templateScope || 'APPLICATION_SINGLE'],
    queryFn: () => templatesApi.getVariables(templateScope),
    enabled: isOpen && Boolean(configData),
  });

  // 3. Cleanup on close, template change, or variant switch
  useEffect(() => {
    if (!isOpen) {
      if (connectorRef.current) {
        try {
          connectorRef.current.disconnect();
        } catch (e) {
          console.warn('Disconnect error:', e);
        }
        connectorRef.current = null;
      }
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setIsEditorReady(false);
      setIsModified(false);
      setIsSaving(false);
    }
    return () => {
      if (connectorRef.current) {
        try {
          connectorRef.current.disconnect();
        } catch (e) {
          console.warn('Disconnect error:', e);
        }
        connectorRef.current = null;
      }
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [isOpen, templateId, variant]);

  const handleForceSave = () => {
    if (isReadOnlyMode) return;
    setIsSaving(true);
    try {
      const docEditor = (window as unknown as OnlyOfficeWindow).DocEditor?.instances?.[editorId];
      if (docEditor && typeof docEditor.serviceCommand === 'function') {
        docEditor.serviceCommand('forcesave');
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => {
          saveTimerRef.current = null;
          setIsModified(false);
          setIsSaving(false);
          toast.success('Shablon saqlandi');
          onSaved?.();
        }, 1200);
        return;
      }
    } catch (err) {
      console.error('forcesave error:', err);
    }
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      setIsModified(false);
      setIsSaving(false);
      onSaved?.();
    }, 1000);
  };

  const handleForceSaveRef = useRef(handleForceSave);
  useEffect(() => {
    handleForceSaveRef.current = handleForceSave;
  });

  // 4. Keyboard save shortcut (Ctrl + S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S' || e.code === 'KeyS')) {
        e.preventDefault();
        e.stopPropagation();
        handleForceSaveRef.current();
      }
    };

    if (isOpen && !isReadOnlyMode) {
      window.addEventListener('keydown', handleKeyDown, true);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, isReadOnlyMode]);

  if (!isOpen || !templateId) return null;

  const documentServerUrl =
    import.meta.env.VITE_ONLYOFFICE_URL ||
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? `${window.location.protocol}//${window.location.hostname}:8084`
      : `${window.location.origin}/onlyoffice`);

  const handleDocumentReady = () => {
    setIsEditorReady(true);
    try {
      const docEditor = (window as unknown as OnlyOfficeWindow).DocEditor?.instances?.[editorId];
      if (docEditor) {
        const conn = docEditor.createConnector();
        connectorRef.current = conn;
      }
    } catch (e) {
      console.warn('Connector yaratishda ogohlantirish:', e);
    }
  };

  const handleDocumentStateChange = (event: { data?: boolean }) => {
    if (event) {
      if (event.data === true) {
        setIsModified(true);
      } else if (event.data === false) {
        setIsModified(false);
        setIsSaving(false);
        onSaved?.();
      }
    }
  };

  const handleInsertTag = async (tag: string) => {
    if (connectorRef.current) {
      try {
        connectorRef.current.executeMethod('PasteText', [tag]);
        setIsModified(true);
        return;
      } catch (e) {
        console.warn('executeMethod PasteText error:', e);
      }
    }
    await copyTextToClipboard(tag);
    setIsModified(true);
  };

  const handleUploadVariantFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !templateId) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      toast.error('Faqat .docx formatidagi fayl qabul qilinadi');
      return;
    }

    setIsUploadingVariant(true);
    try {
      await templatesApi.uploadVariant(templateId, variant, file);
      toast.success(
        `${variant === 'krill' ? 'Kirill' : 'Lotin'} shablon fayli muvaffaqiyatli yangilandi!`,
      );
      await queryClient.invalidateQueries({ queryKey: ['templates'] });
      await refetchConfig();
      onSaved?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Yuklashda xatolik';
      toast.error(msg);
    } finally {
      setIsUploadingVariant(false);
    }
  };

  const handleTestGenerate = async () => {
    if (!templateId) return;
    setIsTesting(true);
    try {
      if (isModified) {
        handleForceSave();
        await new Promise((r) => setTimeout(r, 1000));
      }

      const blob = await templatesApi.testGenerate(templateId, { script: variant });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `test_sinov_${variant}_${configData?.title || 'shablon'}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success('Namunaviy ma’lumotlar bilan to‘ldirilgan Word hujjati yuklab olindi!');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Xatolik';
      toast.error('Sinov generatsiyasida xatolik: ' + msg);
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background/95 backdrop-blur-sm animate-in fade-in duration-200">
      {/* Top Header Bar */}
      <div className="flex h-14 items-center justify-between border-b border-border bg-card px-4 gap-3 shadow-sm z-20">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FileCode2 className="h-5 w-5" />
          </div>
          <div className="truncate">
            <h2 className="text-sm font-semibold truncate text-foreground flex items-center gap-2">
              <span className="truncate">{configData?.title || 'Shablon Muharriri'}</span>
              <Badge
                variant="outline"
                className={`text-[10px] font-semibold px-2 py-0 shrink-0 ${scopeMeta.badgeClass}`}
              >
                {scopeMeta.shortLabel}
              </Badge>
            </h2>
            <p className="text-xs text-muted-foreground truncate">
              O‘zgaruvchilarni kiritish uchun o‘ng tarafdagi katalogdan foydalaning
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Lotin / Kirill Variant Switcher */}
          <div className="flex rounded-lg border border-border p-0.5 bg-muted/50">
            <button
              type="button"
              onClick={() => setVariant('lotin')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                variant === 'lotin'
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Lotin
            </button>
            <button
              type="button"
              onClick={() => setVariant('krill')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                variant === 'krill'
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Кирилл
            </button>
          </div>

          {!isReadOnlyMode && (
            <>
              <input
                ref={variantFileInputRef}
                type="file"
                accept=".docx"
                className="hidden"
                onChange={handleUploadVariantFile}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => variantFileInputRef.current?.click()}
                disabled={isUploadingVariant}
                className="gap-1.5 h-8 text-xs hidden md:inline-flex cursor-pointer"
                title={`${variant === 'krill' ? 'Kirill' : 'Lotin'} .docx faylini kompyuterdan yuklab almashtirish`}
              >
                {isUploadingVariant ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>.docx yangilash</span>
              </Button>
            </>
          )}

          {/* Toggle Variables Palette Button */}
          <Button
            variant={showVariablesDrawer ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setShowVariablesDrawer((prev) => !prev)}
            className="gap-1.5 h-8 text-xs cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">O‘zgaruvchilar</span>
          </Button>

          {/* Test Generate Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleTestGenerate}
            disabled={isTesting}
            className="gap-1.5 h-8 text-xs border-primary/30 hover:bg-primary/5 text-primary cursor-pointer"
            title="Namunaviy ma’lumotlar bilan to‘ldirilgan Word ko‘rinishini yuklab olish"
          >
            {isTesting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">Sinash</span>
          </Button>

          {/* Save Button */}
          {!isReadOnlyMode && (
            <Button
              variant={isModified ? 'default' : 'outline'}
              size="sm"
              onClick={handleForceSave}
              disabled={isSaving}
              className="gap-1.5 h-8 text-xs min-w-[90px] cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saqlanmoqda...
                </>
              ) : isModified ? (
                <>
                  <Save className="w-3.5 h-3.5" />
                  Saqlash *
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  Saqlangan
                </>
              )}
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-8 w-8 text-muted-foreground hover:text-foreground cursor-pointer"
            title="Yopish"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Main Workspace Body */}
      <div className="flex-1 flex overflow-hidden relative">
        <div className="flex-1 h-full w-full relative bg-muted/20">
          {isConfigLoading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 z-20 gap-3">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm font-medium text-muted-foreground">
                ONLYOFFICE muharriri yuklanmoqda...
              </p>
            </div>
          )}

          {isConfigError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background z-20 gap-3 p-6 text-center">
              <p className="text-sm text-destructive font-medium">
                Shablonni yuklashda xatolik yuz berdi
              </p>
              <p className="text-xs text-muted-foreground">
                {configError instanceof Error
                  ? configError.message
                  : 'Xatolik tafsilotlari mavjud emas'}
              </p>
              <Button variant="outline" size="sm" onClick={onClose}>
                Yopish
              </Button>
            </div>
          )}

          {configData && (
            <div className="w-full h-full" key={configData.document.key}>
              <DocumentEditor
                id={editorId}
                documentServerUrl={documentServerUrl}
                config={
                  {
                    ...configData,
                    events: {
                      onDocumentReady: handleDocumentReady,
                      onDocumentStateChange: handleDocumentStateChange,
                    },
                  } as unknown as ComponentProps<typeof DocumentEditor>['config']
                }
              />
            </div>
          )}
        </div>

        {/* Right Side: Scope-Aware Variable Palette Drawer */}
        <VariablePaletteDrawer
          categories={variablesCategories}
          templateScope={templateScope}
          isOpen={showVariablesDrawer}
          onInsertTag={handleInsertTag}
          onClose={() => setShowVariablesDrawer(false)}
        />
      </div>
    </div>
  );
}
