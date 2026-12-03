import { describe, expect, it } from 'vitest';

import type { IGraphEdge } from '@/types/models';

import { collectDirectedFlowChain } from './graph-canvas';

const makeEdge = (id: string, from: string, to: string): IGraphEdge => ({
  id,
  from,
  to,
  amount: 1_000_000,
  transactionsCount: 1,
  lastDate: '2026-12-03',
});

describe('collectDirectedFlowChain', () => {
  const edges: IGraphEdge[] = [
    makeEdge('e-v1-d1', 'victim-1', 'dropper-1'),
    makeEdge('e-v2-d1', 'victim-2', 'dropper-1'),
    makeEdge('e-d1-t1', 'dropper-1', 'transit-1'),
    makeEdge('e-t1-c1', 'transit-1', 'cashout-1'),
    makeEdge('e-v3-d2', 'victim-3', 'dropper-2'),
    makeEdge('e-d2-t1', 'dropper-2', 'transit-1'),
  ];

  it('traces full upstream victims and downstream transit->cashout chain for a dropper without pulling unrelated droppers', () => {
    const result = collectDirectedFlowChain(new Set(['dropper-1']), edges);

    expect(Array.from(result.nodeIds).sort()).toEqual([
      'cashout-1',
      'dropper-1',
      'transit-1',
      'victim-1',
      'victim-2',
    ]);
    expect(Array.from(result.edgeIds).sort()).toEqual(['e-d1-t1', 'e-t1-c1', 'e-v1-d1', 'e-v2-d1']);
    expect(result.nodeIds.has('dropper-2')).toBe(false);
    expect(result.nodeIds.has('victim-3')).toBe(false);
  });

  it('traces full multi-hop forward money trail starting from a victim card', () => {
    const result = collectDirectedFlowChain(new Set(['victim-1']), edges);

    expect(Array.from(result.nodeIds).sort()).toEqual([
      'cashout-1',
      'dropper-1',
      'transit-1',
      'victim-1',
    ]);
    expect(Array.from(result.edgeIds).sort()).toEqual(['e-d1-t1', 'e-t1-c1', 'e-v1-d1']);
  });
});
