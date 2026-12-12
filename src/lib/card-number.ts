export const CARD_NUMBER_16_MESSAGE = "Karta raqami 16 ta raqamdan iborat bo'lishi kerak";
export const MASKED_CARD_HINT =
  "Yashirin karta (SMS): karta raqami bazaga to'liq raqamsiz, niqob bilan saqlanadi";

export type CardInputKind = 'empty' | 'full' | 'masked' | 'invalid';

const MASK_TEST = /[*xX\u0445\u0425\u2022]/;

/**
 * Server `classifyCardInput` bilan bir xil qoida:
 * 16 raqam -> 'full'; niqob (*, x, х) + 6..15 ko'rinadigan raqam -> 'masked'; bo'sh -> 'empty'; qolgani 'invalid'.
 */
export function classifyCardInput(value: string | null | undefined): {
  kind: CardInputKind;
  value?: string;
} {
  const raw = (value ?? '').trim();
  if (!raw) return { kind: 'empty' };
  if (!MASK_TEST.test(raw)) {
    const digits = raw.replace(/\D/g, '');
    return digits.length === 16 ? { kind: 'full', value: digits } : { kind: 'invalid' };
  }
  const compact = raw.replace(/[\s-]+/g, '').replace(/[xX\u0445\u0425\u2022]/g, '*');
  if (/[^\d*]/.test(compact)) return { kind: 'invalid' };
  const visible = compact.replace(/\D/g, '').length;
  if (visible < 6 || visible > 15) return { kind: 'invalid' };
  const m = /^(\d*)\*+(\d*)$/.exec(compact);
  if (m) return { kind: 'masked', value: `${m[1]}${'*'.repeat(16 - visible)}${m[2]}` };
  return compact.length === 16 ? { kind: 'masked', value: compact } : { kind: 'invalid' };
}

/**
 * Karta maydoni to'ldirilgan bo'lsa: 16 raqam yoki yashirin (niqoblangan) karta bo'lishi shart.
 * Bo'sh maydon xato emas (karta ixtiyoriy).
 */
export function isCardNumberInputValid(value: string | null | undefined): boolean {
  return classifyCardInput(value).kind !== 'invalid';
}

export function isMaskedCardInput(value: string | null | undefined): boolean {
  return classifyCardInput(value).kind === 'masked';
}

/** Serverga yuboriladigan qiymat: to'liq karta -> toza raqamlar; yashirin -> niqob; boshqasi -> raqamlar. */
export function cardNumberForPayload(value: string | null | undefined): string {
  const c = classifyCardInput(value);
  if ((c.kind === 'full' || c.kind === 'masked') && c.value) return c.value;
  return (value ?? '').replace(/\D/g, '');
}
