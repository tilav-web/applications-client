import { formatAmountInput } from '@/lib/formatters';

/**
 * Shablonlardagi standart "Kimga" (server: template-data.builder.ts → buildOfficerAndHeadContext).
 * O'zgarsa ikkala joyda yangilanadi.
 */
export const DEFAULT_HEAD_TITLE = 'Qashqadaryo viloyati IIB boshlig‘i polkovnik A.S.Ismoilovga';

const MONTHS_GEN = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];

function toDate(value?: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** «24» dekabr 2026 yil */
export function formatLetterDate(value?: string | null): string {
  const d = toDate(value);
  if (!d) return '«___» ____________ 20___ yil';
  return `«${String(d.getDate()).padStart(2, '0')}» ${MONTHS_GEN[d.getMonth()]} ${d.getFullYear()} yil`;
}

/** "Ergashev Sanjar Tog'aymurodovich" → "S.Ergashev" */
export function shortName(fullName?: string | null): string {
  const parts = (fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return `${parts[1][0]}.${parts[0]}`;
}

export function money(
  amount: number | string | null | undefined,
  currency?: string | null,
): string {
  if (amount === null || amount === undefined || amount === '') return '—';
  return `${formatAmountInput(Number(amount).toFixed(2).replace(/\.00$/, ''))} ${currency || 'UZS'}`;
}

export function joinParts(...parts: Array<string | null | undefined>): string {
  return parts
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(', ');
}

/** Valyutalar bo'yicha jami: "1 250 000 UZS + 100 USD" */
export function sumByCurrency(
  items: Array<{ amount: number | string | null | undefined; currency?: string | null }>,
): string {
  const totals = new Map<string, number>();
  for (const it of items) {
    const n = Number(it.amount);
    if (!it.amount || !Number.isFinite(n)) continue;
    const cur = (it.currency || 'UZS').toUpperCase();
    totals.set(cur, (totals.get(cur) || 0) + n);
  }
  return [...totals.entries()].map(([cur, n]) => money(n, cur)).join(' + ');
}
