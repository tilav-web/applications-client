import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Download,
  Edit2,
  FileText,
  Gavel,
  Globe,
  HardDrive,
  History,
  Loader2,
  Paperclip,
  Plus,
  Printer,
  Radar,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldOff,
  Sparkles,
  Trash2,
  TrendingUp,
  UploadCloud,
  Users,
} from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { EntityFinancialEvidenceCards } from '@/components/applications/entity-financial-evidence-cards';
import { SuspectTreeBuilder } from '@/components/applications/suspect-tree-builder';
import { EntityHistorySection } from '@/components/audit/entity-history-section';
import { CaseSolvedDialog } from '@/components/detected-crimes/case-solved-dialog';
import { DetectedCrimePrintDocument } from '@/components/detected-crimes/detected-crime-print-document';
import { CreateWordDialog } from '@/components/documents/create-word-dialog';
import { WatchMatchStrip } from '@/components/watch-notes/watch-match-strip';
import { useF2EditShortcut } from '@/hooks/use-f2-edit-shortcut';
import { useAgentPageController } from '@/lib/agent/page-registry';
import { listReturnPath } from '@/lib/list-return';

const LazyDocumentEditorModal = lazy(() =>
  import('@/components/documents/document-editor-modal').then((m) => ({
    default: m.DocumentEditorModal,
  })),
);
const LazyTemplateGeneratorModal = lazy(() =>
  import('@/components/documents/template-generator-modal').then((m) => ({
    default: m.TemplateGeneratorModal,
  })),
);
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { useCaseSolved } from '@/hooks/use-case-solved';
import { usePermissions } from '@/hooks/use-permissions';
import { usePrintDocument } from '@/hooks/use-print-document';
import { detectedCrimesApi, documentsApi, filesApi } from '@/lib/api';
import { formatDateDMY } from '@/lib/date';
import { invalidateDetectedCrimeQueries } from '@/lib/detected-crime-cache';
import { getErrorMessage } from '@/lib/error';
import { detectedCrimeStatusesActiveQueryOptions } from '@/lib/reference-queries';
import { cn } from '@/lib/utils';
import type { CrimeGravity, DetectedCrimeStatusItem } from '@/types/models';

const GRAVITY_LABELS: Record<CrimeGravity, string> = {
  UNCHA_OGIR_BOLMAGAN: 'Uncha og‘ir bo‘lmagan',
  ORTA_OGIR: 'O‘rta og‘ir',
  OGIR: 'Og‘ir',
  JUDA_OGIR: 'O‘ta og‘ir',
};

const formatCurrency = (amount?: number | string | null) => {
  if (amount === undefined || amount === null || amount === '') return '0 UZS';
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return '0 UZS';
  return `${new Intl.NumberFormat('uz-UZ').format(Math.round(num))} UZS`;
};

const formatDate = (dateStr?: string | null) => {
  if (!dateStr) return '—';
  try {
    return formatDateDMY(dateStr);
  } catch {
    return dateStr;
  }
};

export function DetectedCrimeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { canWrite } = usePermissions();
  useF2EditShortcut(Boolean(canWrite && id), () => navigate(`/detected-crimes/${id}/edit`));

  const [undoOpen, setUndoOpen] = useState(false);
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  const [extendDays, setExtendDays] = useState('30');
  const [extendReason, setExtendReason] = useState('');
  const [prosecutorNumber, setProsecutorNumber] = useState('');

  const [activeEditingDocId, setActiveEditingDocId] = useState<string | null>(null);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [docToDelete, setDocToDelete] = useState<{ id: string; title: string } | null>(null);
  const [wordDialogState, setWordDialogState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'upload';
    file: File | null;
  }>({ isOpen: false, mode: 'create', file: null });
  const wordFileInputRef = useRef<HTMLInputElement>(null);

  const {
    data: item,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['detected-crime', id],
    queryFn: () => detectedCrimesApi.getOne(id as string),
    enabled: Boolean(id),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const printDoc = usePrintDocument(`Bildirgi ${item?.case_number || ''}`.trim());

  const { data: crimeDocuments = [], refetch: refetchDocuments } = useQuery({
    queryKey: ['detected-crime-documents', id],
    queryFn: () => (id ? documentsApi.getByDetectedCrime(id) : []),
    enabled: Boolean(id),
  });

  const createBlankDocMut = useMutation({
    mutationFn: (title?: string) => documentsApi.createBlankForDetectedCrime(id as string, title),
    onSuccess: (newDoc) => {
      toast.success('Yangi Word rasmiy hujjati yaratildi');
      void queryClient.invalidateQueries({ queryKey: ['detected-crime-documents', id] });
      setActiveEditingDocId(newDoc.id);
    },
    onError: (err) => toast.error(`Hujjat yaratishda xatolik: ${getErrorMessage(err)}`),
  });

  const uploadWordMut = useMutation({
    mutationFn: ({ file, title }: { file: File; title?: string }) =>
      documentsApi.uploadForDetectedCrime(id as string, file, title),
    onSuccess: (newDoc) => {
      toast.success('Word hujjati muvaffaqiyatli yuklandi');
      void queryClient.invalidateQueries({ queryKey: ['detected-crime-documents', id] });
      if (newDoc?.id) setActiveEditingDocId(newDoc.id);
    },
    onError: (err) => toast.error(`Word faylini yuklashda xatolik: ${getErrorMessage(err)}`),
  });

  const deleteDocMut = useMutation({
    mutationFn: (docId: string) => documentsApi.delete(docId),
    onSuccess: () => {
      toast.success('Hujjat o‘chirildi');
      setDocToDelete(null);
      void queryClient.invalidateQueries({ queryKey: ['detected-crime-documents', id] });
    },
    onError: (err) => toast.error(`Hujjatni o‘chirishda xatolik: ${getErrorMessage(err)}`),
  });

  const { data: allStatuses = [] } = useQuery(detectedCrimeStatusesActiveQueryOptions());

  const updateStatusMut = useMutation({
    mutationFn: (crime_status_id: string) =>
      detectedCrimesApi.update(id as string, { crime_status_id }),
    onSuccess: async () => {
      await Promise.all(invalidateDetectedCrimeQueries(queryClient, { id, refetchType: 'all' }));
      toast.success('Holat muvaffaqiyatli o‘zgartirildi');
    },
    onError: (err) =>
      toast.error('Holatni o‘zgartirishda xatolik', { description: getErrorMessage(err) }),
  });

  const extendDeadlineMut = useMutation({
    mutationFn: () =>
      detectedCrimesApi.extendDeadline(id as string, {
        extend_days: Number(extendDays) || 30,
        reason: extendReason.trim(),
        prosecutor_approval_number: prosecutorNumber.trim() || undefined,
      }),
    onSuccess: async () => {
      setDeadlineOpen(false);
      setExtendReason('');
      setProsecutorNumber('');
      await Promise.all(invalidateDetectedCrimeQueries(queryClient, { id }));
      toast.success('Protsessual muddat belgilandi / uzaytirildi');
    },
    onError: (err) => toast.error('Xatolik', { description: getErrorMessage(err) }),
  });

  // Qaytarilgach bu yozuv yo'qoladi, shuning uchun jinoyat ishiga o'tiladi
  const undoMutation = useCaseSolved(() => {
    setUndoOpen(false);
    navigate(`/criminal-cases/${item?.criminal_case_id}`);
  });

  useAgentPageController(
    {
      page_id: 'detected_crime_detail',
      title: 'Aniqlangan jinoyat tafsilotlari',
      available_actions: ['refresh', 'open_edit', 'scroll'],
    },
    {
      onRefresh: () => {
        void refetch();
        void refetchDocuments();
        return true;
      },
      onOpenEdit: () => {
        if (!id) return false;
        navigate(`/detected-crimes/${id}/edit`);
        return true;
      },
    },
  );

  const getStatusBadge = (statusItem?: DetectedCrimeStatusItem | null) => {
    const label = statusItem?.name || 'Aniqlangan';
    const color = (statusItem?.color || 'rose').toLowerCase();

    if (color.includes('amber') || color.includes('yellow')) {
      return (
        <Badge className="bg-warning/10 text-warning border-warning/30 gap-1 text-xs py-1 px-3 font-semibold">
          <span className="h-1.5 w-1.5 rounded-full bg-warning inline-block" />
          {label}
        </Badge>
      );
    }
    if (color.includes('emerald') || color.includes('green')) {
      return (
        <Badge className="bg-success/10 text-success border-success/30 gap-1 text-xs py-1 px-3 font-semibold">
          <CheckCircle2 className="h-3 w-3" />
          {label}
        </Badge>
      );
    }
    if (color.includes('red') || color.includes('rose')) {
      return (
        <Badge className="bg-danger/10 text-danger border-danger/30 gap-1 text-xs py-1 px-3 font-semibold">
          <span className="h-1.5 w-1.5 rounded-full bg-danger inline-block" />
          {label}
        </Badge>
      );
    }
    if (color.includes('purple') || color.includes('indigo')) {
      return (
        <Badge className="bg-indigo-500/10 text-indigo-600 border-indigo-500/30 gap-1 text-xs py-1 px-3 font-semibold">
          <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 inline-block" />
          {label}
        </Badge>
      );
    }
    return (
      <Badge className="bg-info/10 text-info border-info/30 gap-1 text-xs py-1 px-3 font-semibold">
        <span className="h-1.5 w-1.5 rounded-full bg-info inline-block" />
        {label}
      </Badge>
    );
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground animate-pulse">
          Aniqlangan jinoyat ma‘lumotlari yuklanmoqda...
        </p>
      </div>
    );
  }

  if (isError || !item) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4 text-center p-6">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive border border-destructive/20">
          <AlertCircle className="h-7 w-7" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-foreground">Ma‘lumot topilmadi</h2>
          <p className="text-xs text-muted-foreground max-w-sm">
            {getErrorMessage(error, 'Yozuv o‘chirilgan yoki tizimda mavjud emas')}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          data-nav-to={listReturnPath('/detected-crimes')}
          onClick={() => navigate(listReturnPath('/detected-crimes'))}
          className="gap-2 text-xs cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Aniqlangan jinoyatlar ro‘yxatiga qaytish
        </Button>
      </div>
    );
  }

  const qualLabel =
    item.qualification_type === 'CRIMINAL'
      ? 'Jinoyat (JK)'
      : item.qualification_type === 'ADMINISTRATIVE'
        ? 'Ma’muriy (MJTK)'
        : 'Tergovga qadar tekshiruvda';

  const fullArticleLabel = item.crime?.article
    ? [
        item.is_attempt_jk25 ? 'JK 25-m.,' : null,
        item.crime.article,
        item.crime_part,
        item.crime_band ? `${item.crime_band}-band` : null,
      ]
        .filter(Boolean)
        .join(' ')
    : item.mjtk_article || null;

  const gravityLabel = item.crime_gravity
    ? GRAVITY_LABELS[item.crime_gravity] || item.crime_gravity
    : item.crime?.gravity
      ? GRAVITY_LABELS[item.crime.gravity]
      : null;

  const suspectCount = item.suspects?.length || 0;
  const repeatCount = (item.suspects || []).filter((s) => s.is_repeat_offender).length;
  const evidenceCount = item.evidences?.length || 0;
  const cluesCount = Array.isArray(item.suspect_tree) ? item.suspect_tree.length : 0;
  const measuresList = Array.isArray(item.measures) ? item.measures : [];
  const prevJiHistory = Array.isArray(item.previous_decision_numbers)
    ? item.previous_decision_numbers
    : [];

  return (
    <div className="w-full space-y-6 pb-16">
      <WatchMatchStrip kind="DETECTED_CRIME" recordId={item.id} />
      {printDoc.printing && (
        <DetectedCrimePrintDocument
          item={item}
          articleLabel={fullArticleLabel}
          qualificationLabel={qualLabel}
        />
      )}
      {/* ===================================================================== */}
      {/* 1. TOP NAVIGATSIYA VA AMALLAR PANELI                                  */}
      {/* ===================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-nav-to={listReturnPath('/detected-crimes')}
          onClick={() => navigate(listReturnPath('/detected-crimes'))}
          className="gap-2 text-muted-foreground hover:text-foreground cursor-pointer -ml-2 self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Aniqlangan jinoyatlar ro‘yxatiga qaytish</span>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && allStatuses.length > 0 && (
            <select
              value={item.crime_status_id || ''}
              onChange={(e) => {
                if (e.target.value) updateStatusMut.mutate(e.target.value);
              }}
              disabled={updateStatusMut.isPending}
              className="h-9 rounded-lg border border-input bg-card px-3 py-1 text-xs shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary font-medium cursor-pointer"
            >
              {allStatuses.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            data-nav-to={`/criminal-cases/${item.criminal_case_id}`}
            onClick={() => navigate(`/criminal-cases/${item.criminal_case_id}`)}
            className="h-9 px-3 text-xs gap-1.5 cursor-pointer"
          >
            <Gavel className="h-3.5 w-3.5 text-primary" />
            <span>Jinoyat ishini ochish</span>
          </Button>

          {canWrite && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeadlineOpen(true)}
              className="h-9 px-3 text-xs gap-1.5 border-border/80 hover:bg-muted cursor-pointer"
            >
              <CalendarClock className="h-3.5 w-3.5 text-warning" />
              <span>Muddat (SLA)</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="h-9 px-3 text-xs gap-1.5 border-border/80 hover:bg-muted cursor-pointer"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin text-primary')} />
            <span className="hidden sm:inline">Yangilash</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={printDoc.start}
            title="Bildirgini rasmiy hujjat (A4) ko‘rinishida chop etish yoki PDF saqlash"
            className="h-9 px-3 text-xs gap-1.5 border-border/80 hover:bg-muted font-medium cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5 text-primary" />
            <span>Chop etish</span>
          </Button>

          {canWrite && (
            <>
              <Button
                type="button"
                size="sm"
                data-nav-to={`/detected-crimes/${item.id}/edit`}
                onClick={() => navigate(`/detected-crimes/${item.id}/edit`)}
                className="h-9 px-3.5 text-xs gap-1.5 font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-2xs cursor-pointer"
              >
                <Edit2 className="h-3.5 w-3.5" />
                <span>Tahrirlash</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setUndoOpen(true)}
                className="h-9 px-3 text-xs gap-1.5 cursor-pointer"
              >
                <ShieldOff className="h-3.5 w-3.5 text-warning" />
                <span>Aniqlangandan qaytarish</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. SARLAVHA BANNERI                                                   */}
      {/* ===================================================================== */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground">
              {item.title}
            </h1>
            <span className="font-mono text-primary text-base sm:text-lg font-bold bg-primary/10 px-2.5 py-0.5 rounded-md border border-primary/20">
              {item.decision_number || item.case_number || 'Kodsiz'}
            </span>
            {item.decision_number && item.case_number && (
              <Badge variant="outline" className="font-mono text-xs">
                {item.case_number}
              </Badge>
            )}
          </div>
          <p className="text-xs sm:text-sm text-muted-foreground">
            {item.committed_at && (
              <>
                Sodir etilgan:{' '}
                <span className="font-semibold text-foreground">
                  {formatDate(item.committed_at)}
                  {item.committed_time_note ? ` (${item.committed_time_note})` : ''}
                </span>{' '}
                &bull;{' '}
              </>
            )}
            Qayd sanasi:{' '}
            <span className="font-semibold text-foreground">{formatDate(item.detected_at)}</span>
            {item.district && (
              <>
                {' '}
                &bull; Hudud:{' '}
                <span className="font-semibold text-foreground">
                  {[
                    item.district.name,
                    item.neighborhood?.name,
                    item.sector ? `${item.sector}-sektor` : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </>
            )}
            {item.deadline_at && (
              <>
                {' '}
                &bull; Muddat (SLA):{' '}
                <span className="font-mono font-bold text-warning">
                  {formatDate(item.deadline_at)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          {getStatusBadge(item.crime_status)}
          <Badge variant="outline" className="font-semibold text-xs py-1 px-3">
            {qualLabel}
          </Badge>
          {fullArticleLabel && (
            <Badge
              variant="outline"
              className="border-primary/30 text-primary font-semibold text-xs py-1 px-3"
            >
              {fullArticleLabel}
            </Badge>
          )}
        </div>
      </div>

      <p className="rounded-lg border border-info/30 bg-info/10 px-3 py-2.5 text-xs text-foreground">
        Modda, hudud, sanalar, fabula, zarar, raqamli izlar va o‘tkazmalar jinoyat ishidan olinadi,
        bu yerda o‘zgartirilmaydi.{' '}
        {canWrite && (
          <Link
            to={`/criminal-cases/${item.criminal_case_id}/edit`}
            className="font-semibold text-primary hover:underline"
          >
            Jinoyat ishini tahrirlash
          </Link>
        )}
      </p>

      {/* ===================================================================== */}
      {/* 2.5. KO'RILGAN CHORALAR VA PROTSESSUAL HARAKATLAR                     */}
      {/* ===================================================================== */}
      {measuresList.length > 0 && (
        <Card className="py-0 gap-0 border-sky-500/30 bg-sky-500/5 shadow-2xs overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-sky-500/20">
            <div className="flex items-center gap-2.5 text-sky-700 dark:text-sky-400">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <CardTitle className="text-base font-bold text-foreground">
                Ko‘rilgan Choralar va Operativ Amallar ({measuresList.length})
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {measuresList.map((m, idx) => (
              <div
                key={m.id || idx}
                className="flex items-start justify-between gap-2 rounded-xl border border-border/70 bg-background p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-foreground flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-success shrink-0" />
                    <span>{m.title}</span>
                  </div>
                  {(m.reference_number || m.notes) && (
                    <div className="text-[11px] text-muted-foreground pl-5">
                      {m.reference_number && (
                        <span className="font-mono font-semibold text-primary mr-2">
                          № {m.reference_number}
                        </span>
                      )}
                      {m.notes}
                    </div>
                  )}
                </div>
                {m.date && (
                  <Badge variant="outline" className="text-[10px] font-mono shrink-0">
                    {formatDate(m.date)}
                  </Badge>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* ===================================================================== */}
      {/* 3. 4 TA KPI KO'RSATKICHLAR BLOKI                                      */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-danger/10 text-danger border border-danger/20 shrink-0">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-xs text-muted-foreground block">Aylanma / Zarar</span>
              <span className="text-sm sm:text-base font-bold text-danger font-mono truncate block">
                {formatCurrency(item.estimated_damage)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-warning/10 text-warning border border-warning/20 shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-xs text-muted-foreground block">Gumonlanuvchilar</span>
              <span className="text-sm sm:text-base font-bold text-foreground font-mono block">
                {suspectCount} nafar{repeatCount > 0 ? ` (${repeatCount} takroriy)` : ''}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-info/10 text-info border border-info/20 shrink-0">
              <FileText className="h-5 w-5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-xs text-muted-foreground block">Rasmiy Word Hujjatlari</span>
              <span className="text-sm sm:text-base font-bold text-foreground font-mono block">
                {crimeDocuments.length} ta .docx
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-success/10 text-success border border-success/20 shrink-0">
              <HardDrive className="h-5 w-5" />
            </div>
            <div className="overflow-hidden">
              <span className="text-xs text-muted-foreground block">Dalillar & Izlar</span>
              <span className="text-sm sm:text-base font-bold text-foreground font-mono block">
                {evidenceCount} dalil • {cluesCount} iz
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ===================================================================== */}
      {/* 4. ASOSIY MAZMUN: 2 USTUNLI TARTIBLI KARTALAR                         */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Karta 1: Hudud, Vaqt, Bildirgi va 1-Shakl Rekvizitlari */}
        <Card className="py-0 gap-0 border-border/80 shadow-2xs flex flex-col min-w-0 overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60">
            <div className="flex items-center gap-2.5 text-danger">
              <Radar className="h-5 w-5 shrink-0" />
              <CardTitle className="text-base font-bold text-foreground">
                Hudud, Vaqt va Bildirgi Rekvizitlari
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Sodir etilgan joy/vaqt, mahalla-sektor va birlamchi qayd ma‘lumotlari
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Sodir Etilgan Sana & Soat:
              </span>
              <p className="font-semibold text-foreground">
                {formatDate(item.committed_at)}
                {item.committed_time_note ? ` • ${item.committed_time_note}` : ''}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Aniqlangan / Qayd Sanasi:
              </span>
              <p className="font-semibold text-foreground">{formatDate(item.detected_at)}</p>
            </div>
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Tuman / Mahalla / Sektor:
              </span>
              <p className="font-semibold text-foreground">
                {[
                  item.district?.name,
                  item.neighborhood?.name,
                  item.sector ? `${item.sector}-sektor` : null,
                ]
                  .filter(Boolean)
                  .join(' • ') || '—'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Stat ID & Hisob Turi:
              </span>
              <p className="font-mono font-bold text-foreground">
                {item.external_stat_id || '—'}
                {item.account_type ? ` (${item.account_type})` : ''}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Bildirgi (Raport) № & Sana:
              </span>
              <p className="font-mono font-bold text-foreground">
                {item.report_number || '—'}
                {item.report_date ? ` (${formatDate(item.report_date)})` : ''}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                KUSP / E-material №:
              </span>
              <p className="font-mono font-bold text-foreground">{item.kusp_number || '—'}</p>
            </div>
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Aniqlash Usuli / Manbasi:
              </span>
              <p className="font-semibold text-foreground">{item.detection_source?.name || '—'}</p>
            </div>
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Aniqlagan Xodim:
              </span>
              <p className="font-semibold text-foreground">
                {item.detected_by
                  ? [item.detected_by.last_name, item.detected_by.first_name]
                      .filter(Boolean)
                      .join(' ') || '—'
                  : '—'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Karta 2: Huquqiy malaka, Tergovchi va Qaror */}
        <Card className="py-0 gap-0 border-border/80 shadow-2xs flex flex-col min-w-0 overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60">
            <div className="flex items-center gap-2.5 text-primary">
              <Scale className="h-5 w-5 shrink-0" />
              <CardTitle className="text-base font-bold text-foreground">
                Huquqiy Malaka, Tergovchi va Qaror
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              JK / MJTK malakasi, tergov organi/tergovchi hamda JI raqami tarixi
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Modda / Qism / Band:
              </span>
              <p className="font-bold text-primary">{fullArticleLabel || '—'}</p>
              {gravityLabel && (
                <span className="text-[11px] text-muted-foreground">{gravityLabel}</span>
              )}
            </div>
            <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Jinoyat Usuli & Platforma:
              </span>
              <p className="font-semibold text-foreground">{item.crime_method?.name || '—'}</p>
              {(item.platform || item.channel_or_source_url) && (
                <p className="font-mono text-[11px] text-muted-foreground truncate mt-0.5 flex items-center gap-1">
                  <Globe className="h-3 w-3 text-primary shrink-0" />
                  <span>
                    {[item.platform, item.channel_or_source_url].filter(Boolean).join(' — ')}
                  </span>
                </p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-muted/30 border border-border/50 sm:col-span-2">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                Tergov Organi va Ish Yurituvidagi Tergovchi / Surishtiruvchi:
              </span>
              <p className="font-semibold text-foreground">
                {item.investigator
                  ? `${item.investigator.position ? `${item.investigator.position}: ` : ''}${item.investigator.full_name}`
                  : 'Tergovchi biriktirilmagan'}
              </p>
              {item.investigating_organ && (
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {item.investigating_organ.name}
                </p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-muted/30 border border-border/50 sm:col-span-2">
              <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-0.5">
                ЖИ / Қарор Рақами:
              </span>
              <p className="font-semibold text-foreground">
                {item.decision_number ? `№ ${item.decision_number}` : '—'}
                {item.decision_date ? ` (${formatDate(item.decision_date)})` : ''}
              </p>
              {(item.card_approval_status || item.investigation_result) && (
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {[
                    item.card_approval_status ? `Kartochka: ${item.card_approval_status}` : null,
                    item.investigation_result ? `Natija: ${item.investigation_result}` : null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              )}
              {prevJiHistory.length > 0 && (
                <div className="mt-2 pt-2 border-t border-border/60 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-info flex items-center gap-1">
                    <History className="h-3 w-3" />
                    Avvalgi JI raqamlari tarixi:
                  </span>
                  {prevJiHistory.map((h, i) => (
                    <div key={i} className="font-mono text-[11px] text-muted-foreground">
                      {h.number} →{' '}
                      <span className="text-foreground font-semibold">{h.replaced_by}</span> (
                      {formatDate(h.replaced_at)})
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ===================================================================== */}
      {/* 5. FABULA (BATAFSIL TAVSIF)                                           */}
      {/* ===================================================================== */}
      {item.description && (
        <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60">
            <div className="flex items-center gap-2.5 text-primary">
              <FileText className="h-5 w-5 shrink-0" />
              <CardTitle className="text-base font-bold text-foreground">
                Holat Fabulasi (Jinoyat Matni)
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 text-xs sm:text-sm whitespace-pre-wrap leading-relaxed text-foreground">
            {item.description}
          </CardContent>
        </Card>
      )}

      {/* ===================================================================== */}
      {/* 6. GUMONLANUVCHILAR / HUQUQBUZARLAR                                   */}
      {/* ===================================================================== */}
      <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 border-b border-border/60">
          <div className="flex items-center gap-2.5 text-primary">
            <Users className="h-5 w-5 shrink-0" />
            <CardTitle className="text-base font-bold text-foreground">
              Gumonlanuvchilar / Huquqbuzarlar ({suspectCount})
            </CardTitle>
          </div>
          <CardDescription className="text-xs">
            Fuqarolar bazasiga bog‘langan shaxslar — ustiga bosib 360° dosyesini ochishingiz mumkin
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 space-y-2.5">
          {item.suspects?.length ? (
            item.suspects.map((s) => (
              <div
                key={s.id || s.citizen_id}
                data-nav-to={`/citizens/${s.citizen_id}`}
                onClick={() => navigate(`/citizens/${s.citizen_id}`)}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 p-3.5 hover:border-primary/50 hover:bg-primary/5 cursor-pointer transition-all group"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                    <span className="group-hover:text-primary group-hover:underline">
                      {s.citizen?.full_name?.trim() || 'Fuqaro'}
                    </span>
                    {s.is_repeat_offender && (
                      <Badge className="bg-danger/15 text-danger border-danger/30 text-[10px] gap-1">
                        <AlertTriangle className="h-3 w-3" />
                        Takroriy shaxs
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {s.citizen?.passport || 'Pasport yo‘q'} &bull;{' '}
                    {s.citizen?.phone_number || 'Tel yo‘q'}
                    {s.citizen?.workplace?.name ? ` • ${s.citizen.workplace.name}` : ''}
                    {s.notes ? ` • Izoh: ${s.notes}` : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[11px]">
                    {s.role_in_crime}
                  </Badge>
                  <Badge variant="secondary" className="text-[11px]">
                    {s.detention_status}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="text-[11px] gap-1 text-primary border-primary/30"
                  >
                    360° Dosye <ArrowRight className="h-3 w-3" />
                  </Badge>
                </div>
              </div>
            ))
          ) : (
            <div className="text-xs text-muted-foreground italic">
              Gumonlanuvchilar hali biriktirilmagan
            </div>
          )}
        </CardContent>
      </Card>

      {/* ===================================================================== */}
      {/* 7. RAQAMLI IZLAR (SUSPECT TREE)                                       */}
      {/* ===================================================================== */}
      {cluesCount > 0 && (
        <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60">
            <div className="flex items-center gap-2.5 text-primary">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <CardTitle className="text-base font-bold text-foreground">
                Raqamli Izlar va Identifikatorlar ({cluesCount})
              </CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <SuspectTreeBuilder value={item.suspect_tree} readOnly />
          </CardContent>
        </Card>
      )}

      <EntityFinancialEvidenceCards transfers={item.transfers} damages={item.damages} />

      {/* ===================================================================== */}
      {/* 7.5. RASMIY WORD HUJJATLARI (.DOCX / ONLYOFFICE)                      */}
      {/* ===================================================================== */}
      <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 border-b border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 text-info">
              <FileText className="h-5 w-5 shrink-0" />
              <CardTitle className="text-base font-bold text-foreground">
                Rasmiy Word Hujjatlari ({crimeDocuments.length})
              </CardTitle>
            </div>
            <CardDescription className="text-xs">
              Bildirgi, bayonnoma, qaror va boshqa .docx hujjatlarini yaratish, yuklash va
              ONLYOFFICE da tahrirlash
            </CardDescription>
          </div>

          {canWrite && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={wordFileInputRef}
                type="file"
                accept=".docx,.doc"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setWordDialogState({ isOpen: true, mode: 'upload', file });
                  }
                  e.target.value = '';
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => wordFileInputRef.current?.click()}
                className="h-8 text-xs gap-1.5 cursor-pointer"
              >
                <UploadCloud className="h-3.5 w-3.5 text-info" />
                <span>.docx yuklash</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setWordDialogState({ isOpen: true, mode: 'create', file: null })}
                className="h-8 text-xs gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-info" />
                <span>Bo‘sh Word</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setIsTemplateModalOpen(true)}
                className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Shablondan yaratish</span>
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          {crimeDocuments.length > 0 ? (
            <div className="space-y-2.5">
              {crimeDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-info/10 text-info">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-foreground truncate">
                        {doc.title || doc.file_name}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Badge variant="outline" className="text-[10px] h-4 px-1 py-0 font-normal">
                          v{doc.version || 1}
                        </Badge>
                        <span>&bull;</span>
                        <span>{formatDate(doc.updated_at || doc.created_at)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canWrite && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setActiveEditingDocId(doc.id)}
                        className="h-7 px-2.5 text-xs font-semibold bg-[#185abd] hover:bg-[#12448f] text-white gap-1 cursor-pointer shadow-2xs"
                        title="ONLYOFFICE da ochish, tahrirlash va saqlash"
                      >
                        <Edit2 className="h-3 w-3" />
                        <span>Tahrirlash</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        window.open(
                          documentsApi.getFileUrl(doc.id),
                          '_blank',
                          'noopener,noreferrer',
                        )
                      }
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                      title="Yuklab olish"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    {canWrite && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setDocToDelete({ id: doc.id, title: doc.title || doc.file_name })
                        }
                        className="h-7 w-7 p-0 text-danger hover:text-danger/80 hover:bg-danger/10 cursor-pointer"
                        title="O‘chirish"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-7 border border-dashed rounded-xl text-center space-y-2 bg-muted/10">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-info/10 text-info">
                <FileText className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                Hozircha Word hujjati biriktirilmagan
              </p>
              <p className="text-xs text-muted-foreground max-w-md">
                Yangi rasmiy Word (.docx) hujjat yaratishingiz yoki kompyuteringizdan mavjud faylni
                yuklab ONLYOFFICE ichida tahrirlashingiz mumkin.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ===================================================================== */}
      {/* 8. ASHYOVIY VA RAQAMLI DALILLAR                                       */}
      {/* ===================================================================== */}
      <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 border-b border-border/60">
          <div className="flex items-center gap-2.5 text-primary">
            <HardDrive className="h-5 w-5 shrink-0" />
            <CardTitle className="text-base font-bold text-foreground">
              Olib Qo‘yilgan Ashyoviy va Raqamli Dalillar ({evidenceCount})
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5 space-y-2.5">
          {item.evidences?.length ? (
            item.evidences.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/20 px-3.5 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div>
                    <span className="font-semibold text-foreground">{ev.title}</span>
                    {ev.identifier_value && (
                      <span className="ml-2 font-mono text-[11px] font-bold text-primary">
                        {ev.identifier_value}
                      </span>
                    )}
                  </div>
                  {ev.notes && <div className="text-[11px] text-muted-foreground">{ev.notes}</div>}
                </div>
                <div className="flex items-center gap-2">
                  {ev.file_key && (
                    <a
                      href={filesApi.getViewUrl({ key: ev.file_key })}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline bg-primary/10 px-2.5 py-1 rounded-md"
                    >
                      <Paperclip className="h-3 w-3" />
                      {ev.file_name || 'Faylni ko‘rish'}
                    </a>
                  )}
                  <Badge variant="outline" className="text-[10px]">
                    {ev.evidence_type}
                  </Badge>
                </div>
              </div>
            ))
          ) : (
            <div className="text-xs text-muted-foreground italic">Dalillar kiritilmagan</div>
          )}
        </CardContent>
      </Card>

      {/* PROTSESSUAL MUDDATNI (SLA) UZAYTIRISH DIALOGI */}
      <Dialog open={deadlineOpen} onOpenChange={setDeadlineOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-warning" />
              Protsessual muddatni belgilash / uzaytirish
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tergovga qadar tekshiruv yoki tergov muddatini uzaytirish sababi va prokuror ruxsat
              raqamini kiriting.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Necha kunga (1–365)</label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={extendDays}
                  onChange={(e) => setExtendDays(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Prokuror ruxsati №</label>
                <Input
                  placeholder="Ixtiyoriy..."
                  value={prosecutorNumber}
                  onChange={(e) => setProsecutorNumber(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold">Asos / Sabab *</label>
              <Input
                placeholder="Masalan: Ekspertiza xulosasi kutilmoqda (JPK 329-m.)"
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeadlineOpen(false)}>
              Bekor qilish
            </Button>
            <Button
              size="sm"
              disabled={!extendReason.trim() || extendDeadlineMut.isPending}
              loading={extendDeadlineMut.isPending}
              onClick={() => extendDeadlineMut.mutate()}
            >
              Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CaseSolvedDialog
        open={undoOpen}
        onOpenChange={setUndoOpen}
        count={1}
        isLoading={undoMutation.isPending}
        onConfirm={() =>
          undoMutation.mutate({
            payload: { mode: 'ids', ids: [item.criminal_case_id] },
            solved: false,
          })
        }
      />

      <ConfirmDialog
        open={!!docToDelete}
        onOpenChange={(open) => !open && setDocToDelete(null)}
        title="Word hujjatini o‘chirish"
        description={`«${docToDelete?.title || ''}» hujjatini o‘chirishni tasdiqlaysizmi?`}
        variant="destructive"
        isLoading={deleteDocMut.isPending}
        onConfirm={() => {
          if (docToDelete) deleteDocMut.mutate(docToDelete.id);
        }}
      />

      <CreateWordDialog
        isOpen={wordDialogState.isOpen}
        fileToUpload={wordDialogState.file}
        applicationNumber={item.case_number}
        isLoading={createBlankDocMut.isPending || uploadWordMut.isPending}
        onClose={() => setWordDialogState((prev) => ({ ...prev, isOpen: false, file: null }))}
        onSubmit={async (title, file) => {
          if (wordDialogState.mode === 'upload' && file) {
            await uploadWordMut.mutateAsync({ file, title });
          } else {
            await createBlankDocMut.mutateAsync(title);
          }
          setWordDialogState((prev) => ({ ...prev, isOpen: false, file: null }));
        }}
      />

      {id && <EntityHistorySection entityType="detected_crime" entityId={id} />}

      {isTemplateModalOpen && (
        <Suspense fallback={null}>
          <LazyTemplateGeneratorModal
            isOpen={isTemplateModalOpen}
            onClose={() => setIsTemplateModalOpen(false)}
            detectedCrimeId={item.id}
            caseNumber={item.decision_number || item.case_number}
            onSuccess={(newDocId) => {
              void refetchDocuments();
              setActiveEditingDocId(newDocId);
            }}
          />
        </Suspense>
      )}

      {Boolean(activeEditingDocId) && (
        <Suspense fallback={null}>
          <LazyDocumentEditorModal
            documentId={activeEditingDocId}
            detectedCrime={item}
            isOpen={!!activeEditingDocId}
            onClose={() => setActiveEditingDocId(null)}
            onSaved={() => void refetchDocuments()}
          />
        </Suspense>
      )}
    </div>
  );
}
