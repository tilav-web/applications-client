import { describe, expect, it } from 'vitest';

import {
  buildFlowTree,
  colLetter,
  defaultAssignments,
  formatAmount,
  formatAt,
  formatCard,
  isoToEditable,
  parseCellAddress,
} from './flow-import-utils';

describe('flow-import-utils', () => {
  it('formats card numbers in groups of four', () => {
    expect(formatCard('8600123412341234')).toBe('8600 1234 1234 1234');
    expect(formatCard(null)).toBe('—');
  });

  it('formats amounts with plain spaces (no NBSP)', () => {
    expect(formatAmount(2758000)).toBe('2 758 000');
    expect(formatAmount(1500.5)).toBe('1 500,5');
    expect(formatAmount(null)).toBe('—');
  });

  it('formats Tashkent ISO time as shown in the file, respecting precision', () => {
    expect(formatAt('2026-11-08T15:54:53+05:00')).toBe('08.11.2026 15:54:53');
    expect(formatAt('2026-11-08T15:54:00+05:00', 'minute')).toBe('08.11.2026 15:54');
    expect(formatAt(null)).toBe('—');
    expect(formatAt('garbage')).toBe('garbage');
  });

  it('converts ISO to an editable string without timezone', () => {
    expect(isoToEditable('2026-11-08T15:54:53+05:00')).toBe('2026-11-08 15:54:53');
    expect(isoToEditable(null)).toBe('');
  });

  it('parses cell addresses and back to column letters', () => {
    expect(parseCellAddress('C3')).toEqual({ row: 3, col: 3 });
    expect(parseCellAddress('AB12')).toEqual({ row: 12, col: 28 });
    expect(parseCellAddress('3C')).toBeNull();
    expect(colLetter(1)).toBe('A');
    expect(colLetter(26)).toBe('Z');
    expect(colLetter(28)).toBe('AB');
  });

  it('auto-selects the application whose staff-entered transfer anchors the root', () => {
    const result = {
      roots: ['V', 'W', 'X'],
      edges: [
        { rootCard: 'V', depth: 0, match: { exact: { applicationId: 'a1' } } },
        { rootCard: 'V', depth: 1, match: { exact: { applicationId: 'a9' } } },
        { rootCard: 'W', depth: 0, match: null },
        { rootCard: 'X', depth: 0, match: null },
      ],
      rootSuggestions: { V: [{ id: 'a2' }], W: [{ id: 'a3' }], X: [{ id: 'a4' }, { id: 'a5' }] },
    } as unknown as Parameters<typeof defaultAssignments>[0];
    expect(defaultAssignments(result)).toEqual({ V: 'a1', W: 'a3' });
    expect(defaultAssignments(result, 'a3')).toEqual({ W: 'a3' });
  });

  it('builds the flow tree: one sender cell with two transfers, a split card, cycles stay safe', () => {
    const e = (id: string, parentId: string | null, amount: number, extra = {}) => ({
      id,
      parentId,
      depth: parentId ? 1 : 0,
      rootCard: 'R',
      fromCard: 'R',
      amount,
      status: 'new',
      ...extra,
    });
    const edges = [
      e('a', null, 100),
      e('a1', 'a', 60),
      e('a2', 'a', 40),
      e('b', null, 50, { status: 'excluded' }),
      e('x', 'y', 1, { rootCard: 'Q', fromCard: 'Q' }),
      e('y', 'x', 2, { rootCard: 'Q', fromCard: 'Q' }),
    ] as unknown as Parameters<typeof buildFlowTree>[0];
    const roots = buildFlowTree(edges);
    expect(roots.map((r) => [r.card, r.nodes.length, r.count, r.outflow])).toEqual([
      ['R', 2, 4, 100],
      ['Q', 1, 2, 2],
    ]);
    expect(roots[0].nodes[0].children.map((c) => c.edge.id)).toEqual(['a1', 'a2']);
  });
});
