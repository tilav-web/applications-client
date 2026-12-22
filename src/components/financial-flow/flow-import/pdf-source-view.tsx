import { useQuery } from '@tanstack/react-query';
import { Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';

import {
  type FlowEdgeStatus,
  flowImportApi,
  type FlowPdfBlock,
  type FlowPdfSnapshot,
} from '@/lib/api/flow-import';
import { cn } from '@/lib/utils';

const STATUS_OUTLINE: Record<FlowEdgeStatus, string> = {
  new: 'border-info bg-info/10',
  exists: 'border-success bg-success/10',
  similar: 'border-warning bg-warning/15',
  error: 'border-danger bg-danger/15',
  excluded: 'border-border bg-muted/60',
};

const ZOOMS = [0.35, 0.5, 0.75, 1] as const;

interface PdfSourceViewProps {
  previewId: string;
  pdf: FlowPdfSnapshot;
  /** edgeId → holat */
  statusByEdge: Map<string, FlowEdgeStatus>;
  selectedBlock: number | null;
  /** Tanlangan o'tkazma maydonlari (rasmdagi joylari) */
  fieldRects: Array<{
    rect: [number, number, number, number, number];
    label: string;
    low: boolean;
  }>;
  onBlockClick: (block: FlowPdfBlock) => void;
}

function PdfPage({
  previewId,
  page,
  zoom,
  blocks,
  statusByEdge,
  selectedBlock,
  fieldRects,
  onBlockClick,
}: {
  previewId: string;
  page: { index: number; width: number; height: number };
  zoom: number;
  blocks: FlowPdfBlock[];
  statusByEdge: Map<string, FlowEdgeStatus>;
  selectedBlock: number | null;
  fieldRects: PdfSourceViewProps['fieldRects'];
  onBlockClick: (block: FlowPdfBlock) => void;
}) {
  const query = useQuery({
    queryKey: ['flow-import-page', previewId, page.index],
    queryFn: () => flowImportApi.previewPage(previewId, page.index),
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  });
  const url = useMemo(() => (query.data ? URL.createObjectURL(query.data) : null), [query.data]);
  // Blob URL — brauzer resursi: sahifa almashganda bo'shatiladi
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  return (
    <div
      className="relative mx-auto bg-card"
      style={{ width: page.width * zoom, aspectRatio: `${page.width} / ${page.height}` }}
    >
      {url ? (
        <img
          src={url}
          alt={`PDF ${page.index + 1}-sahifa`}
          className="absolute inset-0 h-full w-full select-none"
          draggable={false}
        />
      ) : (
        <div className="absolute inset-0 flex items-start justify-center pt-10 text-[12px] text-muted-foreground">
          {query.isError ? 'Rasmni yuklab bo‘lmadi' : <Loader2 className="h-5 w-5 animate-spin" />}
        </div>
      )}
      {blocks.map((b) => {
        const status = b.edgeId ? statusByEdge.get(b.edgeId) : undefined;
        const selected = selectedBlock === b.index;
        return (
          <button
            key={b.index}
            type="button"
            data-block={b.index}
            onClick={() => onBlockClick(b)}
            title={
              b.kind === 'header'
                ? 'Jabrlanuvchi (sarlavha)'
                : b.kind === 'root'
                  ? `${b.index}-blok · jabrlanuvchi kartasi`
                  : `${b.index}-blok`
            }
            className={cn(
              'absolute border-2 cursor-pointer transition-colors hover:border-primary',
              status ? STATUS_OUTLINE[status] : 'border-transparent',
              b.kind === 'root' && 'border-danger/50',
              selected && 'border-primary ring-2 ring-primary',
            )}
            style={{
              left: pct(b.x, page.width),
              top: pct(b.y, page.height),
              width: pct(b.w, page.width),
              height: pct(b.h, page.height),
            }}
          >
            <span className="absolute -left-px -top-px bg-foreground/80 px-1 text-[10px] font-mono text-background">
              {b.index}
            </span>
          </button>
        );
      })}
      {fieldRects
        .filter((f) => f.rect[0] === page.index)
        .map((f, i) => (
          <span
            key={i}
            title={f.label}
            className={cn(
              'pointer-events-none absolute border-2',
              f.low ? 'border-warning bg-warning/20' : 'border-primary bg-primary/10',
            )}
            style={{
              left: pct(f.rect[1] - 3, page.width),
              top: pct(f.rect[2] - 3, page.height),
              width: pct(f.rect[3] + 6, page.width),
              height: pct(f.rect[4] + 6, page.height),
            }}
          />
        ))}
    </div>
  );
}

/**
 * PDF (rasm) ko'rinishi: har blok ustida holat ramkasi, tanlangan o'tkazmaning o'qilgan maydonlari belgilanadi.
 * Hodim OCR o'qigan qiymatni rasmdagi asl yozuv bilan shu yerda solishtiradi.
 */
export const PdfSourceView = memo(function PdfSourceView({
  previewId,
  pdf,
  statusByEdge,
  selectedBlock,
  fieldRects,
  onBlockClick,
}: PdfSourceViewProps) {
  const [zoomIdx, setZoomIdx] = useState(1);
  const zoom = ZOOMS[zoomIdx];
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Tanlangan blokni ko'rinadigan joyga olib kelish (DOM)
  useEffect(() => {
    if (selectedBlock === null || !containerRef.current) return;
    containerRef.current
      .querySelector<HTMLElement>(`[data-block="${selectedBlock}"]`)
      ?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
  }, [selectedBlock, zoom]);

  const blocksByPage = useMemo(() => {
    const map = new Map<number, FlowPdfBlock[]>();
    for (const b of pdf.blocks) {
      const list = map.get(b.page);
      if (list) list.push(b);
      else map.set(b.page, [b]);
    }
    return map;
  }, [pdf.blocks]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-0.5 text-[11px] text-muted-foreground">
        <span>{pdf.blocks.length} blok · rasmdagi raqamlar blok tartibi</span>
        <button
          type="button"
          aria-label="Kichraytirish"
          disabled={zoomIdx === 0}
          onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
          className="ml-auto p-0.5 cursor-pointer disabled:opacity-40"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <span className="w-9 text-center font-mono">{Math.round(zoom * 100)}%</span>
        <button
          type="button"
          aria-label="Kattalashtirish"
          disabled={zoomIdx === ZOOMS.length - 1}
          onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))}
          className="p-0.5 cursor-pointer disabled:opacity-40"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
      </div>
      <div ref={containerRef} className="min-h-0 flex-1 overflow-auto bg-muted/40 p-2 space-y-2">
        {pdf.pages.map((p) => (
          <PdfPage
            key={p.index}
            previewId={previewId}
            page={p}
            zoom={zoom}
            blocks={blocksByPage.get(p.index) ?? []}
            statusByEdge={statusByEdge}
            selectedBlock={selectedBlock}
            fieldRects={fieldRects}
            onBlockClick={onBlockClick}
          />
        ))}
      </div>
    </div>
  );
});
