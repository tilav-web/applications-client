/** Server `quality_issue` qiymatlari (GET /applications, eksport va filtr bo'yicha ommaviy amallar). */
export const QUALITY_ISSUE_OPTIONS = [
  { value: 'any', label: 'Har qanday kamchilik' },
  { value: 'no_damage', label: 'Zarar kiritilmagan' },
  { value: 'damage_in_text', label: 'Summa matnda qolgan' },
  { value: 'bad_card', label: 'Karta raqami shubhali' },
  { value: 'transfer_no_date', label: 'O‘tkazma sanasi yo‘q' },
  { value: 'transfer_no_amount', label: 'O‘tkazma summasi yo‘q' },
  { value: 'no_method', label: 'Jinoyat usuli yo‘q' },
  { value: 'repeat_unlinked', label: 'Takroriy, bog‘lanmagan' },
];

/** Noma'lum qiymat (masalan, eski yoki qo'lda yozilgan URL) e'tiborsiz qoldiriladi. */
export function parseQualityIssue(raw: string | null | undefined): string {
  return QUALITY_ISSUE_OPTIONS.some((o) => o.value === raw) ? (raw as string) : '';
}
