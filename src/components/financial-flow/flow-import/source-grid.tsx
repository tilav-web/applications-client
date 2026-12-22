import { memo, useEffect, useMemo, useRef } from 'react';

import type { FlowEdgeStatus, FlowSheetSnapshot } from '@/lib/api/flow-import';
import { cn } from '@/lib/utils';

import { colLetter, parseCellAddress, STATUS_META } from './flow-import-utils';

export interface CellMark {
  status: FlowEdgeStatus | 'owner' | 'registry';
  edgeIds: string[];
  fields: string[];
}

interface SourceGridProps {
  sheet: FlowSheetSnapshot;
  marks: Map<string, CellMark>;
  selectedCells: Set<string>;
  onCellClick: (addr: string) => void;
}

interface MergeInfo {
  rowSpan: number;
  colSpan: number;
}

/**
 * Excel varag'ining nusxasi (chap panel): hodim tizim qaysi katakni qanday o'qiganini
 * asl fayl ko'rinishida ko'radi. O'qilmagan to'ldirilgan kataklar chiziqli fon bilan ajratiladi.
 */
export const SourceGrid = memo(function SourceGrid({
  sheet,
  marks,
  selectedCells,
  onCellClick,
}: SourceGridProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { valueMap, masters, covered, maxCol } = useMemo(() => {
    const valueMap = new Map<string, string>();
    let maxCol = 1;
    for (const [r, c, t] of sheet.cells) {
      valueMap.set(`${r}:${c}`, t);
      if (c > maxCol) maxCol = c;
    }
    const masters = new Map<string, MergeInfo>();
    const covered = new Set<string>();
    for (const range of sheet.merges) {
      const [a, b] = range.split(':');
      const s = parseCellAddress(a);
      const e = parseCellAddress(b ?? a);
      if (!s || !e) continue;
      masters.set(`${s.row}:${s.col}`, { rowSpan: e.row - s.row + 1, colSpan: e.col - s.col + 1 });
      for (let r = s.row; r <= e.row; r++) {
        for (let c = s.col; c <= e.col; c++) {
          if (r !== s.row || c !== s.col) covered.add(`${r}:${c}`);
        }
        if (e.col > maxCol) maxCol = e.col;
      }
    }
    return {
      valueMap,
      masters,
      covered,
      maxCol: Math.min(Math.max(maxCol, 1), sheet.colCount || maxCol),
    };
  }, [sheet]);

  // Tanlangan katakni ko'rinadigan joyga olib kelish (DOM — tashqi tizim)
  const firstSelected = useMemo(() => [...selectedCells][0] ?? null, [selectedCells]);
  useEffect(() => {
    if (!firstSelected || !containerRef.current) return;
    const el = containerRef.current.querySelector<HTMLElement>(`[data-addr="${firstSelected}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [firstSelected]);

  const rows = useMemo(() => {
    const list: number[] = [];
    for (let r = 1; r <= sheet.rowCount; r++) list.push(r);
    return list;
  }, [sheet.rowCount]);
  const cols = useMemo(() => {
    const list: number[] = [];
    for (let c = 1; c <= maxCol; c++) list.push(c);
    return list;
  }, [maxCol]);

  const chain = sheet.chainRows;

  return (
    <div ref={containerRef} className="h-full w-full overflow-auto bg-card text-[11px]">
      <table className="border-collapse font-mono">
        <thead className="sticky top-0 z-20">
          <tr>
            <th className="sticky left-0 z-30 bg-muted border border-border w-9 min-w-9" />
            {cols.map((c) => (
              <th
                key={c}
                className="bg-muted border border-border px-1 py-0.5 font-semibold text-muted-foreground min-w-[72px]"
              >
                {colLetter(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const inChain = chain ? r >= chain[0] && r <= chain[1] : false;
            return (
              <tr key={r} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 22px' }}>
                <th
                  className={cn(
                    'sticky left-0 z-10 bg-muted border border-border px-1 text-right font-semibold text-muted-foreground',
                    inChain && 'text-foreground',
                  )}
                >
                  {r}
                </th>
                {cols.map((c) => {
                  const key = `${r}:${c}`;
                  if (covered.has(key)) return null;
                  const addr = `${colLetter(c)}${r}`;
                  const text = valueMap.get(key) ?? '';
                  const merge = masters.get(key);
                  const mark = marks.get(addr);
                  const selected = selectedCells.has(addr);
                  const statusClass =
                    mark && mark.status !== 'owner' && mark.status !== 'registry'
                      ? STATUS_META[mark.status].cell
                      : mark?.status === 'owner'
                        ? 'bg-primary/10'
                        : mark?.status === 'registry'
                          ? 'bg-muted'
                          : '';
                  const unread = Boolean(text) && !mark && inChain;
                  return (
                    <td
                      key={c}
                      data-addr={addr}
                      rowSpan={merge?.rowSpan}
                      colSpan={merge?.colSpan}
                      onClick={mark ? () => onCellClick(addr) : undefined}
                      title={
                        mark
                          ? `${addr}: ${mark.fields.join(', ')}`
                          : unread
                            ? `${addr}: tizim bu katakni o'qimadi`
                            : addr
                      }
                      className={cn(
                        'border border-border px-1 py-0.5 max-w-[180px] truncate align-top whitespace-nowrap',
                        statusClass,
                        mark &&
                          'cursor-pointer hover:outline hover:outline-1 hover:outline-primary',
                        unread &&
                          'bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,var(--muted)_4px,var(--muted)_8px)] text-muted-foreground',
                        selected &&
                          'outline outline-2 -outline-offset-2 outline-primary relative z-[5]',
                      )}
                    >
                      {text}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});
