import type { GraphCardRole, IGraphNode } from '@/types/models';

export interface RoleVisualConfig {
  label: string;
  shortLabel: string;
  accentColor: string;
  headerBgClass: string;
  headerBorderClass: string;
  badgeClass: string;
  dotClass: string;
  edgeStroke: string;
}

const NON_CARD_ROLES = new Set<GraphCardRole>([
  'ATM_TERMINAL',
  'CRYPTO_CASHOUT',
  'PLATFORM_CASHOUT',
  'BANK_ACCOUNT_OUT',
]);

export function isNonCardNode(node: IGraphNode): boolean {
  if (node.destinationType && node.destinationType !== 'CARD') return true;
  if (NON_CARD_ROLES.has(node.role)) return true;
  if (
    node.id.startsWith('ident__') ||
    node.id.startsWith('dest__') ||
    node.id.startsWith('cit__')
  ) {
    return true;
  }
  return false;
}

export function isPlasticCardNode(node: IGraphNode): boolean {
  if (isNonCardNode(node)) return false;
  const digits = (node.cardNumber || '').replace(/\D/g, '');
  return digits.length >= 12;
}

export function getRoleVisualConfig(node: IGraphNode): RoleVisualConfig {
  if (node.role === 'ATM_TERMINAL') {
    return {
      label: 'Naqdlashtirish (ATM)',
      shortLabel: 'ATM',
      accentColor: '#10b981',
      headerBgClass: 'bg-emerald-50/90 dark:bg-emerald-950/45',
      headerBorderClass: 'border-emerald-200/80 dark:border-emerald-800/60',
      badgeClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      dotClass: 'bg-emerald-500',
      edgeStroke: '#10b981',
    };
  }
  if (node.role === 'CRYPTO_CASHOUT') {
    return {
      label: 'Kripto / Birja',
      shortLabel: 'Kripto',
      accentColor: '#8b5cf6',
      headerBgClass: 'bg-violet-50/90 dark:bg-violet-950/45',
      headerBorderClass: 'border-violet-200/80 dark:border-violet-800/60',
      badgeClass:
        'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
      dotClass: 'bg-violet-500',
      edgeStroke: '#8b5cf6',
    };
  }
  if (node.role === 'PLATFORM_CASHOUT') {
    return {
      label: 'Onlayn Servis',
      shortLabel: 'Servis',
      accentColor: '#06b6d4',
      headerBgClass: 'bg-cyan-50/90 dark:bg-cyan-950/45',
      headerBorderClass: 'border-cyan-200/80 dark:border-cyan-800/60',
      badgeClass:
        'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
      dotClass: 'bg-cyan-500',
      edgeStroke: '#06b6d4',
    };
  }
  if (node.role === 'BANK_ACCOUNT_OUT') {
    return {
      label: 'Bank Hisob Raqami',
      shortLabel: 'Hisob',
      accentColor: '#64748b',
      headerBgClass: 'bg-slate-100/90 dark:bg-slate-800/60',
      headerBorderClass: 'border-slate-300/80 dark:border-slate-700',
      badgeClass:
        'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      dotClass: 'bg-slate-500',
      edgeStroke: '#64748b',
    };
  }
  if (
    node.role === 'MULE_DROPPER' ||
    node.isBlacklisted ||
    (node.riskScore && node.riskScore >= 70)
  ) {
    return {
      label: 'Firibgar / Dropper',
      shortLabel: 'Dropper',
      accentColor: '#ef4444',
      headerBgClass: 'bg-rose-50/90 dark:bg-rose-950/45',
      headerBorderClass: 'border-rose-200/80 dark:border-rose-800/60',
      badgeClass:
        'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
      dotClass: 'bg-rose-500',
      edgeStroke: '#ef4444',
    };
  }
  if (node.role === 'TRANSIT') {
    return {
      label: 'Tranzit Vositachi',
      shortLabel: 'Tranzit',
      accentColor: '#f59e0b',
      headerBgClass: 'bg-amber-50/90 dark:bg-amber-950/45',
      headerBorderClass: 'border-amber-200/80 dark:border-amber-800/60',
      badgeClass:
        'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
      dotClass: 'bg-amber-500',
      edgeStroke: '#f59e0b',
    };
  }
  return {
    label: 'Jabrlanuvchi',
    shortLabel: 'Manba',
    accentColor: '#3b82f6',
    headerBgClass: 'bg-blue-50/90 dark:bg-blue-950/45',
    headerBorderClass: 'border-blue-200/80 dark:border-blue-800/60',
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    dotClass: 'bg-blue-500',
    edgeStroke: '#3b82f6',
  };
}

export function formatCardHeaderTitle(node: IGraphNode): string {
  if (isNonCardNode(node)) {
    return node.cardNumber || node.maskedCard || node.bankName || 'Kanal';
  }
  const digits = (node.cardNumber || '').replace(/\D/g, '');
  if (digits.length === 16) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)} ${digits.slice(12, 16)}`;
  }
  return node.maskedCard || node.cardNumber || 'Karta';
}

export function formatCompactSum(amount?: number | null, currency = 'UZS'): string {
  if (amount === undefined || amount === null) return '—';
  const abs = Math.abs(amount);
  const curr = currency.toUpperCase();
  if (curr === 'UZS') {
    if (abs >= 1_000_000_000) {
      return `${(amount / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} mlrd`;
    }
    if (abs >= 1_000_000) {
      return `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, '')} mln`;
    }
    if (abs >= 1_000) {
      return `${Math.round(amount / 1_000)} ming`;
    }
  }
  return `${new Intl.NumberFormat('uz-UZ').format(Math.round(amount))} ${curr}`;
}

export function formatFullSum(amount?: number | null, currency = 'UZS'): string {
  if (amount === undefined || amount === null) return '—';
  return `${new Intl.NumberFormat('uz-UZ').format(Math.round(amount))} ${currency.toUpperCase()}`;
}

export function formatShortDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('uz-UZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}
