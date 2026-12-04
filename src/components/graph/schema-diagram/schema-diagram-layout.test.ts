import { describe, expect, it } from 'vitest';

import type { IGraphEdge, IGraphNode } from '@/types/models';

import {
  computeLayeredSchemaLayout,
  computeOrthogonalEdgePath,
  filterDiagramGraph,
  SCHEMA_NODE_HEADER_HEIGHT,
  SCHEMA_NODE_WIDTH,
} from './schema-diagram-layout';
import {
  clearPersistedSchemaPositions,
  loadPersistedSchemaLayout,
  savePersistedSchemaLayout,
  SCHEMA_DIAGRAM_STORAGE_KEY,
} from './schema-diagram-storage';

const makeNode = (overrides: Partial<IGraphNode> & { id: string }): IGraphNode => ({
  cardNumber: '8600120011112222',
  maskedCard: '8600 1200 1111 2222',
  bankName: 'Milliy Bank',
  totalIn: 0,
  totalOut: 0,
  netFlow: 0,
  inDegree: 0,
  outDegree: 0,
  reportsCount: 0,
  reportIds: [],
  riskScore: 15,
  role: 'VICTIM_SOURCE',
  isBlacklisted: false,
  ...overrides,
});

const makeEdge = (id: string, from: string, to: string): IGraphEdge => ({
  id,
  from,
  to,
  amount: 2_500_000,
  transactionsCount: 1,
  lastDate: '2026-12-03',
});

describe('computeLayeredSchemaLayout', () => {
  it('places Victim -> Transit -> Dropper -> Cashout in strictly increasing left-to-right columns without overlap', () => {
    const nodes: IGraphNode[] = [
      makeNode({ id: 'v1', cardNumber: '8600120000000001', role: 'VICTIM_SOURCE', outDegree: 1 }),
      makeNode({ id: 'v2', cardNumber: '8600120000000002', role: 'VICTIM_SOURCE', outDegree: 1 }),
      makeNode({
        id: 't1',
        cardNumber: '9860030000000003',
        role: 'TRANSIT',
        inDegree: 2,
        outDegree: 1,
      }),
      makeNode({
        id: 'd1',
        cardNumber: '8600480000000004',
        role: 'MULE_DROPPER',
        inDegree: 1,
        outDegree: 1,
        riskScore: 85,
      }),
      makeNode({
        id: 'c1',
        cardNumber: 'Binance: TX999',
        role: 'CRYPTO_CASHOUT',
        destinationType: 'CRYPTO',
        inDegree: 1,
      }),
    ];
    const edges: IGraphEdge[] = [
      makeEdge('e1', 'v1', 't1'),
      makeEdge('e2', 'v2', 't1'),
      makeEdge('e3', 't1', 'd1'),
      makeEdge('e4', 'd1', 'c1'),
    ];

    const layout = computeLayeredSchemaLayout(nodes, edges);

    expect(layout.v1.column).toBe(0);
    expect(layout.v2.column).toBe(0);
    expect(layout.t1.column).toBe(1);
    expect(layout.d1.column).toBe(2);
    expect(layout.c1.column).toBe(3);

    expect(layout.v1.x).toBeLessThan(layout.t1.x);
    expect(layout.t1.x).toBeLessThan(layout.d1.x);
    expect(layout.d1.x).toBeLessThan(layout.c1.x);

    // No overlapping boxes
    const ids = Object.keys(layout);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = layout[ids[i]];
        const b = layout[ids[j]];
        const overlapX = Math.abs(a.x - b.x) < SCHEMA_NODE_WIDTH;
        const overlapY = Math.abs(a.y - b.y) < SCHEMA_NODE_HEADER_HEIGHT;
        expect(overlapX && overlapY).toBe(false);
      }
    }
  });

  it('handles cyclic transfers (A -> B -> A) safely without infinite loops', () => {
    const nodes = [
      makeNode({ id: 'a', cardNumber: '8600120000000010', role: 'TRANSIT' }),
      makeNode({ id: 'b', cardNumber: '8600120000000020', role: 'TRANSIT' }),
    ];
    const edges = [makeEdge('e-ab', 'a', 'b'), makeEdge('e-ba', 'b', 'a')];

    const layout = computeLayeredSchemaLayout(nodes, edges);
    expect(layout.a).toBeDefined();
    expect(layout.b).toBeDefined();
    expect(layout.a.x).not.toBe(layout.b.x);
  });
});

describe('computeOrthogonalEdgePath', () => {
  it('generates rounded 90-degree path for standard forward flow', () => {
    const geom = computeOrthogonalEdgePath({ x: 60, y: 80 }, { x: 480, y: 200 }, 0);
    expect(geom.path.startsWith('M ')).toBe(true);
    expect(geom.path).toContain('Q ');
    expect(geom.start.x).toBe(60 + SCHEMA_NODE_WIDTH);
    expect(geom.end.x).toBe(480);
  });

  it('generates S-turn wrap-around path when target is positioned left of source', () => {
    const geom = computeOrthogonalEdgePath({ x: 520, y: 100 }, { x: 80, y: 240 }, 12);
    expect(geom.path.startsWith('M ')).toBe(true);
    expect(geom.path).toContain('Q ');
    expect(geom.start.x).toBe(520 + SCHEMA_NODE_WIDTH);
    expect(geom.end.x).toBe(80);
  });
});

describe('filterDiagramGraph', () => {
  it('filters out Crypto/ATM/Citizen nodes when cardsOnly is enabled while keeping card-to-card edges', () => {
    const nodes: IGraphNode[] = [
      makeNode({ id: 'card-1', cardNumber: '8600120011112222', role: 'VICTIM_SOURCE' }),
      makeNode({ id: 'card-2', cardNumber: '9860030033334444', role: 'MULE_DROPPER' }),
      makeNode({
        id: 'ident__crypto-1',
        cardNumber: 'Binance: TX111',
        role: 'CRYPTO_CASHOUT',
        destinationType: 'CRYPTO',
      }),
      makeNode({ id: 'cit__1', cardNumber: 'Aliyev Vali', role: 'VICTIM_SOURCE' }),
    ];
    const edges: IGraphEdge[] = [
      makeEdge('e-card', 'card-1', 'card-2'),
      makeEdge('e-crypto', 'card-2', 'ident__crypto-1'),
      makeEdge('e-cit', 'cit__1', 'card-2'),
    ];

    const all = filterDiagramGraph(nodes, edges, { cardsOnly: false });
    expect(all.nodes).toHaveLength(4);
    expect(all.edges).toHaveLength(3);

    const cardsOnly = filterDiagramGraph(nodes, edges, { cardsOnly: true });
    expect(cardsOnly.nodes.map((n) => n.id)).toEqual(['card-1', 'card-2']);
    expect(cardsOnly.edges.map((e) => e.id)).toEqual(['e-card']);
  });

  it('hides isolated nodes with no edges when hideIsolated is true, while preserving keepNodeIds', () => {
    const nodes: IGraphNode[] = [
      makeNode({ id: 'card-1', cardNumber: '8600120011112222' }),
      makeNode({ id: 'card-2', cardNumber: '9860030033334444' }),
      makeNode({ id: 'isolated-1', cardNumber: '8600480099990001' }),
      makeNode({ id: 'isolated-2', cardNumber: '8600480099990002' }),
    ];
    const edges: IGraphEdge[] = [makeEdge('e-1-2', 'card-1', 'card-2')];

    const hidden = filterDiagramGraph(nodes, edges, { cardsOnly: false, hideIsolated: true });
    expect(hidden.nodes.map((n) => n.id)).toEqual(['card-1', 'card-2']);
    expect(hidden.hiddenIsolatedCount).toBe(2);

    const withSearchKeep = filterDiagramGraph(nodes, edges, {
      cardsOnly: false,
      hideIsolated: true,
      keepNodeIds: new Set(['isolated-1']),
    });
    expect(withSearchKeep.nodes.map((n) => n.id)).toEqual(['card-1', 'card-2', 'isolated-1']);
    expect(withSearchKeep.hiddenIsolatedCount).toBe(1);
  });
});

describe('schema diagram localStorage persistence', () => {
  it('saves, reloads, and clears dragged positions and camera transform safely', () => {
    window.localStorage.removeItem(SCHEMA_DIAGRAM_STORAGE_KEY);
    expect(loadPersistedSchemaLayout()).toEqual({ positions: {} });

    savePersistedSchemaLayout({
      positions: {
        'card-1': { x: 140, y: 260 },
        'card-2': { x: 520, y: 310 },
      },
      transform: { x: -45, y: 12, k: 0.85 },
      showAllEdgeLabels: true,
      sidebarOpen: false,
    });

    expect(loadPersistedSchemaLayout()).toEqual({
      positions: {
        'card-1': { x: 140, y: 260 },
        'card-2': { x: 520, y: 310 },
      },
      transform: { x: -45, y: 12, k: 0.85 },
      showAllEdgeLabels: true,
      sidebarOpen: false,
    });

    clearPersistedSchemaPositions({ showAllEdgeLabels: true, sidebarOpen: false });
    expect(loadPersistedSchemaLayout()).toEqual({
      positions: {},
      transform: undefined,
      showAllEdgeLabels: true,
      sidebarOpen: false,
    });
  });

  it('recovers cleanly from corrupted localStorage JSON', () => {
    window.localStorage.setItem(SCHEMA_DIAGRAM_STORAGE_KEY, '{invalid-json');
    expect(loadPersistedSchemaLayout()).toEqual({ positions: {} });
  });
});
