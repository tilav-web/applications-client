import type { SceneListItem } from './presentation-scenes';

/** Matnning taxminiy eni (em, qalin shrift): raqam va belgilar, bo'sh joy/tinish, harflar */
function textEm(text: string): number {
  let em = 0;
  for (const ch of text) {
    if (/[\s.,]/.test(ch)) em += 0.32;
    else if (/[mw]/i.test(ch)) em += 0.95;
    else em += 0.68;
  }
  return em;
}

const widest = (texts: string[]) => texts.reduce((max, t) => Math.max(max, textEm(t)), 0);

/**
 * Taqdimot ro'yxati ustunlari. Har qator alohida grid bo'lgani uchun `auto` ustun qatorma-qator
 * har xil chiqadi va chiziqlar siljiydi — qiymat eni butun ro'yxatdagi eng uzun matndan olinadi.
 */
export function listColumns(list: readonly SceneListItem[], twoColumns: boolean): string {
  const value = Math.max(twoColumns ? 1.4 : 2.1, widest(list.map((i) => i.value)));
  const deltas = list.flatMap((i) => (i.delta ? [i.delta.text] : []));
  const bar = twoColumns
    ? 'minmax(24px,14%)'
    : deltas.length > 0
      ? 'minmax(60px,26%)'
      : 'minmax(80px,32%)';
  const columns = ['auto', 'minmax(0,1fr)', bar, `${value.toFixed(2)}em`];
  // Farq matni 0.85em shriftda yoziladi
  if (deltas.length > 0) columns.push(`${Math.max(2, widest(deltas) * 0.85).toFixed(2)}em`);
  return columns.join(' ');
}
