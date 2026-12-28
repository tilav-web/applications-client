import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  FileCheck2,
  FileStack,
  FileText,
  History,
  Loader2,
  Pencil,
  Plus,
  Search,
  SquarePen,
  Trash2,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import { AppealsReportDialog } from '@/components/regional-summaries/appeals-report-dialog';
import { SummaryEditDialog } from '@/components/regional-summaries/summary-edit-dialog';
import { SummaryEnrichDialog } from '@/components/regional-summaries/summary-enrich-dialog';
import { SummaryUploadDialog } from '@/components/regional-summaries/summary-upload-dialog';
import { formatFileSize, saveBlob } from '@/components/regional-summaries/summary-utils';
import { SummaryVersionsDialog } from '@/components/regional-summaries/summary-versions-dialog';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { PaginationBar } from '@/components/ui/pagination-bar';
import { toast } from '@/components/ui/sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { usePermissions } from '@/hooks/use-permissions';
import { useUrlParam, useUrlText } from '@/hooks/use-url-param';
import { useUrlDate } from '@/hooks/use-url-period';
import { regionalSummariesApi, type RegionalSummaryItem } from '@/lib/api';
import { formatDateDMY, formatDateTimeDMY } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { parseId, parsePage } from '@/lib/url-parsers';

// Og'ir ONLYOFFICE modali faqat ochilganda yuklanadi
const LazyDocumentEditorModal = lazy(() =>
  import('@/components/documents/document-editor-modal').then((m) => ({
    default: m.DocumentEditorModal,
  })),
);

const EMPTY_ITEMS: RegionalSummaryItem[] = [];
const EMPTY_UPLOADERS: Array<{ id: string; name: string }> = [];
const PAGE_LIMIT = 20;

export function RegionalSummariesPage() {
  const queryClient = useQueryClient();
  const { isAdmin } = usePermissions();

  // Filtrlar URL'da: "Ortga" oldingisini qaytaradi
  const [page, setPage] = useUrlParam('page', 1, { parse: parsePage });
  const resets = ['page'];
  const {
    text: search,
    setText: setSearch,
    committed: committedSearch,
  } = useUrlText('search', { resets, delay: 300 });
  const [dateFrom, setDateFrom] = useUrlDate('date_from', { resets });
  const [dateTo, setDateTo] = useUrlDate('date_to', { resets });
  const [uploaderId, setUploaderId] = useUrlParam('uploader_id', '', { resets, parse: parseId });

  const [uploadOpen, setUploadOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  // Ochiq hujjat URL'da (?doc=<id>): reload'da qayta ochiladi, brauzer "orqaga" tugmasi
  // bosh sahifaga emas, svodkalar ro'yxatiga qaytaradi.
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const editorId = searchParams.get('doc');
  const openEditor = useCallback(
    (id: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('doc', id);
          return next;
        },
        { state: { rsEditorPushed: true } },
      );
    },
    [setSearchParams],
  );
  const [versionsFor, setVersionsFor] = useState<RegionalSummaryItem | null>(null);
  const [editFor, setEditFor] = useState<RegionalSummaryItem | null>(null);
  const [deleteFor, setDeleteFor] = useState<RegionalSummaryItem | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [enrichFor, setEnrichFor] = useState<RegionalSummaryItem | null>(null);
  const delayedRefreshRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const params = useMemo(
    () => ({
      page,
      limit: PAGE_LIMIT,
      search: committedSearch.trim() || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      uploader_id: isAdmin && uploaderId ? uploaderId : undefined,
    }),
    [page, committedSearch, dateFrom, dateTo, uploaderId, isAdmin],
  );

  const { data, isLoading, isFetching, isError } = useQuery({
    queryKey: queryKeys.regionalSummaries.list(params),
    queryFn: () => regionalSummariesApi.list(params),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const { data: uploaders = EMPTY_UPLOADERS } = useQuery({
    queryKey: queryKeys.regionalSummaries.uploaders,
    queryFn: regionalSummariesApi.uploaders,
    enabled: isAdmin,
    staleTime: 5 * 60_000,
  });

  const items = data?.data ?? EMPTY_ITEMS;
  const meta = data?.meta;
  const totalPages = meta?.total_pages ?? 1;

  const invalidateAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.regionalSummaries.all });
  }, [queryClient]);

  const handleUpload = async (payload: { file: File; title: string; summary_date: string }) => {
    try {
      await regionalSummariesApi.upload(payload);
    } catch (err) {
      throw new Error(getErrorMessage(err, 'Yuklashda xatolik yuz berdi'), { cause: err });
    }
    toast.success('Svodka yuklandi');
    setUploadOpen(false);
    setPage(1, { replace: true });
    invalidateAll();
  };

  const updateMutation = useMutation({
    mutationFn: (vars: { id: string; title: string; summary_date: string }) =>
      regionalSummariesApi.update(vars.id, {
        title: vars.title,
        summary_date: vars.summary_date,
      }),
    onSuccess: () => {
      toast.success('Svodka yangilandi');
      setEditFor(null);
      invalidateAll();
    },
    onError: (err: unknown) => toast.error(getErrorMessage(err, 'Saqlashda xatolik')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => regionalSummariesApi.remove(id),
    onSuccess: () => {
      toast.success('Svodka o‘chirildi');
      invalidateAll();
    },
    onError: (err: unknown) => toast.error(getErrorMessage(err, 'O‘chirishda xatolik')),
    onSettled: () => setDeleteFor(null),
  });

  const handleDownloadCurrent = async (item: RegionalSummaryItem) => {
    setDownloadingId(item.id);
    try {
      const blob = await regionalSummariesApi.downloadVersion(item.id, item.current_version);
      saveBlob(blob, item.file_name || `${item.title}.docx`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Yuklab olishda xatolik'));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleEditorClose = useCallback(() => {
    // Ro'yxatdan ochilgan bo'lsa tarixdagi yozuvni qaytaramiz (orqaga = ro'yxat);
    // to'g'ridan-to'g'ri havola/reload orqali ochilgan bo'lsa parametrni olib tashlaymiz.
    if ((location.state as { rsEditorPushed?: boolean } | null)?.rsEditorPushed) {
      void navigate(-1);
    } else {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('doc');
          return next;
        },
        { replace: true },
      );
    }
  }, [location.state, navigate, setSearchParams]);

  // Muharrir qanday yopilmasin (X tugmasi yoki brauzer "orqaga"), ro'yxatni yangilaymiz.
  // ONLYOFFICE versiyani server tomonda biroz kechikib yozadi: darhol va 5 soniyadan keyin.
  const prevEditorIdRef = useRef(editorId);
  useEffect(() => {
    const wasOpen = prevEditorIdRef.current !== null;
    prevEditorIdRef.current = editorId;
    if (!wasOpen || editorId !== null) return;
    invalidateAll();
    if (delayedRefreshRef.current) clearTimeout(delayedRefreshRef.current);
    delayedRefreshRef.current = setTimeout(() => {
      delayedRefreshRef.current = null;
      invalidateAll();
    }, 5000);
  }, [editorId, invalidateAll]);

  useEffect(
    () => () => {
      if (delayedRefreshRef.current) clearTimeout(delayedRefreshRef.current);
    },
    [],
  );

  return (
    <div className="container mx-auto space-y-4 p-4 md:p-6">
      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <FileStack className="h-6 w-6 text-primary" />
            Viloyat svodkasi
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isAdmin
              ? 'Barcha xodimlar yuklagan svodkalar'
              : 'Siz yuklagan svodkalar. Har bir saqlash yangi versiya sifatida saqlanadi.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={() => setReportOpen(true)}
          >
            <FileText className="h-4 w-4" />
            Murojaatlar hisoboti
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => setUploadOpen(true)}>
            <Plus className="h-4 w-4" />
            Yangi svodka
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Sarlavha bo‘yicha qidirish..."
            className="h-9 bg-background pl-8 text-xs"
            aria-label="Sarlavha bo‘yicha qidirish"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="rs-date-from" className="text-[11px] text-muted-foreground">
            Sanadan
          </label>
          <Input
            id="rs-date-from"
            type="date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 w-40 text-xs"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="rs-date-to" className="text-[11px] text-muted-foreground">
            Sanagacha
          </label>
          <Input
            id="rs-date-to"
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 w-40 text-xs"
          />
        </div>
        {isAdmin && (
          <div className="space-y-1">
            <label htmlFor="rs-uploader" className="text-[11px] text-muted-foreground">
              Yuklagan xodim
            </label>
            <select
              id="rs-uploader"
              value={uploaderId}
              onChange={(e) => setUploaderId(e.target.value)}
              className="h-9 w-56 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="">Barcha xodimlar</option>
              {uploaders.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {isFetching && !isLoading && <Loader2 className="mb-2 h-4 w-4 animate-spin text-primary" />}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Sarlavha</TableHead>
              <TableHead>Svodka sanasi</TableHead>
              <TableHead>Yuklagan</TableHead>
              <TableHead>Tuman</TableHead>
              <TableHead>Versiya</TableHead>
              <TableHead>Yangilangan</TableHead>
              <TableHead className="text-right">Amallar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center">
                  <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />
                </TableCell>
              </TableRow>
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-sm text-destructive">
                  Ro‘yxatni yuklab bo‘lmadi
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  Svodkalar topilmadi
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id} className="[content-visibility:auto]">
                  <TableCell className="max-w-[320px]">
                    <button
                      type="button"
                      onClick={() => openEditor(item.id)}
                      className="block max-w-full cursor-pointer truncate text-left text-sm font-medium text-primary hover:underline"
                      title={item.title}
                    >
                      {item.title}
                    </button>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatDateDMY(item.summary_date)}
                  </TableCell>
                  <TableCell className="text-xs">{item.uploader_name || '—'}</TableCell>
                  <TableCell className="text-xs">{item.uploader_district || '—'}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    v{item.current_version}
                    <span className="ml-1 text-muted-foreground">
                      ({formatFileSize(item.size)})
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {formatDateTimeDMY(item.updated_at)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Tahrirlash (Word)"
                        aria-label="Tahrirlash"
                        onClick={() => openEditor(item.id)}
                      >
                        <SquarePen className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Versiyalar tarixi"
                        aria-label="Versiyalar"
                        onClick={() => setVersionsFor(item)}
                      >
                        <History className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Joriy versiyani yuklab olish"
                        aria-label="Yuklab olish"
                        disabled={downloadingId === item.id}
                        onClick={() => void handleDownloadCurrent(item)}
                      >
                        {downloadingId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-primary hover:text-primary"
                        title="Svodkadan bo‘lim yuklash (arizalar tizim ma’lumotlari bilan)"
                        aria-label="Svodkadan bo‘lim yuklash"
                        onClick={() => setEnrichFor(item)}
                      >
                        <FileCheck2 className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title="Sarlavha va sanani o‘zgartirish"
                        aria-label="Ma’lumotlarni o‘zgartirish"
                        onClick={() => setEditFor(item)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        title="O‘chirish"
                        aria-label="O‘chirish"
                        onClick={() => setDeleteFor(item)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <PaginationBar
          page={page}
          totalPages={totalPages}
          total={meta?.total ?? 0}
          limit={PAGE_LIMIT}
          hasNextPage={page < totalPages}
          hasPreviousPage={page > 1}
          onPageChange={setPage}
          isLoading={isFetching}
        />
      </div>

      {uploadOpen && (
        <SummaryUploadDialog onClose={() => setUploadOpen(false)} onSubmit={handleUpload} />
      )}
      {reportOpen && <AppealsReportDialog onClose={() => setReportOpen(false)} />}
      {enrichFor && <SummaryEnrichDialog summary={enrichFor} onClose={() => setEnrichFor(null)} />}
      {versionsFor && (
        <SummaryVersionsDialog summary={versionsFor} onClose={() => setVersionsFor(null)} />
      )}
      {editFor && (
        <SummaryEditDialog
          summary={editFor}
          isSaving={updateMutation.isPending}
          onClose={() => setEditFor(null)}
          onSubmit={(p) => updateMutation.mutate({ id: editFor.id, ...p })}
        />
      )}
      <ConfirmDialog
        open={deleteFor !== null}
        onOpenChange={(open) => !open && setDeleteFor(null)}
        title="Svodkani o‘chirish"
        description={`“${deleteFor?.title ?? ''}” svodkasi ro‘yxatdan o‘chiriladi. Fayllarning barcha versiyalari arxivda saqlanib qoladi.`}
        confirmText="Ha, o‘chirish"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteFor && deleteMutation.mutate(deleteFor.id)}
      />

      {editorId && (
        <Suspense fallback={null}>
          <LazyDocumentEditorModal
            documentId={editorId}
            isOpen
            onClose={handleEditorClose}
            loadConfig={regionalSummariesApi.getConfig}
            buildDownloadUrl={regionalSummariesApi.getFileUrl}
            queryKeyPrefix="regional-summary-config"
            configStaleTime={0}
          />
        </Suspense>
      )}
    </div>
  );
}

export default RegionalSummariesPage;
