import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Network,
  RotateCcw,
  Upload,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  type FlowCommitResult,
  type FlowEdgeView,
  type FlowEditField,
  flowImportApi,
  type FlowImportBatchRow,
  type FlowImportInput,
  type FlowIssue,
  type FlowPreviewResult,
} from '@/lib/api/flow-import';
import { getErrorMessage } from '@/lib/error';
import { cn } from '@/lib/utils';

import { EdgeRow } from './edge-row';
import {
  buildFlowTree,
  defaultAssignments,
  EMPTY_EDGES,
  formatAmount,
  formatCard,
  OCR_LOW,
} from './flow-import-utils';
import { FlowTree } from './flow-tree';
import { PdfSourceView } from './pdf-source-view';
import {
  type EdgeFilter,
  IssuesList,
  OwnersTable,
  RegistryTable,
  RootsPanel,
  SummaryBar,
} from './review-panels';
import { type CellMark, SourceGrid } from './source-grid';

const EMPTY_ISSUES: FlowIssue[] = [];
const EMPTY_RECTS: Array<{
  rect: [number, number, number, number, number];
  label: string;
  low: boolean;
}> = [];
const EMPTY_BATCHES: FlowImportBatchRow[] = [];
const MAX_FILE_BYTES = 80 * 1024 * 1024;

type Step = 'upload' | 'review' | 'done';
type SideTab = 'edges' | 'owners' | 'registry' | 'issues';

interface InputState {
  edits: Record<string, { edgeId: string; field: FlowEditField; value: string | null }>;
  excluded: string[];
  decisions: Record<string, string>;
  rootAssignments: Record<string, string | null>;
}

const EMPTY_INPUT: InputState = { edits: {}, excluded: [], decisions: {}, rootAssignments: {} };

function toApiInput(s: InputState): FlowImportInput {
  return {
    edits: Object.values(s.edits),
    excludedEdgeIds: s.excluded,
    decisions: s.decisions,
    rootAssignments: s.rootAssignments,
  };
}

function conflictBlockers(err: unknown): string[] | null {
  if (!isAxiosError(err) || err.response?.status !== 409) return null;
  const data = err.response.data as { blockers?: unknown; message?: unknown } | undefined;
  const raw = data?.blockers ?? (data?.message as { blockers?: unknown } | undefined)?.blockers;
  return Array.isArray(raw) ? raw.map(String) : null;
}

export interface FlowImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  applicationId?: string;
  applicationNumber?: string | null;
}

export default function FlowImportDialog({
  open,
  onOpenChange,
  applicationId,
  applicationNumber,
}: FlowImportDialogProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<Step>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [result, setResult] = useState<FlowPreviewResult | null>(null);
  const [input, setInput] = useState<InputState>(EMPTY_INPUT);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<string | null>(null);
  /** PDF: o'tkazmasi yo'q blok (sarlavha / jabrlanuvchi kartasi) tanlanganda */
  const [selectedPdfBlock, setSelectedPdfBlock] = useState<number | null>(null);
  const [filter, setFilter] = useState<EdgeFilter>('all');
  const [tab, setTab] = useState<SideTab>('edges');
  const [activeSheet, setActiveSheet] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [commitResult, setCommitResult] = useState<FlowCommitResult | null>(null);
  const [rollbackId, setRollbackId] = useState<string | null>(null);
  const [revalidating, setRevalidating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);
  const inputRef = useRef<InputState>(EMPTY_INPUT);

  // Taymerni unmount'da tozalash (tashqi tizim)
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const contextApplication = useMemo(
    () => (applicationId ? { id: applicationId, number: applicationNumber ?? null } : null),
    [applicationId, applicationNumber],
  );

  // ── So'nggi importlar ──────────────────────────────────────────────────────
  const batchesQuery = useQuery({
    queryKey: ['flow-import-batches', applicationId ?? null],
    queryFn: () => flowImportApi.listBatches({ applicationId, limit: 10 }),
    enabled: open && step === 'upload',
    staleTime: 30_000,
  });
  const batches = batchesQuery.data ?? EMPTY_BATCHES;

  // ── Qayta tekshirish (debounce) ───────────────────────────────────────────
  const runRevalidate = useCallback((previewId: string, state: InputState) => {
    const seq = ++seqRef.current;
    setRevalidating(true);
    flowImportApi
      .revalidate(previewId, toApiInput(state))
      .then((res) => {
        if (seq === seqRef.current) setResult(res);
      })
      .catch((err: unknown) => {
        if (seq !== seqRef.current) return;
        if (isAxiosError(err) && (err.response?.status === 404 || err.response?.status === 410)) {
          toast.error('Ko‘rib chiqish muddati tugadi (1 soat). Faylni qayta yuklang.');
          setStep('upload');
          setResult(null);
          return;
        }
        toast.error(getErrorMessage(err, 'Qayta tekshirishda xatolik'));
      })
      .finally(() => {
        if (seq === seqRef.current) setRevalidating(false);
      });
  }, []);

  const updateInput = useCallback(
    (fn: (s: InputState) => InputState) => {
      const next = fn(inputRef.current);
      inputRef.current = next;
      setInput(next);
      const previewId = result?.previewId;
      if (!previewId) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      setRevalidating(true);
      timerRef.current = setTimeout(() => runRevalidate(previewId, inputRef.current), 400);
    },
    [result?.previewId, runRevalidate],
  );

  // ── Yuklash ────────────────────────────────────────────────────────────────
  const previewMutation = useMutation({
    mutationFn: async (f: File) => {
      const first = await flowImportApi.preview(f, {});
      const assignments = defaultAssignments(first, applicationId);
      if (!Object.keys(assignments).length) return { res: first, assignments };
      const res = await flowImportApi.revalidate(first.previewId, { rootAssignments: assignments });
      return { res, assignments };
    },
    onSuccess: ({ res, assignments }) => {
      const state: InputState = { ...EMPTY_INPUT, rootAssignments: assignments };
      inputRef.current = state;
      setInput(state);
      setResult(res);
      setActiveSheet(res.sheets.find((s) => s.chainRows)?.name ?? res.sheets[0]?.name ?? null);
      setSelectedEdgeId(null);
      setSelectedCell(null);
      setFilter('all');
      setTab('edges');
      setStep('review');
    },
    onError: (err) => toast.error(getErrorMessage(err, 'Faylni o‘qib bo‘lmadi')),
  });

  const acceptFile = useCallback(
    (f: File | undefined | null) => {
      if (!f) return;
      if (!/\.(xlsx|pdf)$/i.test(f.name)) {
        toast.error('Faqat .xlsx (Excel) yoki .pdf (pul oqimi daraxti) fayl qabul qilinadi.');
        return;
      }
      if (f.size > MAX_FILE_BYTES) {
        toast.error('Fayl hajmi 80 MB dan oshmasligi kerak');
        return;
      }
      setFile(f);
      previewMutation.mutate(f);
    },
    [previewMutation],
  );

  // ── Saqlash ────────────────────────────────────────────────────────────────
  const invalidateAfterWrite = useCallback(
    (appIds: string[]) => {
      void queryClient.invalidateQueries({ queryKey: ['financial-flow-graph'] });
      void queryClient.invalidateQueries({ queryKey: ['transfers'] });
      void queryClient.invalidateQueries({ queryKey: ['flow-import-batches'] });
      for (const id of new Set([...appIds, ...(applicationId ? [applicationId] : [])])) {
        void queryClient.invalidateQueries({ queryKey: ['application-detail', id] });
      }
    },
    [applicationId, queryClient],
  );

  const commitMutation = useMutation({
    mutationFn: () => {
      if (!result) throw new Error('Ko‘rib chiqish natijasi yo‘q');
      if (timerRef.current) clearTimeout(timerRef.current);
      return flowImportApi.commit(result.previewId, toApiInput(inputRef.current));
    },
    onSuccess: (res) => {
      setConfirmOpen(false);
      setCommitResult(res);
      setStep('done');
      invalidateAfterWrite(res.applicationIds);
      toast.success(`${res.created} ta o‘tkazma yaratildi, ${res.linked} tasi mavjudiga bog‘landi`);
    },
    onError: (err) => {
      setConfirmOpen(false);
      const blockers = conflictBlockers(err);
      if (blockers?.length) {
        toast.error(`Saqlab bo‘lmadi: ${blockers.join('; ')}`);
        if (result) runRevalidate(result.previewId, inputRef.current);
        return;
      }
      toast.error(getErrorMessage(err, 'Saqlashda xatolik'));
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: (id: string) => flowImportApi.rollback(id),
    onSuccess: () => {
      toast.success('Import bekor qilindi — yaratilgan o‘tkazmalar o‘chirildi');
      setRollbackId(null);
      invalidateAfterWrite(commitResult?.applicationIds ?? []);
      if (step === 'done') {
        setCommitResult(null);
        setStep('upload');
        setResult(null);
      }
    },
    onError: (err) => toast.error(getErrorMessage(err, 'Bekor qilishda xatolik')),
  });

  // ── Hosila ma'lumotlar ─────────────────────────────────────────────────────
  const edges = result?.edges ?? EMPTY_EDGES;
  const busy = previewMutation.isPending || commitMutation.isPending;

  const issuesByEdge = useMemo(() => {
    const map = new Map<string, FlowIssue[]>();
    for (const i of result?.issues ?? EMPTY_ISSUES) {
      if (!i.edgeId) continue;
      const list = map.get(i.edgeId);
      if (list) list.push(i);
      else map.set(i.edgeId, [i]);
    }
    return map;
  }, [result?.issues]);

  const terminalsKnown = useMemo(
    () => new Set(result?.terminalsKnown ?? []),
    [result?.terminalsKnown],
  );

  const visibleEdges = useMemo(() => {
    if (filter === 'all') return edges;
    if (filter === 'issues') {
      return edges.filter((e) =>
        (issuesByEdge.get(e.id) ?? EMPTY_ISSUES).some((i) => i.severity !== 'info'),
      );
    }
    return edges.filter((e) => e.status === filter);
  }, [edges, filter, issuesByEdge]);

  const sheet = useMemo(
    () => result?.sheets.find((s) => s.name === activeSheet) ?? result?.sheets[0] ?? null,
    [result?.sheets, activeSheet],
  );

  const marks = useMemo(() => {
    const map = new Map<string, CellMark>();
    if (!result || !sheet) return map;
    const rank = {
      error: 5,
      similar: 4,
      new: 3,
      exists: 2,
      excluded: 1,
      owner: 0,
      registry: 0,
    } as const;
    const add = (addr: string, status: CellMark['status'], field: string, edgeId?: string) => {
      const prev = map.get(addr);
      if (!prev) {
        map.set(addr, { status, edgeIds: edgeId ? [edgeId] : [], fields: [field] });
        return;
      }
      // Kuchliroq holat ustun: error > similar > new > exists > excluded
      map.set(addr, {
        status: rank[status] > rank[prev.status] ? status : prev.status,
        edgeIds:
          edgeId && !prev.edgeIds.includes(edgeId) ? [...prev.edgeIds, edgeId] : prev.edgeIds,
        fields: prev.fields.includes(field) ? prev.fields : [...prev.fields, field],
      });
    };
    for (const e of result.edges) {
      if (e.sourceRef.sheet !== sheet.name) continue;
      for (const c of e.sourceRef.cells) add(c.cell, e.status, c.field, e.id);
    }
    for (const o of result.owners) {
      for (const src of o.sources) {
        if (src.sheet !== sheet.name) continue;
        for (const c of src.cells) if (!map.has(c.cell)) add(c.cell, 'owner', c.field);
      }
    }
    for (const r of result.registry) {
      if (r.sourceRef.sheet !== sheet.name) continue;
      for (const c of r.sourceRef.cells) if (!map.has(c.cell)) add(c.cell, 'registry', c.field);
    }
    return map;
  }, [result, sheet]);

  const tree = useMemo(() => buildFlowTree(edges), [edges]);

  /** Tanlangan katakdan (masalan, birlashtirilgan karta katagi) chiqqan barcha o'tkazmalar */
  const relatedIds = useMemo<ReadonlySet<string>>(() => {
    const ids = selectedCell ? marks.get(selectedCell)?.edgeIds : undefined;
    return new Set(ids && ids.length > 1 ? ids : []);
  }, [selectedCell, marks]);

  const selectedCells = useMemo(() => {
    const set = new Set<string>();
    if (selectedEdgeId) {
      const e = edges.find((x) => x.id === selectedEdgeId);
      if (e && e.sourceRef.sheet === sheet?.name)
        for (const c of e.sourceRef.cells) set.add(c.cell);
    }
    if (selectedCell) set.add(selectedCell);
    return set;
  }, [edges, selectedEdgeId, selectedCell, sheet?.name]);

  // ── PDF ko'rinishi ─────────────────────────────────────────────────────────
  const pdf = result?.pdf ?? null;
  const statusByEdge = useMemo(() => new Map(edges.map((e) => [e.id, e.status])), [edges]);
  const pdfSelectedBlock = useMemo(() => {
    if (!pdf) return null;
    if (selectedEdgeId) {
      const e = edges.find((x) => x.id === selectedEdgeId);
      if (e?.sourceRef.sheet === 'PDF') return e.sourceRef.row;
    }
    return selectedPdfBlock;
  }, [pdf, selectedEdgeId, edges, selectedPdfBlock]);
  const pdfFieldRects = useMemo(() => {
    if (!pdf || !selectedEdgeId) return EMPTY_RECTS;
    const e = edges.find((x) => x.id === selectedEdgeId);
    if (!e) return EMPTY_RECTS;
    return e.sourceRef.cells
      .filter((c) => c.rect)
      .map((c) => ({
        rect: c.rect!,
        label: `${c.raw}${c.confidence !== undefined ? ` · OCR ${c.confidence}%` : ''}`,
        low: c.confidence !== undefined && c.confidence < OCR_LOW,
      }));
  }, [pdf, selectedEdgeId, edges]);

  // ── Hodisalar ──────────────────────────────────────────────────────────────
  const selectEdge = useCallback(
    (id: string) => {
      const e = edges.find((x) => x.id === id);
      setSelectedEdgeId((prev) => (prev === id ? null : id));
      setSelectedCell(null);
      setSelectedPdfBlock(null);
      if (e) setActiveSheet(e.sourceRef.sheet);
      setTab('edges');
      if (e && filter !== 'all' && !visibleEdges.some((x) => x.id === id)) setFilter('all');
    },
    [edges, filter, visibleEdges],
  );

  const scrollEdgeIntoView = useCallback((id: string) => {
    // Ro'yxatdagi qatorni ko'rsatish (DOM)
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>(`[data-edge-id="${id}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }, []);

  const selectPdfBlock = useCallback(
    (index: number) => {
      const block = pdf?.blocks.find((b) => b.index === index);
      if (!block) return;
      setSelectedCell(null);
      if (block.edgeId && edges.some((e) => e.id === block.edgeId)) {
        setSelectedPdfBlock(null);
        setSelectedEdgeId(block.edgeId);
        setTab('edges');
        if (filter !== 'all') setFilter('all');
        scrollEdgeIntoView(block.edgeId);
      } else {
        // Sarlavha / jabrlanuvchi kartasi yoki takror (birlashtirilgan) blok
        setSelectedEdgeId(null);
        setSelectedPdfBlock(index);
      }
    },
    [pdf, edges, filter, scrollEdgeIntoView],
  );

  const selectCell = useCallback(
    (addr: string, sheetName?: string) => {
      if (pdf && /^#\d+$/.test(addr)) {
        selectPdfBlock(Number(addr.slice(1)));
        return;
      }
      if (sheetName) setActiveSheet(sheetName);
      const mark = sheetName && sheetName !== sheet?.name ? undefined : marks.get(addr);
      setSelectedCell(addr);
      if (mark?.edgeIds.length) {
        setSelectedEdgeId(mark.edgeIds[0]);
        setTab('edges');
        if (filter !== 'all') setFilter('all');
        scrollEdgeIntoView(mark.edgeIds[0]);
      } else {
        setSelectedEdgeId(null);
      }
    },
    [filter, marks, sheet?.name, pdf, selectPdfBlock, scrollEdgeIntoView],
  );

  const onToggleExclude = useCallback(
    (id: string, exclude: boolean) =>
      updateInput((s) => ({
        ...s,
        excluded: exclude ? [...new Set([...s.excluded, id])] : s.excluded.filter((x) => x !== id),
      })),
    [updateInput],
  );

  const onEdit = useCallback(
    (id: string, field: FlowEditField, value: string | null) =>
      updateInput((s) => ({
        ...s,
        edits: { ...s.edits, [`${id}:${field}`]: { edgeId: id, field, value } },
      })),
    [updateInput],
  );

  const onDecide = useCallback(
    (id: string, value: string | null) =>
      updateInput((s) => {
        const decisions = { ...s.decisions };
        if (value) decisions[id] = value;
        else delete decisions[id];
        return { ...s, decisions };
      }),
    [updateInput],
  );

  const onAssign = useCallback(
    (root: string, appId: string | null) =>
      updateInput((s) => ({ ...s, rootAssignments: { ...s.rootAssignments, [root]: appId } })),
    [updateInput],
  );

  const resetAll = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    seqRef.current++;
    inputRef.current = EMPTY_INPUT;
    setInput(EMPTY_INPUT);
    setResult(null);
    setFile(null);
    setCommitResult(null);
    setRevalidating(false);
    setStep('upload');
  }, []);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next && busy) return;
      if (!next) resetAll();
      onOpenChange(next);
    },
    [busy, onOpenChange, resetAll],
  );

  const editedCount = Object.keys(input.edits).length;
  const canCommit = !!result?.canCommit && !revalidating && !busy;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          'flex flex-col gap-2 p-3',
          step === 'review'
            ? 'w-[98vw] max-w-[98vw] h-[96vh] max-h-[96vh]'
            : 'w-[95vw] max-w-2xl max-h-[90vh]',
        )}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-success" />
            Moliyaviy oqimni fayldan yuklash
            {result && step === 'review' && (
              <span className="text-[12px] font-normal text-muted-foreground truncate">
                · {result.source.fileName}
              </span>
            )}
            {applicationNumber && (
              <span className="text-[12px] font-normal text-info">· Ariza {applicationNumber}</span>
            )}
          </DialogTitle>
          <DialogDescription className="text-[12px]">
            {step === 'upload' &&
              'Excel yoki PDF faylni tashlang — tizim uni o‘qib, bazaga nima yozilishini faylning o‘zi bilan yonma-yon ko‘rsatadi. Tasdiqlamaguningizcha hech narsa saqlanmaydi.'}
            {step === 'review' &&
              (result?.source.kind === 'pdf'
                ? 'Chapda — PDF rasmi (har blok raqamlangan), o‘ngda — bazaga shunday yoziladi. Blok yoki o‘tkazmani bossangiz ikkinchi tomonda yonadi. PDF matni OCR bilan o‘qildi — sariq belgilangan qiymatlarni rasm bilan albatta solishtiring.'
                : 'Chapda — fayl, o‘ngda — bazaga shunday yoziladi. Katak yoki qatorni bossangiz ikkinchi tomonda yonadi. Har qiymatni tahrirlash yoki qatorni chiqarish mumkin.')}
            {step === 'done' && 'Import saqlandi.'}
          </DialogDescription>
        </DialogHeader>

        {step === 'upload' && (
          <div className="space-y-3 overflow-y-auto">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                acceptFile(e.dataTransfer.files[0]);
              }}
              className={cn(
                'w-full border-2 border-dashed p-8 flex flex-col items-center gap-2 cursor-pointer text-center',
                dragOver ? 'border-primary bg-primary/5' : 'border-border bg-muted/40',
              )}
            >
              {previewMutation.isPending ? (
                <>
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <div className="text-sm text-foreground">
                    “{file?.name}” o‘qilmoqda va baza bilan solishtirilmoqda…
                  </div>
                  {file && /\.pdf$/i.test(file.name) && (
                    <div className="text-[11.5px] text-muted-foreground">
                      PDF rasmidagi yozuvlar OCR bilan o‘qilmoqda — bu bir necha soniya davom etadi
                    </div>
                  )}
                </>
              ) : (
                <>
                  <Upload className="h-8 w-8 text-muted-foreground" />
                  <div className="text-sm font-medium text-foreground">
                    Excel yoki PDF faylni shu yerga tashlang yoki tanlang
                  </div>
                  <div className="text-[11.5px] text-muted-foreground">
                    .xlsx — “Karta 1 | Summa | Vaqt | Terminal ID | MerchandID | Ilova” jadvali ·
                    .pdf — boshqa tizimdan eksport qilingan pul oqimi daraxti · 80 MB gacha
                  </div>
                </>
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                acceptFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div className="text-[11.5px] text-muted-foreground space-y-0.5">
              <div>
                • Xuddi shu fayl avval saqlangan bo‘lsa — tizim bloklaydi va qachon, kim yuklaganini
                ko‘rsatadi.
              </div>
              <div>
                • Bazada aynan shu o‘tkazma bo‘lsa — yangisi yaratilmaydi, mavjudiga bog‘lanadi.
              </div>
              <div>
                • O‘xshash o‘tkazma bo‘lsa — “o‘sha o‘tkazma” yoki “alohida” deb siz tanlaysiz.
              </div>
            </div>
            {batches.length > 0 && (
              <div className="space-y-1">
                <div className="text-[12px] font-semibold text-foreground">So‘nggi importlar</div>
                <ul className="divide-y divide-border border border-border">
                  {batches.map((b) => (
                    <li key={b.id} className="flex items-center gap-2 px-2 py-1 text-[11.5px]">
                      <FileSpreadsheet className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate text-foreground">{b.file_name}</span>
                      <span className="text-muted-foreground shrink-0">
                        {new Date(b.created_at).toLocaleString('uz-UZ')} ·{' '}
                        {b.created_by_name ?? '—'}
                        {b.application_number ? ` · ${b.application_number}` : ''} ·{' '}
                        {b.stats?.created ?? 0} yaratilgan
                      </span>
                      {b.status === 'ROLLED_BACK' ? (
                        <span className="ml-auto text-muted-foreground">bekor qilingan</span>
                      ) : (
                        <button
                          type="button"
                          className="ml-auto text-danger hover:underline cursor-pointer shrink-0"
                          onClick={() => setRollbackId(b.id)}
                        >
                          Bekor qilish
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {step === 'review' && result && (
          <>
            <div className="shrink-0 space-y-2">
              {result.fileImported && (
                <div className="flex items-center gap-2 border border-danger/30 bg-danger/10 px-2 py-1.5 text-[12px] text-danger">
                  <XCircle className="h-4 w-4 shrink-0" />
                  Bu fayl {new Date(result.fileImported.createdAt).toLocaleString('uz-UZ')} da
                  {result.fileImported.createdBy
                    ? ` ${result.fileImported.createdBy} tomonidan`
                    : ''}{' '}
                  allaqachon yuklangan ({result.fileImported.transferCount ?? 0} o‘tkazma). Qayta
                  yuklash mumkin emas.
                </div>
              )}
              <SummaryBar result={result} filter={filter} onFilter={setFilter} />
              <RootsPanel
                result={result}
                assignments={input.rootAssignments}
                contextApplication={contextApplication}
                readOnly={busy}
                onAssign={onAssign}
              />
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-2">
              {/* Chap: fayl */}
              <section className="min-h-0 flex flex-col border border-border">
                <div className="shrink-0 flex items-center gap-1 border-b border-border bg-muted px-2 py-1">
                  <span className="text-[11.5px] font-semibold text-foreground mr-1">Faylda</span>
                  {pdf && (
                    <span className="text-[10.5px] text-muted-foreground">
                      PDF · OCR bilan o‘qildi — sariq ramka: ishonch past
                    </span>
                  )}
                  {result.sheets.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => setActiveSheet(s.name)}
                      className={cn(
                        'px-2 py-0.5 text-[11px] border cursor-pointer',
                        sheet?.name === s.name
                          ? 'bg-card border-primary text-foreground'
                          : 'border-border text-muted-foreground',
                      )}
                    >
                      {s.name}
                    </button>
                  ))}
                  {!pdf && (
                    <span className="ml-auto text-[10.5px] text-muted-foreground">
                      chiziqli katak — tizim o‘qimagan qiymat
                    </span>
                  )}
                </div>
                <div className="flex-1 min-h-0">
                  {pdf ? (
                    <PdfSourceView
                      previewId={result.previewId}
                      pdf={pdf}
                      statusByEdge={statusByEdge}
                      selectedBlock={pdfSelectedBlock}
                      fieldRects={pdfFieldRects}
                      onBlockClick={(b) => selectPdfBlock(b.index)}
                    />
                  ) : sheet ? (
                    <SourceGrid
                      sheet={sheet}
                      marks={marks}
                      selectedCells={selectedCells}
                      onCellClick={selectCell}
                    />
                  ) : (
                    <div className="p-3 text-[12px] text-muted-foreground">Varaq yo‘q</div>
                  )}
                </div>
              </section>

              {/* O'ng: bazaga */}
              <section className="min-h-0 flex flex-col border border-border">
                <div className="shrink-0 flex items-center gap-1 border-b border-border bg-muted px-2 py-1">
                  <span className="text-[11.5px] font-semibold text-foreground mr-1">
                    Bazaga shunday yoziladi
                  </span>
                  {(
                    [
                      ['edges', `O‘tkazmalar (${visibleEdges.length})`],
                      ['owners', 'Karta egalari'],
                      ['registry', `Reyestr (${result.registry.length})`],
                      ['issues', `Masalalar (${result.issues.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTab(key)}
                      className={cn(
                        'px-2 py-0.5 text-[11px] border cursor-pointer',
                        tab === key
                          ? 'bg-card border-primary text-foreground'
                          : 'border-border text-muted-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                  {revalidating && (
                    <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto p-1.5">
                  {tab === 'edges' && relatedIds.size > 1 && selectedCell && (
                    <div className="mb-1.5 flex flex-wrap items-center gap-1 border border-info/30 bg-info/10 px-2 py-1 text-[11px] text-foreground">
                      <span>
                        <b className="font-mono">{selectedCell}</b> katagidan {relatedIds.size} ta
                        o‘tkazma chiqadi:
                      </span>
                      {edges
                        .filter((e) => relatedIds.has(e.id))
                        .map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => {
                              setSelectedEdgeId(e.id);
                              scrollEdgeIntoView(e.id);
                            }}
                            className={cn(
                              'px-1 border font-mono cursor-pointer',
                              selectedEdgeId === e.id
                                ? 'border-primary bg-card'
                                : 'border-info/30 bg-card/60',
                            )}
                          >
                            {e.sourceRef.row}-q · {formatAmount(e.amount)}
                          </button>
                        ))}
                    </div>
                  )}
                  {tab === 'edges' && filter === 'all' && (
                    <FlowTree
                      roots={tree}
                      cards={result.cards}
                      issuesByEdge={issuesByEdge}
                      terminalsKnown={terminalsKnown}
                      selectedEdgeId={selectedEdgeId}
                      relatedIds={relatedIds}
                      readOnly={busy}
                      onSelect={selectEdge}
                      onToggleExclude={onToggleExclude}
                      onEdit={onEdit}
                      onDecide={onDecide}
                    />
                  )}
                  {tab === 'edges' && filter !== 'all' && (
                    <div className="space-y-1">
                      {visibleEdges.map((e: FlowEdgeView) => (
                        <div key={e.id} data-edge-id={e.id}>
                          <EdgeRow
                            edge={e}
                            fromInfo={e.fromCard ? result.cards[e.fromCard] : undefined}
                            toInfo={e.toCard ? result.cards[e.toCard] : undefined}
                            issues={issuesByEdge.get(e.id) ?? EMPTY_ISSUES}
                            selected={selectedEdgeId === e.id}
                            related={relatedIds.has(e.id)}
                            readOnly={busy}
                            terminalKnown={!!e.terminal && terminalsKnown.has(e.terminal)}
                            onSelect={selectEdge}
                            onToggleExclude={onToggleExclude}
                            onEdit={onEdit}
                            onDecide={onDecide}
                          />
                        </div>
                      ))}
                      {!visibleEdges.length && (
                        <div className="p-3 text-[12px] text-muted-foreground">
                          Bu filtr bo‘yicha o‘tkazma yo‘q.
                        </div>
                      )}
                    </div>
                  )}
                  {tab === 'owners' && <OwnersTable result={result} onSelectCell={selectCell} />}
                  {tab === 'registry' && (
                    <RegistryTable result={result} onSelectEdge={selectEdge} />
                  )}
                  {tab === 'issues' && (
                    <IssuesList
                      issues={result.issues}
                      onSelectEdge={selectEdge}
                      onSelectCell={selectCell}
                    />
                  )}
                </div>
              </section>
            </div>

            <div className="shrink-0 flex flex-wrap items-center gap-2 border-t border-border pt-2">
              {result.blockers.length > 0 ? (
                <div className="flex items-start gap-1.5 text-[11.5px] text-danger min-w-0">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" />
                  <span className="truncate" title={result.blockers.join('\n')}>
                    Saqlashdan oldin: {result.blockers.join(' · ')}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-[11.5px] text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Hammasi tekshirildi — saqlash mumkin
                  {editedCount > 0 && (
                    <span className="text-muted-foreground">
                      · {editedCount} ta tuzatish auditga yoziladi
                    </span>
                  )}
                </div>
              )}
              <div className="ml-auto flex gap-2">
                <Button variant="outline" size="sm" disabled={busy} onClick={resetAll}>
                  Boshqa fayl
                </Button>
                <Button size="sm" disabled={!canCommit} onClick={() => setConfirmOpen(true)}>
                  {commitMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Bazaga saqlash
                </Button>
              </div>
            </div>
          </>
        )}

        {step === 'done' && commitResult && (
          <div className="space-y-3">
            <div className="flex items-start gap-2 border border-success/30 bg-success/10 p-3">
              <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
              <div className="text-[13px] text-foreground space-y-0.5">
                <div>
                  <b>{commitResult.created}</b> ta yangi o‘tkazma yaratildi,{' '}
                  <b>{commitResult.linked}</b> tasi bazadagi mavjud o‘tkazmaga bog‘landi
                  {commitResult.excluded > 0 && `, ${commitResult.excluded} tasi chiqarildi`}.
                </div>
                <div className="text-[12px] text-muted-foreground">
                  {commitResult.cardsCreated} ta yangi karta, {commitResult.citizensCreated} ta
                  yangi fuqaro.{' '}
                  {commitResult.applicationIds.length > 0 &&
                    `${commitResult.applicationIds.length} ta ariza zarari qayta hisoblandi.`}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {result?.roots[0] && (
                <Button
                  size="sm"
                  onClick={() => {
                    const root = result.roots[0];
                    handleOpenChange(false);
                    void navigate(`/financial-flow?card=${encodeURIComponent(root)}`);
                  }}
                >
                  <Network className="h-3.5 w-3.5" />
                  Grafda ko‘rish ({formatCard(result.roots[0])})
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={resetAll}>
                <Upload className="h-3.5 w-3.5" />
                Yana fayl yuklash
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="text-danger"
                onClick={() => setRollbackId(commitResult.batchId)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Importni bekor qilish
              </Button>
            </div>
          </div>
        )}

        {result && (
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Bazaga saqlansinmi?"
            description={
              <span className="block space-y-1 text-[13px]">
                <span className="block">
                  {result.summary.toCreate} ta o‘tkazma yaratiladi, {result.summary.toLink} tasi
                  mavjudiga bog‘lanadi
                  {result.summary.excluded > 0 && `, ${result.summary.excluded} tasi chiqarilgan`}.
                </span>
                <span className="block">
                  {result.summary.newCards} ta yangi karta, {result.summary.newCitizens} ta yangi
                  fuqaro
                  {result.summary.newBanks > 0 && `, ${result.summary.newBanks} ta yangi bank`}.
                </span>
                <span className="block">
                  {result.summary.applications > 0
                    ? `${result.summary.applications} ta ariza zarari qayta hisoblanadi.`
                    : 'Arizaga bog‘lanmaydi — faqat moliyaviy oqimga yoziladi.'}{' '}
                  Jabrlanuvchilardan chiqim: {formatAmount(result.summary.totalAmount)} so‘m.
                </span>
                <span className="block text-muted-foreground">
                  Keyin kerak bo‘lsa importni butunlay bekor qilish mumkin.
                </span>
              </span>
            }
            confirmText="Ha, saqlash"
            isLoading={commitMutation.isPending}
            onConfirm={() => commitMutation.mutate()}
          />
        )}

        <ConfirmDialog
          open={!!rollbackId}
          onOpenChange={(v) => !v && setRollbackId(null)}
          title="Import bekor qilinsinmi?"
          description="Shu import yaratgan barcha o‘tkazmalar o‘chiriladi, arizalar zarari qayta hisoblanadi. Mavjudiga bog‘langan o‘tkazmalar, kartalar va fuqarolar saqlanib qoladi."
          confirmText="Ha, bekor qilish"
          variant="destructive"
          isLoading={rollbackMutation.isPending}
          onConfirm={() => rollbackId && rollbackMutation.mutate(rollbackId)}
        />
      </DialogContent>
    </Dialog>
  );
}
