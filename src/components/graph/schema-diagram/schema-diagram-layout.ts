import type { GraphCardRole, IGraphEdge, IGraphNode } from '@/types/models';

import { isPlasticCardNode } from './schema-diagram-theme';

export const SCHEMA_NODE_WIDTH = 264;
export const SCHEMA_NODE_HEADER_HEIGHT = 44;
export const SCHEMA_COLUMN_GAP = 152;
export const SCHEMA_ROW_GAP = 36;
export const SCHEMA_COMPONENT_GAP = 68;
export const SCHEMA_CANVAS_PADDING = 64;

export interface SchemaNodePosition {
  x: number;
  y: number;
  column: number;
  row: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface OrthogonalEdgeGeometry {
  path: string;
  labelX: number;
  labelY: number;
  start: Point2D;
  end: Point2D;
}

const EXIT_CHANNEL_ROLES = new Set<GraphCardRole>([
  'ATM_TERMINAL',
  'CRYPTO_CASHOUT',
  'PLATFORM_CASHOUT',
  'BANK_ACCOUNT_OUT',
]);

/**
 * "Faqat kartalar" va "Bog'lanmaganlarni yashirish" filtrlarini qo'llaydi.
 * - cardsOnly: kartasiz tugunlarni (Kripto/ATM/Servis/Arizachi) va ular bilan bog'liq qirralarni ajratib tashlaydi
 * - hideIsolated: hech bir qirraga ulanmagan yakka tugunlarni yashiradi (keepNodeIds istisno qilinishi mumkin)
 */
export function filterDiagramGraph(
  nodes: readonly IGraphNode[],
  edges: readonly IGraphEdge[],
  opts: {
    cardsOnly: boolean;
    hideIsolated?: boolean;
    keepNodeIds?: ReadonlySet<string>;
  },
): { nodes: IGraphNode[]; edges: IGraphEdge[]; hiddenIsolatedCount: number } {
  let keptNodes = opts.cardsOnly ? nodes.filter((node) => isPlasticCardNode(node)) : [...nodes];
  const nodeIdSet = new Set(keptNodes.map((n) => n.id));
  const keptEdges = edges.filter(
    (e) => e.from !== e.to && nodeIdSet.has(e.from) && nodeIdSet.has(e.to),
  );

  const connectedIds = new Set<string>();
  for (const e of keptEdges) {
    connectedIds.add(e.from);
    connectedIds.add(e.to);
  }

  let hiddenIsolatedCount = 0;
  if (opts.hideIsolated) {
    const beforeLen = keptNodes.length;
    keptNodes = keptNodes.filter(
      (n) => connectedIds.has(n.id) || Boolean(opts.keepNodeIds?.has(n.id)),
    );
    hiddenIsolatedCount = beforeLen - keptNodes.length;
  }

  return {
    nodes: keptNodes,
    edges: keptEdges,
    hiddenIsolatedCount,
  };
}

/**
 * DrawSQL uslubida chapdan o'ngga qatlamli (layered topological) joylashtirish:
 * - Bog'langan komponentlar alohida gorizontal bloklarda ustma-ust joylashadi
 * - Har bir komponentda: Jabrlanuvchi (0-ustun) -> Tranzit (o'rta ustunlar) -> Dropper / Chiqish kanallari (o'ng ustun)
 * - Sikllardan himoyalangan (cheksiz siklga tushmaydi)
 * - Bog'lanmagan (isolated) tugunlar pastki qismda ixcham 4-ustunli panjarada chiqadi
 */
export function computeLayeredSchemaLayout(
  nodes: readonly IGraphNode[],
  edges: readonly IGraphEdge[],
): Record<string, SchemaNodePosition> {
  const positions: Record<string, SchemaNodePosition> = {};
  if (nodes.length === 0) return positions;

  const nodeById = new Map<string, IGraphNode>();
  for (const n of nodes) {
    nodeById.set(n.id, n);
  }

  const validEdges = edges.filter(
    (e) => e.from !== e.to && nodeById.has(e.from) && nodeById.has(e.to),
  );

  // Qo'shnilik ro'yxatlari (yo'naltirilgan va yo'naltirilmagan)
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  const undirected = new Map<string, Set<string>>();

  for (const n of nodes) {
    outgoing.set(n.id, []);
    incoming.set(n.id, []);
    undirected.set(n.id, new Set());
  }

  for (const e of validEdges) {
    outgoing.get(e.from)!.push(e.to);
    incoming.get(e.to)!.push(e.from);
    undirected.get(e.from)!.add(e.to);
    undirected.get(e.to)!.add(e.from);
  }

  // 1. Bog'langan komponentlarni (connected components) topish
  const visitedComp = new Set<string>();
  const connectedComponents: string[][] = [];
  const isolatedNodeIds: string[] = [];

  for (const n of nodes) {
    if (visitedComp.has(n.id)) continue;
    const neighbors = undirected.get(n.id)!;
    if (neighbors.size === 0) {
      visitedComp.add(n.id);
      isolatedNodeIds.push(n.id);
      continue;
    }

    const comp: string[] = [];
    const queue = [n.id];
    visitedComp.add(n.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      comp.push(curr);
      for (const nxt of undirected.get(curr)!) {
        if (!visitedComp.has(nxt)) {
          visitedComp.add(nxt);
          queue.push(nxt);
        }
      }
    }
    connectedComponents.push(comp);
  }

  // Eng katta va yuqori xavfli zanjirlarni eng yuqoriga chiqarish
  connectedComponents.sort((a, b) => {
    if (b.length !== a.length) return b.length - a.length;
    const riskA = Math.max(...a.map((id) => nodeById.get(id)?.riskScore ?? 0));
    const riskB = Math.max(...b.map((id) => nodeById.get(id)?.riskScore ?? 0));
    return riskB - riskA;
  });

  let cursorY = SCHEMA_CANVAS_PADDING;

  // 2. Har bir bog'langan komponent uchun ustunlar va qatorlarni hisoblash
  for (const compIds of connectedComponents) {
    const compSet = new Set(compIds);
    const inDeg = new Map<string, number>();
    for (const id of compIds) {
      const count = (incoming.get(id) || []).filter((src) => compSet.has(src)).length;
      inDeg.set(id, count);
    }

    // Kahn + sikl himoyasi bilan qatlam (column rank) tayinlash
    const rank = new Map<string, number>();
    const processed = new Set<string>();
    const remaining = new Set(compIds);
    const maxAllowedRank = Math.max(1, compIds.length - 1);

    const kahnQueue: string[] = [];
    for (const id of compIds) {
      if ((inDeg.get(id) ?? 0) === 0) {
        rank.set(id, 0);
        kahnQueue.push(id);
      }
    }

    const processQueue = () => {
      while (kahnQueue.length > 0) {
        const curr = kahnQueue.shift()!;
        if (processed.has(curr)) continue;
        processed.add(curr);
        remaining.delete(curr);

        const currRank = rank.get(curr) ?? 0;
        for (const nxt of outgoing.get(curr) || []) {
          if (!compSet.has(nxt)) continue;
          const nextRank = Math.min(maxAllowedRank, currRank + 1);
          if (!processed.has(nxt)) {
            rank.set(nxt, Math.max(rank.get(nxt) ?? 0, nextRank));
          }
          const nextIn = (inDeg.get(nxt) ?? 1) - 1;
          inDeg.set(nxt, nextIn);
          if (nextIn <= 0 && !processed.has(nxt)) {
            kahnQueue.push(nxt);
          }
        }
      }
    };

    processQueue();

    // Sikl ichida qolgan tugunlar uchun deterministik uzish
    while (remaining.size > 0) {
      const candidates = Array.from(remaining).sort((a, b) => {
        const aIn = inDeg.get(a) ?? 0;
        const bIn = inDeg.get(b) ?? 0;
        if (aIn !== bIn) return aIn - bIn;
        const aOut = (outgoing.get(a) || []).length;
        const bOut = (outgoing.get(b) || []).length;
        return bOut - aOut;
      });
      const seed = candidates[0];
      if (!rank.has(seed)) {
        const predRanks = (incoming.get(seed) || [])
          .filter((p) => processed.has(p))
          .map((p) => (rank.get(p) ?? 0) + 1);
        rank.set(seed, predRanks.length > 0 ? Math.min(maxAllowedRank, Math.max(...predRanks)) : 0);
      }
      kahnQueue.push(seed);
      processQueue();
    }

    // Chiqish kanallari (ATM/Kripto/Servis, outDegree === 0) eng o'ng ustunga tekislanadi
    let maxCol = 0;
    for (const r of rank.values()) {
      if (r > maxCol) maxCol = r;
    }
    if (maxCol > 0) {
      for (const id of compIds) {
        const node = nodeById.get(id)!;
        const compOut = (outgoing.get(id) || []).filter((t) => compSet.has(t)).length;
        if (compOut === 0 && EXIT_CHANNEL_ROLES.has(node.role)) {
          rank.set(id, maxCol);
        }
      }
    }

    // Ustunlar bo'yicha guruhlash
    const columns = new Map<number, string[]>();
    for (const id of compIds) {
      const col = rank.get(id) ?? 0;
      const list = columns.get(col);
      if (list) list.push(id);
      else columns.set(col, [id]);
    }

    const sortedColKeys = Array.from(columns.keys()).sort((a, b) => a - b);

    // Barycenter tartiblash: qirralar kesishishini kamaytirish uchun
    const rowIndexByNode = new Map<string, number>();
    for (const colKey of sortedColKeys) {
      const colIds = columns.get(colKey)!;
      colIds.sort((a, b) => {
        const predsA = (incoming.get(a) || []).filter((p) => rowIndexByNode.has(p));
        const predsB = (incoming.get(b) || []).filter((p) => rowIndexByNode.has(p));

        const avgA =
          predsA.length > 0
            ? predsA.reduce((acc, p) => acc + (rowIndexByNode.get(p) ?? 0), 0) / predsA.length
            : Number.POSITIVE_INFINITY;
        const avgB =
          predsB.length > 0
            ? predsB.reduce((acc, p) => acc + (rowIndexByNode.get(p) ?? 0), 0) / predsB.length
            : Number.POSITIVE_INFINITY;

        if (avgA !== avgB) return avgA - avgB;

        const nodeA = nodeById.get(a)!;
        const nodeB = nodeById.get(b)!;
        const flowDiff = nodeB.totalIn + nodeB.totalOut - (nodeA.totalIn + nodeA.totalOut);
        if (flowDiff !== 0) return flowDiff;
        return nodeA.cardNumber.localeCompare(nodeB.cardNumber);
      });

      colIds.forEach((id, idx) => rowIndexByNode.set(id, idx));
    }

    // Komponent balandligini hisoblash va ustunlarni vertikal markazlashtirish
    const maxRowsInComp = Math.max(...sortedColKeys.map((k) => columns.get(k)!.length));
    const compHeight =
      maxRowsInComp * SCHEMA_NODE_HEADER_HEIGHT + Math.max(0, maxRowsInComp - 1) * SCHEMA_ROW_GAP;

    sortedColKeys.forEach((colKey, visualColIdx) => {
      const colIds = columns.get(colKey)!;
      const colHeight =
        colIds.length * SCHEMA_NODE_HEADER_HEIGHT + Math.max(0, colIds.length - 1) * SCHEMA_ROW_GAP;
      const offsetY = (compHeight - colHeight) / 2;

      colIds.forEach((id, rowIdx) => {
        positions[id] = {
          x: SCHEMA_CANVAS_PADDING + visualColIdx * (SCHEMA_NODE_WIDTH + SCHEMA_COLUMN_GAP),
          y: cursorY + offsetY + rowIdx * (SCHEMA_NODE_HEADER_HEIGHT + SCHEMA_ROW_GAP),
          column: visualColIdx,
          row: rowIdx,
        };
      });
    });

    cursorY += compHeight + SCHEMA_COMPONENT_GAP;
  }

  // 3. Bog'lanmagan (isolated) tugunlar uchun ixcham 4-ustunli panjara
  if (isolatedNodeIds.length > 0) {
    isolatedNodeIds.sort((a, b) => {
      const nA = nodeById.get(a)!;
      const nB = nodeById.get(b)!;
      const reportsDiff =
        (nB.linkedApplications?.length || 0) - (nA.linkedApplications?.length || 0);
      if (reportsDiff !== 0) return reportsDiff;
      return nA.cardNumber.localeCompare(nB.cardNumber);
    });

    const GRID_COLS = 4;
    isolatedNodeIds.forEach((id, idx) => {
      const col = idx % GRID_COLS;
      const row = Math.floor(idx / GRID_COLS);
      positions[id] = {
        x: SCHEMA_CANVAS_PADDING + col * (SCHEMA_NODE_WIDTH + 64),
        y: cursorY + row * (SCHEMA_NODE_HEADER_HEIGHT + SCHEMA_ROW_GAP),
        column: col,
        row,
      };
    });
  }

  return positions;
}

/**
 * Nuqtalar ketma-ketligini DrawSQL uslubidagi yumaloq burchakli (r px) SVG path ga aylantiradi.
 */
export function buildRoundedPolylinePath(points: readonly Point2D[], radius = 8): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  // Ketma-ket bir xil nuqtalarni tozalash
  const cleaned: Point2D[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = cleaned[cleaned.length - 1];
    const curr = points[i];
    if (Math.hypot(curr.x - prev.x, curr.y - prev.y) > 0.5) {
      cleaned.push(curr);
    }
  }
  if (cleaned.length < 2) {
    return `M ${cleaned[0].x} ${cleaned[0].y}`;
  }

  const segments: string[] = [`M ${cleaned[0].x.toFixed(1)} ${cleaned[0].y.toFixed(1)}`];

  for (let i = 1; i < cleaned.length - 1; i++) {
    const prev = cleaned[i - 1];
    const curr = cleaned[i];
    const next = cleaned[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1 || len2 < 1) {
      segments.push(`L ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`);
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const beforeX = curr.x - (v1x / len1) * r;
    const beforeY = curr.y - (v1y / len1) * r;
    const afterX = curr.x + (v2x / len2) * r;
    const afterY = curr.y + (v2y / len2) * r;

    segments.push(`L ${beforeX.toFixed(1)} ${beforeY.toFixed(1)}`);
    segments.push(
      `Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${afterX.toFixed(1)} ${afterY.toFixed(1)}`,
    );
  }

  const last = cleaned[cleaned.length - 1];
  segments.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return segments.join(' ');
}

/**
 * Ikki karta tuguni o'rtasida DrawSQL uslubidagi 90° yumaloq ortogonal (Manhattan) ulanish
 * chizig'ini hisoblaydi. Foydalanuvchi tugunni chapga sudrab o'tkazsa ham to'g'ri aylanib o'tadi.
 */
export function computeOrthogonalEdgePath(
  sourcePos: Point2D,
  targetPos: Point2D,
  laneOffset = 0,
  nodeWidth = SCHEMA_NODE_WIDTH,
  headerHeight = SCHEMA_NODE_HEADER_HEIGHT,
): OrthogonalEdgeGeometry {
  const halfH = headerHeight / 2;
  const sx = sourcePos.x + nodeWidth;
  const sy = sourcePos.y + halfH;
  const tx = targetPos.x;
  const ty = targetPos.y + halfH;

  const horizontalGap = tx - sx;

  // 1. Standart chapdan-o'ngga yo'nalish
  if (horizontalGap >= 32) {
    const rawMidX = sx + horizontalGap / 2 + laneOffset;
    const midX = Math.max(sx + 16, Math.min(tx - 16, rawMidX));

    if (Math.abs(ty - sy) < 2) {
      const path = `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`;
      return {
        path,
        labelX: midX,
        labelY: sy,
        start: { x: sx, y: sy },
        end: { x: tx, y: ty },
      };
    }

    const pts: Point2D[] = [
      { x: sx, y: sy },
      { x: midX, y: sy },
      { x: midX, y: ty },
      { x: tx, y: ty },
    ];
    return {
      path: buildRoundedPolylinePath(pts, 9),
      labelX: midX,
      labelY: (sy + ty) / 2,
      start: { x: sx, y: sy },
      end: { x: tx, y: ty },
    };
  }

  // 2. Orqaga qaytuvchi yoki yaqin/vertikal joylashgan tugunlar uchun S-shaklli aylanma yo'nalish
  const stub = 26 + Math.min(24, Math.abs(laneOffset));
  const outX = sx + stub;
  const inX = tx - stub;

  // Agar vertikal masofa yetarli bo'lsa — ikki karta orasidan, aks holda ustidan/ostidan o'tish
  const verticalGap = Math.abs(ty - sy);
  let routeY: number;
  if (verticalGap >= headerHeight + 20) {
    routeY = (sy + ty) / 2 + laneOffset * 0.4;
  } else {
    const dir = laneOffset >= 0 ? -1 : 1;
    routeY = Math.min(sy, ty) + dir * (headerHeight + 24 + Math.abs(laneOffset) * 0.4);
  }

  const pts: Point2D[] = [
    { x: sx, y: sy },
    { x: outX, y: sy },
    { x: outX, y: routeY },
    { x: inX, y: routeY },
    { x: inX, y: ty },
    { x: tx, y: ty },
  ];

  return {
    path: buildRoundedPolylinePath(pts, 9),
    labelX: (outX + inX) / 2,
    labelY: routeY,
    start: { x: sx, y: sy },
    end: { x: tx, y: ty },
  };
}
