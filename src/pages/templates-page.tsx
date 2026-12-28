import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Edit3,
  Eye,
  FileCode2,
  FileText,
  Layers,
  Loader2,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';

import { CreateTemplateDialog } from '@/components/templates/create-template-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { oneOf, useUrlFilter, useUrlTextFilter } from '@/hooks/use-list-url';
import { usePermissions } from '@/hooks/use-permissions';
import { useAgentPageController } from '@/lib/agent/page-registry';
import {
  type DocumentTemplateRecord,
  getTemplateScopeMeta,
  TEMPLATE_SCOPE_OPTIONS,
  templatesApi,
  type TemplateScope,
} from '@/lib/api';

const LazyTemplateEditorModal = lazy(() =>
  import('@/components/templates/template-editor-modal').then((m) => ({
    default: m.TemplateEditorModal,
  })),
);

const EMPTY_TEMPLATES: DocumentTemplateRecord[] = [];

export function TemplatesPage() {
  const queryClient = useQueryClient();
  const { isAdmin, canWrite } = usePermissions();
  const [script, setScript] = useUrlFilter<'lotin' | 'krill'>('script', {
    defaultValue: 'lotin',
    parse: oneOf('lotin', 'krill'),
  });
  const [activeScope, setActiveScope] = useUrlFilter<TemplateScope | 'all'>('scope', {
    defaultValue: 'all',
    parse: oneOf('all', ...TEMPLATE_SCOPE_OPTIONS.map((opt) => opt.value)),
  });
  const [search, setSearch, debouncedSearch, commitSearch] = useUrlTextFilter('search', 250);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [testingTemplateId, setTestingTemplateId] = useState<string | null>(null);
  const [templateToDelete, setTemplateToDelete] = useState<{ id: string; title: string } | null>(
    null,
  );

  const { data: allTemplates = EMPTY_TEMPLATES, isLoading } = useQuery({
    queryKey: ['templates', script, debouncedSearch],
    queryFn: () =>
      templatesApi.getAll({
        script,
        search: debouncedSearch.trim() || undefined,
      }),
    staleTime: 60_000,
  });

  const scopeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: allTemplates.length };
    for (const opt of TEMPLATE_SCOPE_OPTIONS) {
      counts[opt.value] = 0;
    }
    for (const tpl of allTemplates) {
      const sc = tpl.template_scope || 'APPLICATION_SINGLE';
      counts[sc] = (counts[sc] || 0) + 1;
    }
    return counts;
  }, [allTemplates]);

  const templates = useMemo(() => {
    if (activeScope === 'all') return allTemplates;
    return allTemplates.filter((t) => (t.template_scope || 'APPLICATION_SINGLE') === activeScope);
  }, [allTemplates, activeScope]);

  useAgentPageController(
    {
      page_id: 'templates',
      title: 'Hujjat shablonlari',
      available_tabs: ['lotin', 'krill'],
      available_actions: ['refresh', 'clear_filters', 'filter_table', 'switch_tab', 'open_create'],
    },
    {
      onRefresh: () => {
        void queryClient.invalidateQueries({ queryKey: ['templates'] });
        return true;
      },
      onClearFilters: () => {
        commitSearch('');
        setActiveScope('all');
        return true;
      },
      onApplyFilters: (filters) => {
        if (typeof filters.search === 'string') {
          commitSearch(filters.search);
          return true;
        }
        return false;
      },
      onSwitchTab: (tabId) => {
        if (tabId === 'lotin' || tabId === 'krill') {
          setScript(tabId);
          return true;
        }
        return false;
      },
      onOpenCreate: () => {
        if (!canWrite) return false;
        setIsCreateOpen(true);
        return true;
      },
    },
  );

  const deleteMutation = useMutation({
    mutationFn: (id: string) => templatesApi.delete(id),
    onSuccess: () => {
      toast.success('Shablon o‘chirildi');
      void queryClient.invalidateQueries({ queryKey: ['templates'] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Xatolik yuz berdi';
      toast.error('O‘chirishda xatolik: ' + msg);
    },
  });

  const handleTestGenerate = async (tpl: DocumentTemplateRecord) => {
    setTestingTemplateId(tpl.id);
    try {
      const blob = await templatesApi.testGenerate(tpl.id, { script });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sinov_${script}_${tpl.file_name}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success('Namunaviy ma’lumotlar bilan to‘ldirilgan Word hujjati yuklab olindi!');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Xatolik';
      toast.error('Sinov generatsiyasida xatolik: ' + msg);
    } finally {
      setTestingTemplateId(null);
    }
  };

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-foreground">
            <FileCode2 className="h-6 w-6 text-primary" />
            Hujjat Shablonlari Boshqaruvi
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            1 talik protsessual hujjatlar hamda 10–500 ta yozuvli yig‘ma tahliliy Word shablonlar
            markazi
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          {/* Script Toggle */}
          <div className="flex rounded-lg border border-border p-0.5 bg-muted/40">
            <button
              onClick={() => setScript('lotin')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                script === 'lotin'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Lotin
            </button>
            <button
              onClick={() => setScript('krill')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                script === 'krill'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Кирилл
            </button>
          </div>

          {canWrite && (
            <Button size="sm" onClick={() => setIsCreateOpen(true)} className="gap-1.5 shadow-sm">
              <Plus className="w-4 h-4" />
              Yangi Shablon
            </Button>
          )}
        </div>
      </div>

      {/* 5 Template Scope Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveScope('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
            activeScope === 'all'
              ? 'bg-primary text-primary-foreground border-primary shadow-xs'
              : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/40'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Barchasi</span>
          <span className="text-[10px] opacity-80 font-mono">({scopeCounts.all || 0})</span>
        </button>

        {TEMPLATE_SCOPE_OPTIONS.map((opt) => {
          const isActive = activeScope === opt.value;
          const cnt = scopeCounts[opt.value] || 0;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setActiveScope(opt.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                isActive
                  ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                  : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted/40'
              }`}
            >
              <span>{opt.shortLabel}</span>
              <span className="text-[10px] opacity-80 font-mono">({cnt})</span>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative w-full md:w-96">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Shablon nomi, toifasi yoki tavsifini qidirish..."
            className="pl-8 h-9 text-xs bg-background"
          />
        </div>
        <p className="text-xs text-muted-foreground hidden sm:block">
          Ko‘rsatilmoqda: <span className="font-semibold text-foreground">{templates.length}</span>{' '}
          ta shablon
        </p>
      </div>

      {/* Templates Grid */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Shablonlar yuklanmoqda...</p>
        </div>
      ) : templates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-12 text-center bg-card/50">
          <FileText className="w-12 h-12 mx-auto text-muted-foreground/40 mb-3" />
          <h3 className="text-base font-semibold text-foreground">
            Ushbu bo‘limda hozircha shablonlar yo‘q
          </h3>
          <p className="text-xs text-muted-foreground max-w-md mx-auto mt-1 mb-4">
            Yangi shablon yaratish yoki .docx formatidagi namunaviy faylni yuklash orqali tizimni
            to‘ldirishingiz mumkin.
          </p>
          {canWrite && (
            <Button size="sm" onClick={() => setIsCreateOpen(true)} className="gap-1.5">
              <Plus className="w-4 h-4" />
              Shablon qo‘shish
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => {
            const displayTitle =
              script === 'krill' && tpl.title_krill ? tpl.title_krill : tpl.title;
            const tagsList =
              script === 'krill' && tpl.available_tags_krill?.length
                ? tpl.available_tags_krill
                : tpl.available_tags;
            const tagsCount = Array.isArray(tagsList) ? tagsList.length : 0;
            const isTesting = testingTemplateId === tpl.id;
            const scopeMeta = getTemplateScopeMeta(tpl.template_scope);

            return (
              <Card
                key={tpl.id}
                className="hover:shadow-md transition-all duration-200 border-border/80 flex flex-col justify-between"
              >
                <CardHeader className="p-4 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant="outline"
                      className={`text-[10px] px-2 py-0.5 font-semibold ${scopeMeta.badgeClass}`}
                    >
                      {scopeMeta.shortLabel}
                    </Badge>
                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Tag className="w-3 h-3 text-primary" />
                      <span>{tagsCount} ta teg</span>
                    </div>
                  </div>
                  <h3 className="font-semibold text-sm mt-2.5 text-foreground line-clamp-1 leading-snug">
                    {displayTitle}
                  </h3>
                  {tpl.description && (
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                      {tpl.description}
                    </p>
                  )}
                </CardHeader>

                <CardContent className="p-4 pt-1 pb-3 text-[11px] text-muted-foreground space-y-1">
                  {tpl.category && (
                    <div className="flex items-center justify-between">
                      <span>Toifa:</span>
                      <span className="font-medium text-foreground/90">{tpl.category}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span>Alifbo variantlari:</span>
                    <span className="font-medium text-foreground/85">
                      {tpl.file_key_krill ? 'Lotin + Kirill' : 'Lotin (Avto-Kirill)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Hajmi / Versiya:</span>
                    <span>
                      {(Number(tpl.file_size) / 1024).toFixed(1)} KB • v{tpl.version}
                    </span>
                  </div>
                </CardContent>

                <CardFooter className="p-3 bg-muted/20 border-t border-border/60 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleTestGenerate(tpl)}
                      disabled={isTesting}
                      className="h-7 px-2 text-xs text-muted-foreground hover:text-primary gap-1"
                      title="Namunaviy ma’lumotlar bilan to‘ldirilgan Word ni yuklab ko‘rish"
                    >
                      {isTesting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Eye className="w-3 h-3" />
                      )}
                      <span className="hidden sm:inline">Sinash</span>
                    </Button>

                    {isAdmin && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setTemplateToDelete({ id: tpl.id, title: tpl.title })}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        title="O‘chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>

                  <Button
                    variant="default"
                    size="sm"
                    onClick={() => setEditingTemplateId(tpl.id)}
                    className="h-7 px-3 text-xs gap-1.5 shadow-sm"
                  >
                    <Edit3 className="w-3 h-3" />
                    {canWrite ? 'Tahrirlash' : 'Ko‘rish'}
                  </Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Dialog */}
      <CreateTemplateDialog
        isOpen={isCreateOpen}
        initialScope={activeScope === 'all' ? 'APPLICATION_SINGLE' : activeScope}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={(newTpl) => {
          void queryClient.invalidateQueries({ queryKey: ['templates'] });
          setEditingTemplateId(newTpl.id);
        }}
      />

      {/* Template Editor Modal */}
      {Boolean(editingTemplateId) && (
        <Suspense fallback={null}>
          <LazyTemplateEditorModal
            templateId={editingTemplateId}
            initialVariant={script}
            isOpen={!!editingTemplateId}
            onClose={() => setEditingTemplateId(null)}
            onSaved={() => {
              void queryClient.invalidateQueries({ queryKey: ['templates'] });
            }}
          />
        </Suspense>
      )}

      {/* Confirm Delete */}
      <ConfirmDialog
        open={!!templateToDelete}
        onOpenChange={(open) => !open && setTemplateToDelete(null)}
        title="Shablonni o‘chirish"
        description={
          templateToDelete ? (
            <span>
              Haqiqatan ham{' '}
              <strong className="text-foreground font-semibold">"{templateToDelete.title}"</strong>{' '}
              nomli shablonni tizimdan o‘chirmoqchimisiz?
            </span>
          ) : (
            ''
          )
        }
        confirmText="Ha, o‘chirilsin"
        cancelText="Bekor qilish"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (templateToDelete) {
            deleteMutation.mutate(templateToDelete.id, {
              onSettled: () => setTemplateToDelete(null),
            });
          }
        }}
      />
    </div>
  );
}
export default TemplatesPage;
