import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Link2,
  UserCheck,
  UserPlus,
  UserX,
  XCircle,
} from 'lucide-react';
import { memo } from 'react';

import type { FlowEdgeStatus, FlowIssue, FlowPreviewResult } from '@/lib/api/flow-import';
import { cn } from '@/lib/utils';

import {
  formatAmount,
  formatAt,
  formatCard,
  SEVERITY_META,
  STATUS_META,
} from './flow-import-utils';

export type EdgeFilter = 'all' | FlowEdgeStatus | 'issues';

// ── Xulosa paneli ────────────────────────────────────────────────────────────
export const SummaryBar = memo(function SummaryBar({
  result,
  filter,
  onFilter,
}: {
  result: FlowPreviewResult;
  filter: EdgeFilter;
  onFilter: (f: EdgeFilter) => void;
}) {
  const s = result.summary;
  const chips: Array<{ key: EdgeFilter; label: string; count: number; cls: string }> = [
    {
      key: 'all',
      label: 'Jami o‘tkazma',
      count: s.total,
      cls: 'bg-muted text-foreground border-border',
    },
    { key: 'new', label: 'yangi yaratiladi', count: s.toCreate, cls: STATUS_META.new.badge },
    { key: 'exists', label: 'bazada bor', count: s.toLink, cls: STATUS_META.exists.badge },
    {
      key: 'similar',
      label: 'qaror kerak',
      count: s.similarPending,
      cls: STATUS_META.similar.badge,
    },
    { key: 'error', label: 'xato', count: s.withErrors, cls: STATUS_META.error.badge },
    { key: 'excluded', label: 'chiqarilgan', count: s.excluded, cls: STATUS_META.excluded.badge },
    {
      key: 'issues',
      label: 'ogohlantirish',
      count: s.warnings,
      cls: 'bg-warning/10 text-warning border-warning/30',
    },
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={() => onFilter(filter === c.key ? 'all' : c.key)}
          className={cn(
            'px-2 py-0.5 text-[11px] font-semibold border cursor-pointer',
            c.cls,
            filter === c.key && 'ring-1 ring-primary',
            c.count === 0 && c.key !== 'all' && 'opacity-50',
          )}
        >
          {c.count} {c.label}
        </button>
      ))}
      <span className="mx-1 h-4 w-px bg-border" />
      <span className="text-[11px] text-muted-foreground">
        Kartalar: <b className="text-foreground">{s.newCards}</b> yangi ·{' '}
        <b className="text-foreground">{s.existingCards}</b> bazada · Fuqarolar:{' '}
        <b className="text-foreground">{s.newCitizens}</b> yangi ·{' '}
        <b className="text-foreground">{s.linkedCitizens}</b> bog‘lanadi
        {s.newBanks > 0 && (
          <>
            {' '}
            · <b className="text-warning">{s.newBanks}</b> yangi bank
          </>
        )}{' '}
        · Jabrlanuvchilardan chiqim:{' '}
        <b className="text-foreground">{formatAmount(s.totalAmount)}</b> so‘m
      </span>
    </div>
  );
});

// ── Jabrlanuvchi kartalari va arizalar ───────────────────────────────────────
export const RootsPanel = memo(function RootsPanel({
  result,
  assignments,
  contextApplication,
  readOnly,
  onAssign,
}: {
  result: FlowPreviewResult;
  assignments: Record<string, string | null>;
  contextApplication: { id: string; number: string | null } | null;
  readOnly: boolean;
  onAssign: (root: string, applicationId: string | null) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] text-muted-foreground">
        Har bir zanjir boshidagi (jabrlanuvchi) karta qaysi arizaga tegishli? Ariza tanlansa,
        birinchi o‘tkazma arizaning zarariga qo‘shiladi, qolganlari tranzit sifatida bog‘lanadi.
        Tanlanmasa — faqat moliyaviy oqimga yoziladi.
      </div>
      <div className="grid gap-1.5 md:grid-cols-2">
        {result.roots.map((root) => {
          const edges = result.edges.filter((e) => e.rootCard === root && e.status !== 'excluded');
          const victimSum = edges
            .filter((e) => e.depth === 0)
            .reduce((s, e) => s + (e.amount ?? 0), 0);
          const suggestions = result.rootSuggestions[root] ?? [];
          const node = result.nodes.find((n) => n.card === root);
          const assigned = assignments[root] ?? null;
          const assignedInfo = result.rootApplications[root];
          const options = [...suggestions];
          if (contextApplication && !options.some((o) => o.id === contextApplication.id)) {
            options.push({
              id: contextApplication.id,
              number: contextApplication.number,
              date: null,
              citizenName: null,
              districtId: null,
              districtName: null,
              matchedBy: 'victim-card',
            });
          }
          return (
            <div key={root} className="border border-border bg-card p-2 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[12.5px] font-bold text-foreground">
                  {formatCard(root)}
                </span>
                {node?.bank && (
                  <span className="text-[11px] text-muted-foreground">{node.bank}</span>
                )}
                <span className="ml-auto text-[11px] text-muted-foreground">
                  {edges.length} o‘tkazma · {formatAmount(victimSum)} so‘m
                </span>
              </div>
              <select
                value={assigned ?? ''}
                disabled={readOnly}
                onChange={(e) => onAssign(root, e.target.value || null)}
                className="w-full h-7 px-1 border border-border bg-background text-[12px] text-foreground"
              >
                <option value="">— Arizasiz (faqat moliyaviy oqimga)</option>
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.number ?? 'Raqamsiz'}
                    {o.citizenName ? ` · ${o.citizenName}` : ''}
                    {o.districtName ? ` · ${o.districtName}` : ''}
                    {contextApplication?.id === o.id ? ' (joriy ariza)' : ''}
                  </option>
                ))}
              </select>
              {suggestions.length > 0 ? (
                <div className="text-[10.5px] text-success flex items-center gap-1">
                  <Link2 className="h-3 w-3" />
                  Bu karta {suggestions.length} ta arizada jabrlanuvchi kartasi sifatida bor
                </div>
              ) : (
                <div className="text-[10.5px] text-muted-foreground">
                  Bazada bu karta bilan ariza topilmadi. Kerakli arizani ochib, o‘sha yerdan
                  yuklashingiz mumkin.
                </div>
              )}
              {assigned && assignedInfo && !assignedInfo.canEdit && (
                <div className="text-[10.5px] text-danger">
                  Bu arizaga o‘tkazma qo‘shish huquqingiz yo‘q
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});

// ── Karta egalari ────────────────────────────────────────────────────────────
const OWNER_ACTION: Record<string, { label: string; cls: string; Icon: typeof UserCheck }> = {
  'keep-db': { label: 'Bazadagi ega saqlanadi', cls: 'text-success', Icon: UserCheck },
  'link-citizen': { label: 'Bazadagi fuqaroga bog‘lanadi', cls: 'text-success', Icon: Link2 },
  'create-citizen': { label: 'Yangi fuqaro yaratiladi', cls: 'text-info', Icon: UserPlus },
  'holder-name-only': {
    label: 'Faqat karta egasi nomi yoziladi (JSHSHIR yo‘q)',
    cls: 'text-muted-foreground',
    Icon: Info,
  },
  conflict: { label: 'Ziddiyat — bazadagi ega o‘zgartirilmaydi', cls: 'text-warning', Icon: UserX },
  none: { label: '—', cls: 'text-muted-foreground', Icon: Info },
};

export const OwnersTable = memo(function OwnersTable({
  result,
  onSelectCell,
}: {
  result: FlowPreviewResult;
  onSelectCell: (addr: string, sheet?: string) => void;
}) {
  const usedCards = new Set<string>();
  for (const e of result.edges) {
    if (e.status === 'excluded') continue;
    if (e.fromCard) usedCards.add(e.fromCard);
    if (e.toCard) usedCards.add(e.toCard);
  }
  const rows = result.owners.filter((o) => usedCards.has(o.card));
  const unused = result.owners.length - rows.length;
  return (
    <div className="space-y-1">
      <div className="text-[11px] text-muted-foreground">
        Karta egalari “Anketa” varag‘i va fayl pastidagi ro‘yxatlardan olindi. Bazadagi mavjud ega
        hech qachon ustidan yozilmaydi.
        {unused > 0 && ` Zanjirda ishtirok etmagan ${unused} ta karta egasi e’tiborga olinmaydi.`}
      </div>
      <table className="w-full text-[11.5px] border-collapse">
        <thead className="sticky top-0 bg-muted">
          <tr className="text-left text-muted-foreground">
            <th className="border border-border px-1.5 py-1">Karta</th>
            <th className="border border-border px-1.5 py-1">Fayldagi ega</th>
            <th className="border border-border px-1.5 py-1">JSHSHIR</th>
            <th className="border border-border px-1.5 py-1">Telefon</th>
            <th className="border border-border px-1.5 py-1">Bank</th>
            <th className="border border-border px-1.5 py-1">Bazaga</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => {
            const m = result.ownerMatches[o.card];
            const meta = OWNER_ACTION[m?.action ?? 'none'];
            const bank = o.bank ? result.banks[o.bank.trim()] : undefined;
            const src = o.sources[0];
            const cell = src?.cells[0]?.cell;
            return (
              <tr key={o.card} className="align-top">
                <td className="border border-border px-1.5 py-1 font-mono">
                  <button
                    type="button"
                    className="underline decoration-dotted cursor-pointer text-foreground"
                    onClick={() => cell && onSelectCell(cell, src?.sheet)}
                    title={o.sources.map((s) => `${s.sheet} · ${s.row}-qator`).join('\n')}
                  >
                    {formatCard(o.card)}
                  </button>
                </td>
                <td className="border border-border px-1.5 py-1 text-foreground">
                  {o.fullName ?? '—'}
                </td>
                <td className="border border-border px-1.5 py-1 font-mono">{o.pinfl ?? '—'}</td>
                <td className="border border-border px-1.5 py-1 font-mono">{o.phone ?? '—'}</td>
                <td className="border border-border px-1.5 py-1">
                  {o.bank ?? '—'}
                  {bank && bank.via !== 'new' && bank.bankName && bank.bankName !== o.bank && (
                    <div className="text-[10px] text-success">→ {bank.bankName}</div>
                  )}
                  {bank?.via === 'new' && (
                    <div className="text-[10px] text-warning">yangi bank</div>
                  )}
                </td>
                <td className={cn('border border-border px-1.5 py-1', meta.cls)}>
                  <span className="inline-flex items-center gap-1">
                    <meta.Icon className="h-3 w-3" />
                    {meta.label}
                  </span>
                  {m?.citizenName && m.action !== 'create-citizen' && (
                    <div className="text-[10px] text-muted-foreground">{m.citizenName}</div>
                  )}
                  {m?.message && <div className="text-[10px] text-warning">{m.message}</div>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});

// ── Reyestr ──────────────────────────────────────────────────────────────────
export const RegistryTable = memo(function RegistryTable({
  result,
  onSelectEdge,
}: {
  result: FlowPreviewResult;
  onSelectEdge: (id: string) => void;
}) {
  if (!result.registry.length) {
    return (
      <div className="text-[11px] text-muted-foreground p-2">
        Faylda reyestr (raqamlangan ro‘yxat) topilmadi.
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <div className="text-[11px] text-muted-foreground">
        Fayl pastidagi raqamlangan ro‘yxat bazaga yozilmaydi — faqat asosiy jadval bilan
        solishtiriladi.
      </div>
      <table className="w-full text-[11.5px] border-collapse">
        <thead className="bg-muted">
          <tr className="text-left text-muted-foreground">
            <th className="border border-border px-1.5 py-1">№</th>
            <th className="border border-border px-1.5 py-1">Karta</th>
            <th className="border border-border px-1.5 py-1">Vaqt</th>
            <th className="border border-border px-1.5 py-1 text-right">Summa</th>
            <th className="border border-border px-1.5 py-1">Asosiy jadvalda</th>
          </tr>
        </thead>
        <tbody>
          {result.registry.map((r) => {
            const edge = r.matchedEdgeId
              ? result.edges.find((e) => e.id === r.matchedEdgeId)
              : undefined;
            return (
              <tr key={`${r.sourceRef.row}`}>
                <td className="border border-border px-1.5 py-1">{r.index ?? '—'}</td>
                <td className="border border-border px-1.5 py-1 font-mono">
                  {formatCard(r.fromCard)}
                </td>
                <td className="border border-border px-1.5 py-1 font-mono">
                  {formatAt(r.at, 'minute')}
                </td>
                <td className="border border-border px-1.5 py-1 font-mono text-right">
                  {formatAmount(r.amount)}
                </td>
                <td className="border border-border px-1.5 py-1">
                  {edge ? (
                    <button
                      type="button"
                      onClick={() => onSelectEdge(edge.id)}
                      className="inline-flex items-center gap-1 text-success cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      {edge.sourceRef.row}-qator · {formatAmount(edge.amount)}
                      {edge.amount !== r.amount && (
                        <span className="text-muted-foreground">(farq yaxlitlash)</span>
                      )}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-warning">
                      <AlertTriangle className="h-3 w-3" /> topilmadi
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
});

// ── Barcha masalalar ─────────────────────────────────────────────────────────
export const IssuesList = memo(function IssuesList({
  issues,
  onSelectEdge,
  onSelectCell,
}: {
  issues: FlowIssue[];
  onSelectEdge: (id: string) => void;
  onSelectCell: (addr: string) => void;
}) {
  const order = { error: 0, warning: 1, info: 2 } as const;
  const sorted = [...issues].sort((a, b) => order[a.severity] - order[b.severity]);
  if (!sorted.length) {
    return <div className="text-[11px] text-success p-2">Hech qanday masala topilmadi.</div>;
  }
  return (
    <ul className="space-y-1">
      {sorted.map((i) => (
        <li key={i.id}>
          <button
            type="button"
            onClick={() =>
              i.edgeId ? onSelectEdge(i.edgeId) : i.cell ? onSelectCell(i.cell) : undefined
            }
            className={cn(
              'w-full text-left flex gap-1.5 items-start border px-1.5 py-1 text-[11.5px] cursor-pointer',
              SEVERITY_META[i.severity].bg,
            )}
          >
            {i.severity === 'error' ? (
              <XCircle className="h-3.5 w-3.5 shrink-0 text-danger mt-px" />
            ) : i.severity === 'warning' ? (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning mt-px" />
            ) : (
              <Info className="h-3.5 w-3.5 shrink-0 text-info mt-px" />
            )}
            <span className="text-foreground">{i.message}</span>
            {i.cell && (
              <span className="ml-auto shrink-0 font-mono text-muted-foreground">{i.cell}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
});
