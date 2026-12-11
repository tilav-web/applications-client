import { ArrowRight, Banknote, CreditCard, GitBranch, ShieldAlert } from 'lucide-react';
import { memo } from 'react';

import { SuspectTreeBuilder } from '@/components/applications/suspect-tree-builder';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAmountInput, formatCardNumberDisplay } from '@/lib/formatters';
import type {
  ApplicationDamage,
  SuspectFieldItem,
  SuspectTreeNode,
  Transfer,
} from '@/types/models';

const EMPTY_TRANSFERS: Transfer[] = [];
const EMPTY_DAMAGES: ApplicationDamage[] = [];

const DAMAGE_TYPE_LABELS: Record<string, string> = {
  ONLINE_CREDIT: 'Onlayn kredit',
  INSTALLMENT: 'Nasiya / Bo‘lib to‘lash',
  GOODS_SERVICE: 'Tovar / Xizmat',
  OTHER_NON_CARD: 'Boshqa moddiy zarar',
};

interface EntityFinancialEvidenceCardsProps {
  transfers?: Transfer[];
  damages?: ApplicationDamage[];
  suspectTree?: SuspectTreeNode[] | SuspectFieldItem[] | null;
  showSuspectTree?: boolean;
}

export const EntityFinancialEvidenceCards = memo(function EntityFinancialEvidenceCards({
  transfers = EMPTY_TRANSFERS,
  damages = EMPTY_DAMAGES,
  suspectTree,
  showSuspectTree = false,
}: EntityFinancialEvidenceCardsProps) {
  const clueCount = Array.isArray(suspectTree) ? suspectTree.length : 0;

  return (
    <>
      {showSuspectTree && clueCount > 0 && (
        <Card className="border-border/80 bg-card/80 overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-primary" />
              <span>Raqamli Izlar va Identifikatorlar ({clueCount})</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <SuspectTreeBuilder value={suspectTree as unknown as SuspectFieldItem[]} readOnly />
          </CardContent>
        </Card>
      )}

      {transfers.length > 0 && (
        <Card className="border-border/80 bg-card/80 overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-emerald-500" />
              <span>Pul O‘tkazmalari va Kartalar ({transfers.length})</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 space-y-2.5">
            {transfers.map((tr) => {
              const senderLabel = tr.sender_card?.card_number
                ? formatCardNumberDisplay(tr.sender_card.card_number)
                : 'Noma‘lum karta';
              const receiverLabel =
                tr.destination_type && tr.destination_type !== 'CARD'
                  ? tr.destination_label || tr.receiver_identifier?.raw_value || tr.destination_type
                  : tr.receiver_card?.card_number
                    ? formatCardNumberDisplay(tr.receiver_card.card_number)
                    : 'Noma‘lum qabul qiluvchi';

              return (
                <div
                  key={tr.id}
                  className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                    tr.is_transit
                      ? 'border-amber-500/35 bg-amber-500/5'
                      : 'border-border/70 bg-muted/20'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono font-semibold text-foreground">
                      <span>{senderLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="text-rose-600 dark:text-rose-400">{receiverLabel}</span>
                      {tr.is_transit && (
                        <Badge
                          variant="outline"
                          className="text-[10px] border-amber-500/40 text-amber-600 dark:text-amber-400 gap-1"
                        >
                          <GitBranch className="h-2.5 w-2.5" />
                          Tranzit
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      {tr.payment_provider?.name && <span>{tr.payment_provider.name}</span>}
                      {tr.transfer_date && (
                        <span>
                          {tr.transfer_date}
                          {tr.transfer_time ? ` ${tr.transfer_time}` : ''}
                        </span>
                      )}
                      {tr.transaction_id && (
                        <span className="font-mono">Chek: {tr.transaction_id}</span>
                      )}
                      {tr.terminal_id && <span className="font-mono">Term: {tr.terminal_id}</span>}
                      {tr.merchant_id && <span className="font-mono">Merch: {tr.merchant_id}</span>}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400 shrink-0">
                    {tr.amount != null
                      ? `${formatAmountInput(String(tr.amount))} ${tr.currency || 'UZS'}`
                      : '—'}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {damages.length > 0 && (
        <Card className="border-border/80 bg-card/80 overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Banknote className="h-4 w-4 text-amber-500" />
              <span>Kartasiz Moddiy Zararlar ({damages.length})</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 space-y-2.5">
            {damages.map((d) => (
              <div
                key={d.id}
                className="rounded-xl border border-border/70 bg-muted/20 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                    <Badge variant="secondary" className="text-[10px]">
                      {DAMAGE_TYPE_LABELS[d.damage_type] || d.damage_type}
                    </Badge>
                    <span>
                      {d.organization_name ||
                        d.bank?.name ||
                        d.payment_provider?.name ||
                        'Tashkilot'}
                    </span>
                  </div>
                  {(d.contract_number || d.damage_date || d.description) && (
                    <div className="text-[11px] text-muted-foreground">
                      {[
                        d.contract_number && `Shartnoma: ${d.contract_number}`,
                        d.damage_date,
                        d.description,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </div>
                  )}
                </div>
                <div className="font-mono font-bold text-sm text-amber-600 dark:text-amber-400 shrink-0">
                  {formatAmountInput(String(d.amount))} {d.currency || 'UZS'}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  );
});
