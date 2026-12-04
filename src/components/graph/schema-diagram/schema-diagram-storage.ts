import type { Point2D } from './schema-diagram-layout';

export const SCHEMA_DIAGRAM_STORAGE_KEY = 'uvd_financial_schema_diagram_layout_v1';

export interface SchemaCameraTransform {
  x: number;
  y: number;
  k: number;
}

export interface PersistedSchemaLayout {
  positions: Record<string, Point2D>;
  transform?: SchemaCameraTransform;
  showAllEdgeLabels?: boolean;
  sidebarOpen?: boolean;
}

const MAX_STORED_NODES = 2000;

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

export function loadPersistedSchemaLayout(): PersistedSchemaLayout {
  if (typeof window === 'undefined') {
    return { positions: {} };
  }

  try {
    const raw = window.localStorage.getItem(SCHEMA_DIAGRAM_STORAGE_KEY);
    if (!raw) return { positions: {} };

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { positions: {} };
    }

    const positions: Record<string, Point2D> = {};
    if (parsed.positions && typeof parsed.positions === 'object') {
      const entries = Object.entries(parsed.positions as Record<string, unknown>);
      for (const [id, val] of entries.slice(0, MAX_STORED_NODES)) {
        if (!id || !val || typeof val !== 'object') continue;
        const p = val as Record<string, unknown>;
        if (isFiniteNumber(p.x) && isFiniteNumber(p.y)) {
          positions[id] = { x: p.x, y: p.y };
        }
      }
    }

    let transform: SchemaCameraTransform | undefined;
    if (parsed.transform && typeof parsed.transform === 'object') {
      const t = parsed.transform as Record<string, unknown>;
      if (
        isFiniteNumber(t.x) &&
        isFiniteNumber(t.y) &&
        isFiniteNumber(t.k) &&
        t.k >= 0.1 &&
        t.k <= 4
      ) {
        transform = { x: t.x, y: t.y, k: t.k };
      }
    }

    return {
      positions,
      transform,
      showAllEdgeLabels:
        typeof parsed.showAllEdgeLabels === 'boolean' ? parsed.showAllEdgeLabels : undefined,
      sidebarOpen: typeof parsed.sidebarOpen === 'boolean' ? parsed.sidebarOpen : undefined,
    };
  } catch {
    return { positions: {} };
  }
}

export function savePersistedSchemaLayout(layout: PersistedSchemaLayout): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(layout.positions);
    const trimmedPositions =
      entries.length > MAX_STORED_NODES
        ? Object.fromEntries(entries.slice(-MAX_STORED_NODES))
        : layout.positions;

    const payload: PersistedSchemaLayout = {
      positions: trimmedPositions,
      ...(layout.transform ? { transform: layout.transform } : {}),
      ...(typeof layout.showAllEdgeLabels === 'boolean'
        ? { showAllEdgeLabels: layout.showAllEdgeLabels }
        : {}),
      ...(typeof layout.sidebarOpen === 'boolean' ? { sidebarOpen: layout.sidebarOpen } : {}),
    };

    window.localStorage.setItem(SCHEMA_DIAGRAM_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // localStorage quota yoki private mode cheklovi — jim o'tkazib yuboriladi
  }
}

export function clearPersistedSchemaPositions(opts?: {
  showAllEdgeLabels?: boolean;
  sidebarOpen?: boolean;
}): void {
  savePersistedSchemaLayout({
    positions: {},
    showAllEdgeLabels: opts?.showAllEdgeLabels,
    sidebarOpen: opts?.sidebarOpen,
  });
}
