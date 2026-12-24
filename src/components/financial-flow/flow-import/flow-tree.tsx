import { GitBranch, UserRound } from 'lucide-react';
import { memo } from 'react';

import type { FlowCardMatch, FlowEdgeView, FlowEditField, FlowIssue } from '@/lib/api/flow-import';

import { EdgeRow } from './edge-row';
import {
  type FlowTreeNode,
  type FlowTreeRoot,
  formatAmount,
  formatCard,
} from './flow-import-utils';

const EMPTY: FlowIssue[] = [];

interface FlowTreeProps {
  roots: FlowTreeRoot[];
  cards: Record<string, FlowCardMatch>;
  issuesByEdge: Map<string, FlowIssue[]>;
  terminalsKnown: Set<string>;
  selectedEdgeId: string | null;
  relatedIds: ReadonlySet<string>;
  readOnly: boolean;
  onSelect: (id: string) => void;
  onToggleExclude: (id: string, exclude: boolean) => void;
  onEdit: (id: string, field: FlowEditField, value: string | null) => void;
  onDecide: (id: string, value: string | null) => void;
}

type RowProps = Omit<FlowTreeProps, 'roots'>;

function edgeSum(nodes: readonly FlowTreeNode[]): number {
  return nodes.reduce((s, n) => s + (n.edge.status === 'excluded' ? 0 : (n.edge.amount ?? 0)), 0);
}

/** Bolalar ro'yxati: chapdagi vertikal chiziq + har tugunga gorizontal ulagich */
function Branch({ nodes, props }: { nodes: FlowTreeNode[]; props: RowProps }) {
  return (
    <ul className="ml-3 border-l border-border pl-3 space-y-1">
      {nodes.map((n) => (
        <Node key={n.edge.id} node={n} props={props} />
      ))}
    </ul>
  );
}

function Node({ node, props }: { node: FlowTreeNode; props: RowProps }) {
  const e: FlowEdgeView = node.edge;
  const kids = node.children;
  // Qabul qiluvchi kartadan bir necha o'tkazma chiqsa — bo'linishni alohida ko'rsatamiz
  const split = kids.length > 1;
  return (
    <li className="relative before:absolute before:-left-3 before:top-4 before:w-3 before:border-t before:border-border">
      <div data-edge-id={e.id}>
        <EdgeRow
          edge={e}
          fromInfo={e.fromCard ? props.cards[e.fromCard] : undefined}
          toInfo={e.toCard ? props.cards[e.toCard] : undefined}
          issues={props.issuesByEdge.get(e.id) ?? EMPTY}
          selected={props.selectedEdgeId === e.id}
          related={props.relatedIds.has(e.id)}
          indent={false}
          readOnly={props.readOnly}
          terminalKnown={!!e.terminal && props.terminalsKnown.has(e.terminal)}
          onSelect={props.onSelect}
          onToggleExclude={props.onToggleExclude}
          onEdit={props.onEdit}
          onDecide={props.onDecide}
        />
      </div>
      {kids.length > 0 && (
        <div className="mt-1">
          {split && (
            <div className="ml-3 flex items-center gap-1 pl-3 pb-0.5 text-[10.5px] text-muted-foreground">
              <GitBranch className="h-3 w-3 text-primary" />
              <span className="font-mono text-foreground">{formatCard(e.toCard)}</span>
              <span>
                kartasidan {kids.length} ta o‘tkazmaga bo‘lingan · jami{' '}
                <b className="font-mono text-foreground">{formatAmount(edgeSum(kids))}</b>
              </span>
            </div>
          )}
          <Branch nodes={kids} props={props} />
        </div>
      )}
    </li>
  );
}

/** "Barchasi" ko'rinishi: jabrlanuvchi kartasi → o'tkazmalar daraxti */
export const FlowTree = memo(function FlowTree({ roots, ...props }: FlowTreeProps) {
  return (
    <div className="space-y-2">
      {roots.map((r) => {
        const info = r.card ? props.cards[r.card] : undefined;
        const owner = info?.citizenName ?? info?.holderName;
        return (
          <section key={r.card ?? '-'} className="border border-border bg-muted/40 p-1.5">
            <header className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[11px]">
              <UserRound className="h-3.5 w-3.5 text-primary" />
              <span className="font-mono text-[12px] font-semibold text-foreground">
                {r.card ? formatCard(r.card) : 'Karta ko‘rsatilmagan'}
              </span>
              {owner && <span className="text-muted-foreground truncate">{owner}</span>}
              <span className="ml-auto text-muted-foreground">
                {r.nodes.length} ta chiqim · jami{' '}
                <b className="font-mono text-foreground">{formatAmount(r.outflow)}</b>
                {r.count > r.nodes.length && ` · zanjirda ${r.count} ta o‘tkazma`}
              </span>
            </header>
            <Branch nodes={r.nodes} props={props} />
          </section>
        );
      })}
    </div>
  );
});
