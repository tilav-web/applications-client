import { classifyCardInput } from '@/lib/card-number';

/** Server `luhnValid` (flow-value.util.ts) bilan bir xil algoritm. */
export function luhnValid(card: string): boolean {
  const d = card.replace(/\D/g, '');
  if (d.length < 12) return false;
  let sum = 0;
  let dbl = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = d.charCodeAt(i) - 48;
    if (dbl) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

/** Faqat to'liq (niqobsiz) 16 raqamli karta Luhn tekshiruvidan o'tmasa `true`. */
export function shouldWarnCardNumber(value: string | null | undefined): boolean {
  const card = classifyCardInput(value);
  return card.kind === 'full' && !luhnValid(card.value ?? '');
}
