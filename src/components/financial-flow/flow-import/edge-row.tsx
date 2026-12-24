import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Bitcoin,
  CheckCircle2,
  CircleAlert,
  CreditCard,
  Info,
  Pencil,
  RotateCcw,
  Store,
  XCircle,
} from 'lucide-react';
import { memo, useState } from 'react';

import { Button } from '@/components/ui/button';
import type {
  FlowCardMatch,
  FlowEdgeView,
  FlowEditField,
  FlowIssue,
  FlowTargetKind,
} from '@/lib/api/flow-import';
import { cn } from '@/lib/utils';

import {
  FIELD_LABEL,
  formatAmount,
  formatAt,
  formatCard,
  isoToEditable,
  OCR_LOW,
  SEVERITY_META,
  STATUS_META,
  TARGET_LABEL,
} from './flow-import-utils';

interface EdgeRowProps {
  edge: FlowEdgeView;
  fromInfo?: FlowCardMatch;
  toInfo?: FlowCardMatch;
  issues: FlowIssue[];
  selected: boolean;
  /** Chapda tanlangan katakdan chiqqan boshqa o'tkazmalar ham yonadi (birlashtirilgan katak) */
  related?: boolean;
  /** Ro'yxatda chuqurlik bo'yicha surish; daraxt ko'rinishida o'chiriladi */
  indent?: boolean;
  readOnly: boolean;
  terminalKnown: boolean;
  onSelect: (id: string) => void;
  onToggleExclude: (id: string, exclude: boolean) => void;
  onEdit: (id: string, field: FlowEditField, value: string | null) => void;
  onDecide: (id: string, value: string | null) => void;
}

function CardBadge({ info }: { info?: FlowCardMatch }) {
  if (!info) return null;
  if (!info.exists) {
    return (
      <span className="px-1 py-px text-[9.5px] font-semibold border bg-info/10 text-info border-info/30">
        yangi karta
      </span>
    );
  }
  return (
    <span
      className="px-1 py-px text-[9.5px] font-semibold border bg-success/10 text-success border-success/30"
      title={[
        info.holderName || info.citizenName
          ? `Egasi: ${info.citizenName ?? info.holderName}`
          : null,
        info.bankName ? `Bank: ${info.bankName}` : null,
        info.applicationCount
          ? `Arizalar: ${info.applications.map((a) => a.number ?? 'raqamsiz').join(', ')}`
          : null,
      ]
        .filter(Boolean)
        .join('\n')}
    >
      bazada bor{info.applicationCount ? ` · ${info.applicationCount} ariza` : ''}
    </span>
  );
}

function TargetIcon({ kind }: { kind: FlowTargetKind }) {
  if (kind === 'CASH') return <Banknote className="h-3.5 w-3.5 text-warning" />;
  if (kind === 'PLATFORM') return <Store className="h-3.5 w-3.5 text-primary" />;
  if (kind === 'CRYPTO') return <Bitcoin className="h-3.5 w-3.5 text-warning" />;
  if (kind === 'OTHER') return <CircleAlert className="h-3.5 w-3.5 text-muted-foreground" />;
  return <CreditCard className="h-3.5 w-3.5 text-primary" />;
}

/** Fayldagi asl qiymat → bazaga yoziladigan qiymat */
function ValuePair({
  label,
  raw,
  value,
  editedFrom,
}: {
  label: string;
  raw: string | null;
  value: string;
  editedFrom?: string | null;
}) {
  const showRaw =
    raw !== null && raw !== undefined && raw.trim() !== '' && raw.trim() !== value.trim();
  return (
    <div className="min-w-0">
      <div className="text-[9.5px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="font-mono text-[12px] text-foreground truncate" title={value}>
        {value}
      </div>
      {editedFrom !== undefined ? (
        <div className="text-[10px] text-warning truncate" title="Hodim tuzatgan">
          tuzatildi · faylda: {editedFrom ?? 'bo‘sh'}
        </div>
      ) : showRaw ? (
        <div className="text-[10px] text-muted-foreground truncate" title="Fayldagi ko'rinish">
          faylda: “{raw}”
        </div>
      ) : null}
    </div>
  );
}

function EditInput({
  label,
  initial,
  placeholder,
  onCommit,
}: {
  label: string;
  initial: string;
  placeholder?: string;
  onCommit: (value: string) => void;
}) {
  // Lokal holat: har harfda butun ro'yxat qayta chizilmaydi (INP)
  const [value, setValue] = useState(initial);
  const commit = () => {
    if (value !== initial) onCommit(value);
  };
  return (
    <label className="flex flex-col gap-0.5 min-w-0">
      <span className="text-[9.5px] uppercase tracking-wide text-muted-foreground">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            setValue(initial);
          }
        }}
        className="h-7 px-1.5 border border-border bg-background font-mono text-[12px] text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      />
    </label>
  );
}

export const EdgeRow = memo(function EdgeRow({
  edge,
  fromInfo,
  toInfo,
  issues,
  selected,
  related = false,
  indent = true,
  readOnly,
  terminalKnown,
  onSelect,
  onToggleExclude,
  onEdit,
  onDecide,
}: EdgeRowProps) {
  const [editing, setEditing] = useState(false);
  const meta = STATUS_META[edge.status];
  const cells = edge.sourceRef.cells;
  const isPdf = edge.sourceRef.sheet === 'PDF';
  const cellOf = (f: string) => cells.find((c) => c.field === f);
  const similarIssue = issues.find((i) => i.decision);
  const visibleIssues = issues.filter((i) => !i.decision);

  return (
    <div
      className={cn(
        'border border-border border-l-4 bg-card transition-colors',
        meta.row,
        selected && 'ring-1 ring-primary bg-primary/5',
        !selected && related && 'ring-1 ring-info/60 bg-info/5',
        edge.status === 'excluded' && 'opacity-60',
      )}
      style={{
        marginLeft: indent ? Math.min(edge.depth, 8) * 14 : 0,
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto 64px',
      }}
    >
      {/* Ixcham qator — bosilganda tanlanadi va chap panelda kataklar yonadi */}
      <button
        type="button"
        onClick={() => onSelect(edge.id)}
        className="w-full text-left px-2 py-1.5 flex items-center gap-2 cursor-pointer"
      >
        <span className={cn('shrink-0 px-1.5 py-px text-[10px] font-semibold border', meta.badge)}>
          {meta.short}
        </span>
        <span
          className="shrink-0 font-mono text-[10px] text-muted-foreground"
          title={isPdf ? 'PDF dagi blok raqami' : 'Fayldagi qator'}
        >
          {edge.sourceRef.row}-{isPdf ? 'b' : 'q'}
        </span>
        <span className="font-mono text-[12px] text-foreground truncate">
          {formatCard(edge.fromCard)}
        </span>
        <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
        <TargetIcon kind={edge.targetKind} />
        <span className="font-mono text-[12px] text-foreground truncate">
          {edge.targetKind === 'CARD'
            ? formatCard(edge.toCard)
            : (edge.targetLabel ?? TARGET_LABEL[edge.targetKind])}
        </span>
        <span className="ml-auto shrink-0 font-mono text-[12px] font-bold text-foreground">
          {formatAmount(edge.amount)}
        </span>
        <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground hidden xl:inline">
          {formatAt(edge.at, edge.atPrecision)}
        </span>
        {issues.some((i) => i.severity === 'error') ? (
          <XCircle className="h-3.5 w-3.5 shrink-0 text-danger" />
        ) : issues.some((i) => i.severity === 'warning') ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />
        ) : edge.status === 'exists' ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
        ) : null}
      </button>

      {selected && (
        <div className="border-t border-border px-2 py-2 space-y-2">
          <div className="flex flex-wrap items-center gap-1 text-[10px]">
            <span className="text-muted-foreground">{meta.label}.</span>
            <span className="text-muted-foreground">
              {isPdf ? 'PDF dan o‘qilgan joylar:' : 'Fayldagi kataklar:'}
            </span>
            {cells.map((c) => {
              const low = c.confidence !== undefined && c.confidence < OCR_LOW;
              return (
                <span
                  key={`${c.field}-${c.cell}`}
                  className={cn(
                    'px-1 border font-mono',
                    low
                      ? 'border-warning/40 bg-warning/10 text-warning'
                      : 'border-border bg-muted text-foreground',
                  )}
                  title={`${FIELD_LABEL[c.field] ?? c.field}: “${c.raw}”${c.merged ? ' (birlashtirilgan katakdan)' : ''}${c.confidence !== undefined ? ` · OCR ${c.confidence}%` : ''}`}
                >
                  {isPdf ? (FIELD_LABEL[c.field] ?? c.field) : c.cell}
                  {low && ` ${c.confidence}%`}
                </span>
              );
            })}
            {edge.occurrences > 1 && (
              <span className="px-1 border border-info/30 bg-info/10 text-info">
                faylda {edge.occurrences} marta ({edge.duplicateRows.join(', ')}-
                {isPdf ? 'bloklar' : 'qatorlar'})
              </span>
            )}
            <span className="px-1 border border-border text-muted-foreground">
              {edge.depth === 0
                ? 'Jabrlanuvchi kartasidan chiqim (zarar)'
                : `Tranzit · ${edge.depth + 1}-bosqich`}
            </span>
          </div>

          {!editing ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-1.5">
              <div className="min-w-0">
                <ValuePair
                  label="Jo‘natuvchi"
                  raw={cellOf('card_from')?.raw ?? null}
                  value={formatCard(edge.fromCard)}
                  editedFrom={'fromCard' in edge.edited ? edge.edited.fromCard : undefined}
                />
                <CardBadge info={fromInfo} />
              </div>
              <div className="min-w-0">
                <ValuePair
                  label={`Qabul qiluvchi · ${TARGET_LABEL[edge.targetKind]}`}
                  raw={edge.targetRaw}
                  value={
                    edge.targetKind === 'CARD' ? formatCard(edge.toCard) : (edge.targetLabel ?? '—')
                  }
                  editedFrom={'toCard' in edge.edited ? edge.edited.toCard : undefined}
                />
                {edge.targetKind === 'CARD' && <CardBadge info={toInfo} />}
              </div>
              <ValuePair
                label="Summa (so‘m)"
                raw={edge.amountRaw}
                value={formatAmount(edge.amount)}
                editedFrom={'amount' in edge.edited ? edge.edited.amount : undefined}
              />
              <ValuePair
                label="Vaqt (Toshkent)"
                raw={edge.atRaw}
                value={formatAt(edge.at, edge.atPrecision)}
                editedFrom={'at' in edge.edited ? edge.edited.at : undefined}
              />
              <div className="min-w-0">
                <ValuePair label="Terminal ID" raw={null} value={edge.terminal ?? '—'} />
                {edge.terminal && (
                  <span className="text-[9.5px] text-muted-foreground">
                    {terminalKnown ? 'bazada bor' : 'yangi terminal'}
                  </span>
                )}
              </div>
              <ValuePair label="Merchant ID" raw={null} value={edge.merchantId ?? '—'} />
              <ValuePair label="Tavsif" raw={null} value={edge.description ?? '—'} />
              <div className="min-w-0">
                <ValuePair
                  label="Ilova / provayder"
                  raw={null}
                  value={edge.provider ?? '—'}
                  editedFrom={'provider' in edge.edited ? edge.edited.provider : undefined}
                />
                {edge.provider && edge.providerGuessed && (
                  <span
                    className="text-[9.5px] text-warning"
                    title="Tavsifdagi so'zdan taxmin qilindi"
                  >
                    taxmin
                  </span>
                )}
              </div>
              {edge.note && (
                <div className="col-span-full text-[11px] text-muted-foreground">
                  Izoh: {edge.note}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <EditInput
                label="Jo‘natuvchi karta"
                initial={edge.fromCard ?? ''}
                onCommit={(v) => onEdit(edge.id, 'fromCard', v || null)}
              />
              {edge.targetKind === 'CARD' ? (
                <EditInput
                  label="Qabul qiluvchi karta"
                  initial={edge.toCard ?? ''}
                  onCommit={(v) => onEdit(edge.id, 'toCard', v || null)}
                />
              ) : (
                <EditInput
                  label="Kanal nomi"
                  initial={edge.targetLabel ?? ''}
                  onCommit={(v) => onEdit(edge.id, 'targetLabel', v || null)}
                />
              )}
              <EditInput
                label="Summa"
                initial={edge.amount === null ? '' : String(edge.amount)}
                placeholder="2758000"
                onCommit={(v) => onEdit(edge.id, 'amount', v || null)}
              />
              <EditInput
                label="Vaqt"
                initial={isoToEditable(edge.at)}
                placeholder="2026-11-08 15:54:53"
                onCommit={(v) => onEdit(edge.id, 'at', v || null)}
              />
              <label className="flex flex-col gap-0.5">
                <span className="text-[9.5px] uppercase tracking-wide text-muted-foreground">
                  Qabul turi
                </span>
                <select
                  value={edge.targetKind}
                  onChange={(e) => onEdit(edge.id, 'targetKind', e.target.value)}
                  className="h-7 px-1 border border-border bg-background text-[12px] text-foreground"
                >
                  {(Object.keys(TARGET_LABEL) as FlowTargetKind[]).map((k) => (
                    <option key={k} value={k}>
                      {TARGET_LABEL[k]}
                    </option>
                  ))}
                </select>
              </label>
              <EditInput
                label="Terminal ID"
                initial={edge.terminal ?? ''}
                onCommit={(v) => onEdit(edge.id, 'terminal', v || null)}
              />
              <EditInput
                label="Merchant ID"
                initial={edge.merchantId ?? ''}
                onCommit={(v) => onEdit(edge.id, 'merchantId', v || null)}
              />
              <EditInput
                label="Ilova / provayder"
                initial={edge.provider ?? ''}
                onCommit={(v) => onEdit(edge.id, 'provider', v || null)}
              />
            </div>
          )}

          {visibleIssues.length > 0 && (
            <ul className="space-y-1">
              {visibleIssues.map((i) => (
                <li
                  key={i.id}
                  className={cn(
                    'flex gap-1.5 items-start border px-1.5 py-1 text-[11px]',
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
                </li>
              ))}
            </ul>
          )}

          {similarIssue?.decision && (
            <div className="border border-warning/40 bg-warning/10 p-1.5 space-y-1">
              <div className="text-[11px] font-semibold text-foreground">
                {similarIssue.message}
              </div>
              {similarIssue.decision.options.map((o) => (
                <label
                  key={o.value}
                  className="flex items-start gap-1.5 text-[11px] cursor-pointer"
                >
                  <input
                    type="radio"
                    name={`decision-${edge.id}`}
                    checked={edge.decision === o.value}
                    disabled={readOnly}
                    onChange={() => onDecide(edge.id, o.value)}
                    className="mt-0.5"
                  />
                  <span className="text-foreground">{o.label}</span>
                </label>
              ))}
            </div>
          )}
          {edge.status === 'exists' && edge.match?.exact && (
            <div className="text-[11px] text-success">
              Bazadagi o‘tkazma bilan aynan mos
              {edge.match.exact.applicationNumber
                ? ` (${edge.match.exact.applicationNumber}-ariza)`
                : ''}{' '}
              — yangi yozuv yaratilmaydi, zanjir unga ulanadi.
            </div>
          )}
          {edge.decision && edge.match?.status === 'similar' && (
            <div className="text-[11px] text-muted-foreground">
              Qaror:{' '}
              {edge.decision === 'SEPARATE'
                ? 'alohida o‘tkazma'
                : 'bazadagi o‘tkazma bilan bir xil'}
            </div>
          )}

          {!readOnly && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {edge.status !== 'excluded' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing((v) => !v)}
                  className="h-7 px-2 text-[11px] gap-1 rounded-none cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                  {editing ? 'Tahrirni yopish' : 'Tuzatish'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onToggleExclude(edge.id, edge.status !== 'excluded')}
                className={cn(
                  'h-7 px-2 text-[11px] gap-1 rounded-none cursor-pointer',
                  edge.status === 'excluded'
                    ? 'text-primary'
                    : 'text-danger border-danger/30 hover:bg-danger/10',
                )}
              >
                {edge.status === 'excluded' ? (
                  <RotateCcw className="h-3 w-3" />
                ) : (
                  <XCircle className="h-3 w-3" />
                )}
                {edge.status === 'excluded' ? 'Importga qaytarish' : 'Importdan chiqarish'}
              </Button>
              {Object.keys(edge.edited).length > 0 && (
                <span className="text-[10.5px] text-warning self-center">
                  {Object.keys(edge.edited).length} ta maydon tuzatilgan — asl qiymatlar importga
                  yoziladi
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
