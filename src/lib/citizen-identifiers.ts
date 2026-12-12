const CYRILLIC_LOOKALIKES: Record<string, string> = {
  А: 'A',
  В: 'B',
  С: 'C',
  Е: 'E',
  К: 'K',
  М: 'M',
  Н: 'H',
  О: 'O',
  Р: 'P',
  Т: 'T',
  Х: 'X',
};

/** Pasportni server bilan bir xil normallashtirish: bo'shliqsiz, KATTA, kirill o'xshash harflar lotinga. */
export function normalizePassportInput(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .replace(/[АВСЕКМНОРТХ]/g, (ch) => CYRILLIC_LOOKALIKES[ch] ?? ch);
}

/**
 * Pasport (2 lotin harf + 7 raqam) va JSHSHIR (14 raqam) formatini tekshiradi.
 * Bazadagi eski qiymat o'zgarmagan bo'lsa (stored) xato qaytarilmaydi.
 */
export function getCitizenIdentifierError(
  values: { passport?: string | null; pinfl?: string | null },
  stored?: { passport?: string | null; pinfl?: string | null } | null,
): string | null {
  const pinfl = (values.pinfl ?? '').trim();
  if (pinfl) {
    const digits = pinfl.replace(/[\s-]+/g, '');
    const same = Boolean(stored?.pinfl) && digits === (stored?.pinfl ?? '').replace(/\D/g, '');
    if (!same && !/^\d{14}$/.test(digits)) return "JShShIR (PINFL) 14 ta raqam bo'lishi kerak";
  }
  const passport = normalizePassportInput(values.passport);
  if (passport) {
    const same = Boolean(stored?.passport) && passport === normalizePassportInput(stored?.passport);
    if (!same && !/^[A-Z]{2}\d{7}$/.test(passport)) {
      return "Pasport formati to'g'ri emas (masalan: AC1234567)";
    }
  }
  return null;
}
