import { formatLocalDateISO } from '@/lib/date';

/** Tungi navbat: shu soatgacha "kecha" sanasi ham taklif qilinadi. */
export const NIGHT_SHIFT_END_HOUR = 9;

export interface NightShiftDates {
  today: string;
  yesterday: string;
}

/** Soat 09:00 gacha bugun va kecha sanalari (YYYY-MM-DD), keyin `null`. */
export function getNightShiftDates(now: Date): NightShiftDates | null {
  if (now.getHours() >= NIGHT_SHIFT_END_HOUR) return null;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return { today: formatLocalDateISO(now), yesterday: formatLocalDateISO(yesterday) };
}

export function isFutureDate(date: string, now: Date = new Date()): boolean {
  return Boolean(date) && date > formatLocalDateISO(now);
}
