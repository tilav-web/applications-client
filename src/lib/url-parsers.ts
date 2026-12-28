// URL parametrlarini tekshirish: noto'g'ri qiymat `undefined` qaytaradi va standart qiymat ishlaydi.

/** Faqat ruxsat etilgan qiymatlardan biri */
export function oneOf<T extends string>(...allowed: readonly T[]) {
  return (raw: string): T | undefined =>
    (allowed as readonly string[]).includes(raw) ? (raw as T) : undefined;
}

/** Musbat butun son (sahifa raqami) */
export function parsePage(raw: string): number | undefined {
  return /^[1-9]\d{0,6}$/.test(raw) ? Number(raw) : undefined;
}

/** Sahifadagi qatorlar soni: API chegarasidan oshmaydi */
export function parseLimit(raw: string): number | undefined {
  const value = parsePage(raw);
  return value !== undefined && value <= 200 ? value : undefined;
}

/** YYYY-MM-DD ko'rinishidagi mavjud sana */
export function parseIsoDate(raw: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return undefined;
  const [, year, month, day] = match.map(Number);
  if (month < 1 || month > 12 || day < 1 || day > new Date(year, month, 0).getDate()) {
    return undefined;
  }
  return raw;
}

/** Yozuv identifikatori: faqat harf, raqam va chiziqcha */
export function parseId(raw: string): string | undefined {
  return /^[\w-]{1,64}$/.test(raw) ? raw : undefined;
}
