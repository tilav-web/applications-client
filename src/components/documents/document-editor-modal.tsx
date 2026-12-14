import { DocumentEditor } from '@onlyoffice/document-editor-react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, Download, Loader2, Save, X, Zap } from 'lucide-react';
import { type ComponentProps, useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { type DocumentEditorConfigResponse, documentsApi } from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { useAppStore } from '@/store/use-app-store';
import type { Application, DetectedCrime } from '@/types/models';

import { QuickActionsPanel } from './quick-actions-panel';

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

interface DocumentEditorModalProps {
  documentId: string | null;
  application?: Application | null;
  detectedCrime?: DetectedCrime | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
  /** Standart: documentsApi.getConfig. Boshqa modul (masalan, viloyat svodkasi) uchun almashtiriladi */
  loadConfig?: (id: string) => Promise<DocumentEditorConfigResponse>;
  /** Standart: documentsApi.getFileUrl */
  buildDownloadUrl?: (id: string) => string;
  /** Standart: 'document-config' */
  queryKeyPrefix?: string;
  /** Konfiguratsiya keshi muddati (ms). Berilmasa, global standart ishlatiladi */
  configStaleTime?: number;
}

export function DocumentEditorModal({
  documentId,
  application,
  detectedCrime,
  isOpen,
  onClose,
  onSaved,
  loadConfig = documentsApi.getConfig,
  buildDownloadUrl = documentsApi.getFileUrl,
  queryKeyPrefix = 'document-config',
  configStaleTime,
}: DocumentEditorModalProps) {
  // Standart holatda yashirin (false) bo'ladi, foydalanuvchi tugmani bosganda sheet ochiladi
  const [showQuickActions, setShowQuickActions] = useState(false);
  const [isEditorReady, setIsEditorReady] = useState(false);
  const [isModified, setIsModified] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const connectorRef = useRef<OnlyOfficeConnector | null>(null);
  // Tizim mavzusi (tungi/yorug') muharrirga ham qo'llanadi
  const isDark = useAppStore((s) => s.theme === 'dark');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editorInstanceId = useId().replace(/[^a-zA-Z0-9]/g, '_');
  const editorId = `docx_editor_${editorInstanceId}`;

  // 1. Fetch ONLYOFFICE Config
  const {
    data: configData,
    isLoading: isConfigLoading,
    isError: isConfigError,
    error: configError,
  } = useQuery({
    queryKey: [queryKeyPrefix, documentId],
    queryFn: () => (documentId ? loadConfig(documentId) : null),
    enabled: !!documentId && isOpen,
    staleTime: configStaleTime,
  });

  const isReadOnlyMode =
    configData?.editorConfig?.mode === 'view' || configData?.document?.permissions?.edit === false;

  // 2. Tozalash: Modal yopilganda yoki unmount bo'lganda connector va timerlarni uzish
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
  }, [isOpen, documentId]);

  // Hujjatni majburiy saqlash (Ctrl+S yoki tugma orqali)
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
          onSaved?.();
        }, 500);
        return;
      }
    } catch (e) {
      console.warn('Force save xatoligi:', e);
    }
    setIsSaving(false);
    setIsModified(false);
    onSaved?.();
  };

  const handleForceSaveRef = useRef(handleForceSave);
  useEffect(() => {
    handleForceSaveRef.current = handleForceSave;
  });

  // 3. Klaviatura orqali tezkor saqlash (Ctrl + S yoki Cmd + S)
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

  if (!isOpen || !documentId) return null;

  // Document Server URL (production'da Nginx /onlyoffice proxy orqali, lokal dev'da :8084)
  const documentServerUrl =
    import.meta.env.VITE_ONLYOFFICE_URL ||
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? `${window.location.protocol}//${window.location.hostname}:8084`
      : `${window.location.origin}/onlyoffice`);

  // ONLYOFFICE tayyor bo'lganda ishga tushuvchi callback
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

  // ONLYOFFICE holati o'zgarganda (hujjat tahrirlanganda yoki saqlanganda)
  const handleDocumentStateChange = (event: object) => {
    const data = event && 'data' in event ? (event as { data?: boolean }).data : undefined;
    if (data === true) {
      // Hujjatda saqlanmagan yangi o'zgarishlar bor
      setIsModified(true);
    } else if (data === false) {
      // Barcha o'zgarishlar saqlandi (alert chiqarmay, tugma default ko'rinishga o'tadi)
      setIsModified(false);
      setIsSaving(false);
      onSaved?.();
    }
  };

  // "Tezkor amallar" orqali hujjat kursoriga matn kiritish
  const handleInsertText = (text: string) => {
    if (connectorRef.current) {
      try {
        connectorRef.current.executeMethod('PasteText', [text]);
        setIsModified(true);
        return;
      } catch (e) {
        console.warn('executeMethod xatoligi, fallback qo‘llaniladi:', e);
      }
    }

    // Fallback: Clipboard
    void copyTextToClipboard(text);
    setIsModified(true);
  };

  // Faylni to'g'ridan-to'g'ri yuklab olish
  const handleDownload = () => {
    const downloadUrl = buildDownloadUrl(documentId);
    window.open(downloadUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className={`${isDark ? 'dark text-slate-100 bg-[#1f1f1f]' : 'light text-slate-900 bg-white'} fixed inset-0 z-50 w-screen h-screen flex flex-col overflow-hidden animate-in fade-in-50`}
    >
      {/* ================================================================= */}
      {/* MICROSOFT OFFICE CLASSIC WHITE TOP BAR */}
      {/* ================================================================= */}
      <div className="h-12 px-3 sm:px-4 bg-white dark:bg-[#2b2b2b] border-b border-slate-200 dark:border-[#3d3d3d] flex items-center justify-between shrink-0 shadow-xs z-30 select-none">
        {/* CHAP TOMON: Word Ikonka + Hujjat Nomi */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#185abd] text-white font-bold shadow-xs">
            <span className="text-xs font-serif">W</span>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {configData?.title || 'Rasmiy Word Hujjati'}
            </span>

            <div className="hidden md:flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              <span>—</span>
              <span className="flex items-center gap-1 text-emerald-600">
                <Check className="h-3 w-3" />
                {isEditorReady ? 'Tayyor' : 'Ulanmoqda...'}
              </span>
            </div>
          </div>
        </div>

        {/* O'NG TOMON: Tugmalar (Tezkor amallar Sheet tugmasi, Saqlash, Yuklab olish, Yopish) */}
        <div className="flex items-center gap-2 shrink-0">
          {/* TEZKOR AMALLARNI OCHISH TUGMASI (KICHIK VA TOZA OFFICE USLUBIDA) */}
          {!isReadOnlyMode && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowQuickActions(!showQuickActions)}
              className={`h-8 px-2.5 sm:px-3 text-xs font-semibold gap-1.5 transition-all shadow-none ${
                showQuickActions
                  ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700 hover:text-white'
                  : 'bg-blue-50/80 hover:bg-blue-100/80 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 dark:text-blue-300 dark:border-blue-800'
              }`}
              title="Arizachi ma'lumotlarini kursorga joylash paneli"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Tezkor amallar</span>
              <ChevronRight
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  showQuickActions ? 'rotate-90' : ''
                }`}
              />
            </Button>
          )}

          {/* SAQLASH TUGMASI (O'ZGARISH BO'LSA KO'K VA PULSATING, SAQLANGAN BO'LSA DEFAULT OQ) */}
          {!isReadOnlyMode && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleForceSave}
              disabled={isSaving}
              className={`h-8 px-2.5 sm:px-3 text-xs font-semibold gap-1.5 transition-all shadow-none ${
                isSaving
                  ? 'bg-blue-50 text-blue-700 border-blue-300'
                  : isModified
                    ? 'bg-blue-600 text-white hover:bg-blue-700 border-blue-600 shadow-xs'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200 dark:bg-[#333] dark:hover:bg-[#3d3d3d] dark:text-slate-200 dark:border-[#4a4a4a]'
              }`}
              title={
                isModified ? 'O‘zgarishlarni saqlash (Ctrl + S)' : 'Barcha o‘zgarishlar saqlangan'
              }
            >
              {isSaving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                  <span className="hidden sm:inline">Saqlanmoqda...</span>
                </>
              ) : isModified ? (
                <>
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400"></span>
                  </span>
                  <Save className="h-3.5 w-3.5 text-white" />
                  <span>Saqlash</span>
                  <kbd className="hidden lg:inline-flex text-[10px] bg-blue-700 text-blue-100 px-1 py-0.5 rounded border border-blue-500 font-mono font-medium">
                    Ctrl+S
                  </kbd>
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden sm:inline font-medium text-slate-600 dark:text-slate-300">
                    Saqlangan
                  </span>
                  <kbd className="hidden lg:inline-flex text-[10px] bg-slate-100 text-slate-400 dark:bg-[#2b2b2b] dark:text-slate-500 px-1 py-0.5 rounded border border-slate-200 dark:border-[#4a4a4a] font-mono">
                    Ctrl+S
                  </kbd>
                </>
              )}
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownload}
            className="h-8 px-2.5 sm:px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border-slate-200 dark:bg-[#333] dark:hover:bg-[#3d3d3d] dark:text-slate-200 dark:border-[#4a4a4a] shadow-none gap-1.5"
            title="Word faylini yuklab olish"
          >
            <Download className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
            <span className="hidden md:inline">Yuklab olish</span>
          </Button>

          <div className="h-5 w-px bg-slate-200 dark:bg-[#4a4a4a] mx-0.5" />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-8 w-8 p-0 text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md"
            title="Hujjatni yopish va arizaga qaytish"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* ASOSIY OYNA: ONLYOFFICE EDITOR (100% EKRAN) + SLIDE-OVER SHEET */}
      {/* ================================================================= */}
      <div className="flex-1 w-full h-[calc(100vh-48px)] relative bg-[#f3f2f1] dark:bg-[#1f1f1f] overflow-hidden">
        {/* YUKLANMOQDA HOLATI */}
        {isConfigLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white dark:bg-[#1f1f1f] z-20">
            <Loader2 className="h-8 w-8 animate-spin text-[#185abd]" />
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Microsoft Word muharriri yuklanmoqda...
            </p>
          </div>
        )}

        {/* XATOLIK HOLATI */}
        {isConfigError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white p-6 text-center z-20">
            <div className="h-12 w-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <X className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">Hujjatni yuklab bo‘lmadi</h3>
            <p className="text-xs text-slate-500 max-w-sm">
              {configError instanceof Error ? configError.message : 'Server bilan aloqa uzildi'}
            </p>
            <Button size="sm" variant="outline" onClick={onClose} className="mt-2 text-xs">
              Yopish
            </Button>
          </div>
        )}

        {/* ONLYOFFICE DOCUMENT EDITOR (TO'LIQ EKRAN) */}
        {configData && (
          <div className="w-full h-full">
            <DocumentEditor
              id={editorId}
              documentServerUrl={documentServerUrl}
              config={
                {
                  documentType: configData.documentType,
                  token: (configData as { token?: string }).token,
                  document: {
                    ...configData.document,
                    permissions: {
                      comment: true,
                      copy: true,
                      download: true,
                      edit: true,
                      fillForms: true,
                      modifyContentControl: true,
                      modifyFilter: true,
                      print: true,
                      review: true,
                      chat: false,
                      ...configData.document?.permissions,
                    },
                  },
                  editorConfig: {
                    ...configData.editorConfig,
                    mode: configData.editorConfig?.mode || 'edit',
                    lang: configData.editorConfig?.lang || 'ru',
                    customization: {
                      uiTheme: isDark ? 'theme-dark' : 'theme-classic-light',
                      forcesave: !isReadOnlyMode,
                      autosave: !isReadOnlyMode,
                      compactHeader: false,
                      toolbarNoTabs: false,
                      feedback: false,
                      ...configData.editorConfig?.customization,
                    },
                  },
                } as unknown as ComponentProps<typeof DocumentEditor>['config']
              }
              events_onDocumentReady={handleDocumentReady}
              events_onDocumentStateChange={handleDocumentStateChange}
              height="100%"
              width="100%"
            />
          </div>
        )}

        {/* TEZKOR AMALLAR UCHUN KICHIK SUZUVCHI YON TUGMA (AGAR PANEL YOPILGAN BO'LSA) */}
        {(application || detectedCrime) && !isReadOnlyMode && !showQuickActions && (
          <button
            type="button"
            onClick={() => setShowQuickActions(true)}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-30 flex items-center gap-1.5 py-3 px-2 rounded-l-lg bg-white hover:bg-blue-50 text-blue-700 border border-r-0 border-slate-300 shadow-md text-xs font-semibold [writing-mode:vertical-rl] rotate-180 transition-all hover:pr-3 cursor-pointer"
            title="Tezkor amallar panelini ochish"
          >
            <Zap className="h-3.5 w-3.5 rotate-90 text-blue-600" />
            <span>Tezkor amallar</span>
          </button>
        )}

        {/* ================================================================= */}
        {/* SLIDE-OVER SHEET (TEZKOR AMALLAR KICHIK SHEET OYNASI) */}
        {/* ================================================================= */}
        {(application || detectedCrime) && (
          <div
            className={`absolute top-0 right-0 bottom-0 w-80 sm:w-96 z-40 bg-white shadow-2xl border-l border-slate-200 transition-transform duration-300 ease-in-out flex flex-col ${
              showQuickActions ? 'translate-x-0' : 'translate-x-full pointer-events-none'
            }`}
          >
            <QuickActionsPanel
              application={application}
              detectedCrime={detectedCrime}
              onInsert={handleInsertText}
              onClose={() => setShowQuickActions(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
