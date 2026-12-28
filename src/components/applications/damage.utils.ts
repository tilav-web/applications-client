import type { DamageStatus } from '@/types/models';

import type { FinancialTransferEntry, NonCardDamageEntry } from './application-form.types';

export interface DamageSections {
  hasFinancialLoss: boolean;
  financialTransfers: FinancialTransferEntry[];
  hasNonCardDamage: boolean;
  nonCardDamages: NonCardDamageEntry[];
}

/** Saqlashdagi o'qish bilan bir xil: probel va vergullar olib tashlanadi */
export function parseDamageAmount(raw?: string | number | null): number {
  const num = Number(String(raw ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(num) && num > 0 ? num : 0;
}

/** Yoqilgan bo'limlarda musbat summa bormi (bo'sh qoldirilgan bo'lim hisobga olinmaydi) */
export function hasDamageAmount({
  hasFinancialLoss,
  financialTransfers,
  hasNonCardDamage,
  nonCardDamages,
}: DamageSections): boolean {
  return (
    (hasFinancialLoss && financialTransfers.some((t) => parseDamageAmount(t.amount) > 0)) ||
    (hasNonCardDamage && nonCardDamages.some((d) => parseDamageAmount(d.amount) >= 1))
  );
}

/** Summasi bo'lmasa ham o'tkazma ma'lumoti kiritilganmi */
export function hasTransferContent({
  hasFinancialLoss,
  financialTransfers,
}: DamageSections): boolean {
  return (
    hasFinancialLoss &&
    financialTransfers.some((t) =>
      Boolean(
        t.transferId ||
        t.victimCardId ||
        t.victimCardNumber.replace(/\D/g, '') ||
        t.receiverCardId ||
        t.receiverCardNumber.replace(/\D/g, '') ||
        t.transactionId?.trim() ||
        t.providerName.trim() ||
        t.destinationValue?.trim(),
      ),
    )
  );
}

export function normalizeDamageStatus(value: unknown): DamageStatus | null {
  return value === 'NONE' || value === 'UNKNOWN' ? value : null;
}
