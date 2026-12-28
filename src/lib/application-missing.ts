import { shouldWarnCardNumber } from '@/lib/card-luhn';
import type { Application, Card, Transfer } from '@/types/models';

export type MissingKey =
  'damage' | 'crime_method' | 'transfer_date' | 'transfer_amount' | 'card' | 'parent';

export interface MissingItem {
  key: MissingKey;
  label: string;
}

/** Asosiy o'tkazma va qo'shimcha maydonlardagi o'tkazmalar, takrorsiz. */
function collectTransfers(app: Application): Transfer[] {
  const list: Transfer[] = [];
  const seen = new Set<string>();
  const add = (t?: Transfer | null) => {
    if (!t || (t.id && seen.has(t.id))) return;
    if (t.id) seen.add(t.id);
    list.push(t);
  };
  add(app.transfer);
  app.custom_fields?.forEach((cf) => add(cf.transfer));
  return list;
}

/** Qoidalar server `quality_issue` filtri bilan bir xil (quality-issue.util.ts). */
export function getMissingItems(app: Application): MissingItem[] {
  const transfers = collectTransfers(app);
  const items: MissingItem[] = [];
  const add = (key: MissingKey, label: string) => items.push({ key, label });

  if (!app.damage_status && !transfers.length && !app.transfer_id && !app.damages?.length) {
    add('damage', 'zarar');
  }
  if (!app.crime_method_id && !app.crime_method) add('crime_method', 'jinoyat usuli');
  if (transfers.some((t) => !t.transfer_date && !t.transfer_at))
    add('transfer_date', 'o‘tkazma sanasi');
  if (transfers.some((t) => !(Number(t.amount) > 0))) add('transfer_amount', 'o‘tkazma summasi');

  const cards: Array<Card | null | undefined> = [app.card];
  transfers.forEach((t) => cards.push(t.sender_card, t.receiver_card));
  if (cards.some((c) => shouldWarnCardNumber(c?.card_number))) {
    add('card', 'to‘g‘ri karta raqami');
  }

  if (app.repeat_type && app.repeat_type !== 'PRIMARY' && !app.parent_application_id) {
    add('parent', 'avvalgi ariza');
  }
  return items;
}
