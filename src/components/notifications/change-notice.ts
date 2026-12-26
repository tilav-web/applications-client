import type { NotificationItem } from '@/lib/api';

interface ChangeLine {
  key: string;
  op: 'edit' | 'add' | 'remove';
  label: string;
  old: string | null;
  new: string | null;
}

export interface ChangeNotice {
  lines: ChangeLine[];
  more: number;
  actor: string;
  role: string;
  at: string;
  reasons: string[];
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Xabarda aniq farq bo'lsa — uni qaytaradi (eski va umumiy xabarlarda null) */
export function parseChangeNotice(item: NotificationItem): ChangeNotice | null {
  const m = item.metadata;
  if (item.type !== 'RECORD_CHANGED' && item.type !== 'RESPONSIBILITY_LOST') return null;
  if (!m || !Array.isArray(m.changes) || m.changes.length === 0) return null;
  return {
    lines: m.changes as ChangeLine[],
    more: typeof m.more === 'number' ? m.more : 0,
    actor: text(m.actor),
    role: text(m.role),
    at: text(m.at),
    reasons: Array.isArray(m.reasons) ? m.reasons.map(text).filter(Boolean) : [],
  };
}
