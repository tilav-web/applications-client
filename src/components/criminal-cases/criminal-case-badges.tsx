import type { CriminalCasePlatform, CriminalCaseProceduralStage } from '@/types/models';

export const PROCEDURAL_STAGE_META: Record<
  CriminalCaseProceduralStage,
  { label: string; shortLabel: string; colorHex: string; badgeClass: string }
> = {
  SENT_TO_COURT: {
    label: 'Sudga yuborildi',
    shortLabel: 'Sudga',
    colorHex: '#10b981',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  TERMINATED: {
    label: 'Tugatilgan / Yarashuv',
    shortLabel: 'Tugatilgan',
    colorHex: '#3b82f6',
    badgeClass: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  },
  WANTED: {
    label: 'Qidiruvda',
    shortLabel: 'Qidiruvda',
    colorHex: '#a855f7',
    badgeClass: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  },
  IN_INVESTIGATION: {
    label: 'Faol tergovda',
    shortLabel: 'Tergovda',
    colorHex: '#0ea5e9',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  SUSPENDED_UNKNOWN: {
    label: 'To‘xtatilgan (noma’lum)',
    shortLabel: 'To‘xtatilgan',
    colorHex: '#f59e0b',
    badgeClass: 'bg-muted text-muted-foreground border-border',
  },
};

export const PLATFORM_LABELS: Record<CriminalCasePlatform, string> = {
  TELEGRAM: 'Telegram',
  INSTAGRAM: 'Instagram',
  OLX: 'OLX / Savdo',
  BANK_APP: 'Bank / To‘lov',
  SMS_CALL: 'SMS / Qo‘ng‘iroq',
  GAME: 'O‘yin (PUBG)',
  WEBSITE: 'Veb / Havola',
  OTHER: 'Boshqa',
};

export function formatCriminalCaseDamage(
  amount?: string | number | null,
  currency?: string | null,
): string | null {
  if (amount === null || amount === undefined || amount === '') return null;
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  const formatted = Math.round(num)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const curr = (currency || 'UZS').toUpperCase();
  if (curr === 'UZS') return `${formatted} so‘m`;
  return `${formatted} ${curr}`;
}

export function formatCompactUzs(amount?: number | null): string {
  if (!amount || !Number.isFinite(amount) || amount <= 0) return '0 so‘m';
  if (amount >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(2)} mlrd so‘m`;
  }
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)} mln so‘m`;
  }
  return `${Math.round(amount).toLocaleString('uz-UZ')} so‘m`;
}
