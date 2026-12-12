import {
  ArrowRight,
  Banknote,
  Calendar,
  CreditCard,
  GitBranch,
  Hash,
  ShieldAlert,
} from 'lucide-react';
import { memo, useMemo } from 'react';
import { Link } from 'react-router-dom';

import { SuspectTreeBuilder } from '@/components/applications/suspect-tree-builder';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDateDMY } from '@/lib/date';
import { formatAmountInput, formatCardNumberDisplay } from '@/lib/formatters';
import { cn } from '@/lib/utils';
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
  const hasFinancial = transfers.length > 0 || damages.length > 0;

  const totalLoss = useMemo(() => {
    let sum = 0;
    for (const t of transfers) {
      if (!t.is_transit && t.amount != null) {
        const n = Number(t.amount);
        if (Number.isFinite(n)) sum += n;
      }
    }
    for (const d of damages) {
      const n = Number(d.amount);
      if (Number.isFinite(n)) sum += n;
    }
    return sum;
  }, [transfers, damages]);

  return (
    <>
      {showSuspectTree && clueCount > 0 && (
        <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
          <CardHeader className="p-4 sm:p-5 border-b border-border/60">
            <CardTitle className="text-sm sm:text-base font-bold flex items-center gap-2.5">
              <ShieldAlert className="h-4.5 w-4.5 text-primary shrink-0" />
              <span>Raqamli Izlar va Identifikatorlar ({clueCount})</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <SuspectTreeBuilder value={suspectTree as unknown as SuspectFieldItem[]} readOnly />
          </CardContent>
        </Card>
      )}

      {hasFinancial && (
        <Card className="py-0 gap-0 border-border/80 shadow-2xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-border/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CreditCard className="h-4.5 w-4.5 text-amber-600 shrink-0" />
              <h2 className="text-sm sm:text-base font-bold text-foreground truncate">
                Pul O‘tkazmalari va Moddiy Zararlar
              </h2>
              <Badge variant="secondary" className="text-[11px] font-mono">
                {transfers.length > 0 && `${transfers.length} o‘tkazma`}
                {transfers.length > 0 && damages.length > 0 && ' + '}
                {damages.length > 0 && `${damages.length} kartasiz`}
              </Badge>
            </div>

            {totalLoss > 0 && (
              <div className="text-xs text-muted-foreground">
                Jami zarar:{' '}
                <strong className="font-mono text-sm text-red-600 dark:text-red-400">
                  {formatAmountInput(String(totalLoss))} UZS
                </strong>
              </div>
            )}
          </div>

          <CardContent className="p-4 sm:p-5 space-y-4">
            {transfers.length > 0 && (
              <div className="space-y-3">
                {transfers.map((tr, idx) => {
                  const senderCardNum =
                    tr.sender_card?.card_number || tr.sender_card?.masked_number
                      ? formatCardNumberDisplay(
                          tr.sender_card.card_number || tr.sender_card.masked_number,
                        )
                      : null;
                  const receiverCardNum =
                    tr.receiver_card?.card_number || tr.receiver_card?.masked_number
                      ? formatCardNumberDisplay(
                          tr.receiver_card.card_number || tr.receiver_card.masked_number,
                        )
                      : null;
                  const nonCardDest =
                    tr.destination_type && tr.destination_type !== 'CARD'
                      ? tr.destination_label ||
                        tr.receiver_identifier?.raw_value ||
                        tr.destination_type
                      : null;

                  return (
                    <div
                      key={tr.id}
                      className={cn(
                        'p-3.5 rounded-lg border space-y-3',
                        tr.is_transit
                          ? 'ml-3 sm:ml-6 border-amber-500/40 bg-amber-500/[0.04]'
                          : 'border-border/80 bg-muted/15',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/50">
                        <span className="text-xs font-bold text-foreground flex items-center gap-2">
                          <span
                            className={cn(
                              'flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold',
                              tr.is_transit
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-primary/10 text-primary',
                            )}
                          >
                            {idx + 1}
                          </span>
                          <span>{tr.is_transit ? 'Tranzit o‘tkazma' : 'Asosiy o‘tkazma'}</span>
                          {tr.is_transit && (
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35 text-[10px] gap-1">
                              <GitBranch className="h-2.5 w-2.5" />
                              Tranzit
                            </Badge>
                          )}
                        </span>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          {tr.payment_provider?.name && (
                            <Badge variant="outline" className="text-[11px] font-medium">
                              {tr.payment_provider.name}
                            </Badge>
                          )}
                          {tr.transfer_date && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Calendar className="h-3 w-3" />
                              {formatDateDMY(tr.transfer_date)}
                              {tr.transfer_time ? ` ${tr.transfer_time}` : ''}
                            </span>
                          )}
                          <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                            {tr.amount != null
                              ? `${formatAmountInput(String(tr.amount))} ${tr.currency || 'UZS'}`
                              : '—'}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-11 gap-2.5 items-center">
                        {/* Jo'natuvchi karta */}
                        <div className="md:col-span-5 rounded-md border border-border/60 bg-background/70 p-2.5 space-y-1">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Jo‘natuvchi karta
                          </div>
                          {senderCardNum ? (
                            tr.sender_card?.id ? (
                              <Link
                                to={`/cards/${tr.sender_card.id}`}
                                className="font-mono text-xs font-bold text-primary hover:underline block"
                              >
                                {senderCardNum}
                              </Link>
                            ) : (
                              <div className="font-mono text-xs font-bold text-foreground">
                                {senderCardNum}
                              </div>
                            )
                          ) : (
                            <div className="text-xs text-muted-foreground">Kiritilmagan</div>
                          )}
                          {(tr.sender_card?.full_name || tr.sender_card?.bank?.name) && (
                            <div className="text-[11px] text-muted-foreground truncate">
                              {[tr.sender_card.full_name, tr.sender_card.bank?.name]
                                .filter(Boolean)
                                .join(' • ')}
                            </div>
                          )}
                        </div>

                        <div className="md:col-span-1 flex justify-center">
                          <ArrowRight className="h-4 w-4 text-muted-foreground rotate-90 md:rotate-0" />
                        </div>

                        {/* Qabul qiluvchi */}
                        <div className="md:col-span-5 rounded-md border border-rose-500/25 bg-rose-500/[0.03] p-2.5 space-y-1">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                            Qabul qiluvchi
                          </div>
                          {nonCardDest ? (
                            <div className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 break-all">
                              {nonCardDest}
                            </div>
                          ) : receiverCardNum ? (
                            tr.receiver_card?.id ? (
                              <Link
                                to={`/cards/${tr.receiver_card.id}`}
                                className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline block"
                              >
                                {receiverCardNum}
                              </Link>
                            ) : (
                              <div className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                                {receiverCardNum}
                              </div>
                            )
                          ) : (
                            <div className="text-xs text-muted-foreground">Kiritilmagan</div>
                          )}
                          {(tr.receiver_card?.full_name || tr.receiver_card?.bank?.name) && (
                            <div className="text-[11px] text-muted-foreground truncate">
                              {[tr.receiver_card.full_name, tr.receiver_card.bank?.name]
                                .filter(Boolean)
                                .join(' • ')}
                            </div>
                          )}
                        </div>
                      </div>

                      {(tr.transaction_id || tr.terminal_code || tr.merchant_code) && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono text-muted-foreground">
                          {tr.transaction_id && (
                            <span className="inline-flex items-center gap-1">
                              <Hash className="h-3 w-3" /> Chek: {tr.transaction_id}
                            </span>
                          )}
                          {tr.terminal_code && <span>Terminal: {tr.terminal_code}</span>}
                          {tr.merchant_code && <span>Merchant: {tr.merchant_code}</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {damages.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-border/50">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <Banknote className="h-3.5 w-3.5" />
                  Kartasiz Moddiy Zararlar ({damages.length})
                </div>
                {damages.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/[0.04] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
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
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
});
