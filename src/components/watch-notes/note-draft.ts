import type {
  SaveWatchNotePayload,
  WatchNoteDetail,
  WatchNoteItem,
  WatchRelation,
  WatchRole,
} from '@/lib/api';
import { cleanAmount, formatAmountInput } from '@/lib/formatters';

import { detectTraceType } from './trace-types';

export interface DraftItem {
  key: string;
  parent: string | null;
  type: string;
  value: string;
  role: WatchRole | null;
  relation: WatchRelation;
  amount: string;
  currency: string;
  date: string;
}

export interface NoteDraft {
  reason: string;
  region_id: string | null;
  case_number: string;
  /** Birinchisi — asosiy iz; ota tugun doim bolasidan oldin turadi */
  items: DraftItem[];
}

/**
 * Summa ekranda qanday ko'rinsa, xuddi shunday saqlanadi: aks holda "5 000 000 so'm" raqam bo'lib
 * ko'rinib, bazaga bo'sh ketadi. Oxiridagi yakka vergul — tiyin ajratuvchisi.
 */
export const amountFromInput = (raw: string): string =>
  formatAmountInput(raw.replace(/^([^,]*),(\d{0,2})$/, '$1.$2'));

let seq = 0;
export function newItem(
  parent: string | null,
  type: string,
  extra: Partial<DraftItem> = {},
): DraftItem {
  return {
    key: `n${++seq}`,
    parent,
    type,
    value: '',
    role: null,
    relation: 'LINK',
    amount: '',
    currency: 'UZS',
    date: '',
    ...extra,
  };
}

export function emptyDraft(value: string): NoteDraft {
  return {
    reason: '',
    region_id: null,
    case_number: '',
    items: [
      newItem(null, value.trim() ? detectTraceType(value) : 'card_number', {
        value: value.trim(),
        role: 'SUSPICIOUS',
      }),
    ],
  };
}

export function draftFromNote(note: WatchNoteDetail): NoteDraft {
  return {
    reason: note.reason,
    region_id: note.region_id,
    case_number: note.case_number ?? '',
    items: note.items.map((i) => ({
      key: i.id,
      parent: i.parent_id,
      type: i.type,
      value: i.value,
      role: i.role,
      relation: i.relation,
      amount: i.amount === null ? '' : String(i.amount),
      currency: i.currency ?? 'UZS',
      date: i.transferred_on ?? '',
    })),
  };
}

/** Tugun va uning barcha avlodlari olib tashlanadi */
export function removeBranch(items: readonly DraftItem[], key: string): DraftItem[] {
  const gone = new Set([key]);
  for (const i of items) if (i.parent && gone.has(i.parent)) gone.add(i.key);
  return items.filter((i) => !gone.has(i.key));
}

/** Bo'sh qoldirilgan qatorlar tashlanadi; ichida ma'lumoti bor bo'sh qator — xato */
export function buildPayload(
  draft: NoteDraft,
): { payload: SaveWatchNotePayload } | { error: string } {
  const root = draft.items[0];
  if (!root?.value.trim()) return { error: 'Izning o‘zini kiriting' };
  if (draft.reason.trim().length < 3) return { error: 'Nega saqlayotganingizni yozing' };

  let items = draft.items;
  for (;;) {
    const parents = new Set(items.map((i) => i.parent));
    const next = items.filter((i) => i.value.trim() || i.amount || parents.has(i.key));
    if (next.length === items.length) break;
    items = next;
  }
  if (items.some((i) => !i.value.trim())) {
    return { error: 'Bo‘sh qator bor: qiymatini yozing yoki olib tashlang' };
  }

  return {
    payload: {
      reason: draft.reason.trim(),
      region_id: draft.region_id,
      case_number: draft.case_number.trim() || null,
      items: items.map((i) => {
        const transfer = i.relation !== 'LINK';
        const amount = transfer ? cleanAmount(i.amount) : '';
        return {
          key: i.key,
          ...(i.parent ? { parent_key: i.parent } : {}),
          type: i.type,
          value: i.value.trim(),
          ...(i.role ? { role: i.role } : {}),
          relation: i.relation,
          ...(amount !== '' ? { amount, currency: i.currency } : {}),
          ...(transfer && i.date ? { transferred_on: i.date } : {}),
        };
      }),
    },
  };
}

export interface TreeRow<T> {
  item: T;
  depth: number;
  parentType: string | null;
}

/** Ekran uchun tartib: har tugun ostida o'z bolalari */
export function toTreeRows<T extends { type: string }>(
  items: readonly T[],
  idOf: (item: T) => string,
  parentOf: (item: T) => string | null,
): TreeRow<T>[] {
  const children = new Map<string | null, T[]>();
  for (const item of items) {
    const p = parentOf(item);
    const list = children.get(p);
    if (list) list.push(item);
    else children.set(p, [item]);
  }
  const rows: TreeRow<T>[] = [];
  const walk = (parent: T | null, depth: number) => {
    for (const item of children.get(parent ? idOf(parent) : null) ?? []) {
      rows.push({ item, depth, parentType: parent?.type ?? null });
      walk(item, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

export const noteTreeRows = (items: readonly WatchNoteItem[]) =>
  toTreeRows(
    items,
    (i) => i.id,
    (i) => i.parent_id,
  );
