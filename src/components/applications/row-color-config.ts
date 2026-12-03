import type { CSSProperties } from 'react';

import type { Application, ApplicationRowColor, ApplicationRowColorItem } from '@/types/models';

export interface RowColorOption {
  key: ApplicationRowColor;
  label: string;
  meaning: string;
  hexColor: string;
  dotClass: string;
  swatchClass: string;
  rowClass: string;
  stickyCellClass: string;
  dotStyle?: CSSProperties;
  swatchStyle?: CSSProperties;
  rowStyle?: CSSProperties;
  stickyCellStyle?: CSSProperties;
}

interface BuiltinThemePreset {
  defaultHex: string;
  dotClass: string;
  swatchClass: string;
  rowClass: string;
  stickyCellClass: string;
}

const BUILTIN_PRESETS: Record<string, BuiltinThemePreset> = {
  yellow: {
    defaultHex: '#F59E0B',
    dotClass: 'bg-amber-400 ring-amber-500/40',
    swatchClass: 'bg-amber-400 hover:bg-amber-500 border-amber-500/70 text-amber-950',
    rowClass:
      'bg-amber-100/85 hover:bg-amber-200/75 dark:bg-amber-500/[0.16] dark:hover:bg-amber-500/[0.24]',
    stickyCellClass:
      'bg-amber-100/95 group-hover:bg-amber-200/85 dark:bg-amber-950/90 dark:group-hover:bg-amber-900/80 border-l-[3px] border-l-amber-400',
  },
  red: {
    defaultHex: '#EF4444',
    dotClass: 'bg-rose-500 ring-rose-500/40',
    swatchClass: 'bg-rose-500 hover:bg-rose-600 border-rose-600/70 text-white',
    rowClass:
      'bg-rose-100/80 hover:bg-rose-200/70 dark:bg-rose-500/[0.16] dark:hover:bg-rose-500/[0.24]',
    stickyCellClass:
      'bg-rose-100/95 group-hover:bg-rose-200/85 dark:bg-rose-950/90 dark:group-hover:bg-rose-900/80 border-l-[3px] border-l-rose-500',
  },
  green: {
    defaultHex: '#10B981',
    dotClass: 'bg-emerald-500 ring-emerald-500/40',
    swatchClass: 'bg-emerald-500 hover:bg-emerald-600 border-emerald-600/70 text-white',
    rowClass:
      'bg-emerald-100/80 hover:bg-emerald-200/70 dark:bg-emerald-500/[0.15] dark:hover:bg-emerald-500/[0.23]',
    stickyCellClass:
      'bg-emerald-100/95 group-hover:bg-emerald-200/85 dark:bg-emerald-950/90 dark:group-hover:bg-emerald-900/80 border-l-[3px] border-l-emerald-500',
  },
  blue: {
    defaultHex: '#0EA5E9',
    dotClass: 'bg-sky-500 ring-sky-500/40',
    swatchClass: 'bg-sky-500 hover:bg-sky-600 border-sky-600/70 text-white',
    rowClass:
      'bg-sky-100/80 hover:bg-sky-200/70 dark:bg-sky-500/[0.15] dark:hover:bg-sky-500/[0.23]',
    stickyCellClass:
      'bg-sky-100/95 group-hover:bg-sky-200/85 dark:bg-sky-950/90 dark:group-hover:bg-sky-900/80 border-l-[3px] border-l-sky-500',
  },
  purple: {
    defaultHex: '#A855F7',
    dotClass: 'bg-purple-500 ring-purple-500/40',
    swatchClass: 'bg-purple-500 hover:bg-purple-600 border-purple-600/70 text-white',
    rowClass:
      'bg-purple-100/80 hover:bg-purple-200/70 dark:bg-purple-500/[0.16] dark:hover:bg-purple-500/[0.24]',
    stickyCellClass:
      'bg-purple-100/95 group-hover:bg-purple-200/85 dark:bg-purple-950/90 dark:group-hover:bg-purple-900/80 border-l-[3px] border-l-purple-500',
  },
  orange: {
    defaultHex: '#F97316',
    dotClass: 'bg-orange-500 ring-orange-500/40',
    swatchClass: 'bg-orange-500 hover:bg-orange-600 border-orange-600/70 text-white',
    rowClass:
      'bg-orange-100/80 hover:bg-orange-200/70 dark:bg-orange-500/[0.16] dark:hover:bg-orange-500/[0.24]',
    stickyCellClass:
      'bg-orange-100/95 group-hover:bg-orange-200/85 dark:bg-orange-950/90 dark:group-hover:bg-orange-900/80 border-l-[3px] border-l-orange-500',
  },
};

export const DEFAULT_ROW_COLOR_ITEMS: Array<
  Pick<ApplicationRowColorItem, 'code' | 'name' | 'meaning' | 'hex_color' | 'sort_order'>
> = [
  {
    code: 'yellow',
    name: 'Sariq',
    meaning: 'Nazoratda / Kutilmoqda',
    hex_color: '#F59E0B',
    sort_order: 1,
  },
  {
    code: 'red',
    name: 'Qizil',
    meaning: 'Shoshilinch / Muhim ariza',
    hex_color: '#EF4444',
    sort_order: 2,
  },
  {
    code: 'green',
    name: 'Yashil',
    meaning: 'Tekshirilgan / Tasdiqlangan',
    hex_color: '#10B981',
    sort_order: 3,
  },
  {
    code: 'blue',
    name: 'Ko‘k',
    meaning: 'Jarayonda / Ishlanmoqda',
    hex_color: '#0EA5E9',
    sort_order: 4,
  },
  {
    code: 'purple',
    name: 'Binafsha',
    meaning: 'Alohida topshiriq',
    hex_color: '#A855F7',
    sort_order: 5,
  },
  {
    code: 'orange',
    name: 'To‘q sariq',
    meaning: 'Muddati yaqinlashgan',
    hex_color: '#F97316',
    sort_order: 6,
  },
];

function normalizeHex(hex?: string | null): string {
  const cleaned = (hex || '').trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(cleaned) ? cleaned : '#3B82F6';
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeHex(hex);
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isLightHex(hex: string): boolean {
  const normalized = normalizeHex(hex);
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.68;
}

function toRowColorOption(
  item: Pick<ApplicationRowColorItem, 'code' | 'name' | 'meaning' | 'hex_color'>,
): RowColorOption {
  const code = item.code.trim().toLowerCase();
  const hex = normalizeHex(item.hex_color);
  const preset = BUILTIN_PRESETS[code];

  if (preset && preset.defaultHex === hex) {
    return {
      key: code,
      label: item.name,
      meaning: item.meaning || item.name,
      hexColor: hex,
      ...preset,
    };
  }

  return {
    key: code,
    label: item.name,
    meaning: item.meaning || item.name,
    hexColor: hex,
    dotClass: '',
    swatchClass: isLightHex(hex) ? 'text-slate-950' : 'text-white',
    rowClass: 'hover:brightness-95 dark:hover:brightness-110',
    stickyCellClass: 'border-l-[3px]',
    dotStyle: {
      backgroundColor: hex,
      boxShadow: `0 0 0 2px ${hexToRgba(hex, 0.35)}`,
    },
    swatchStyle: {
      backgroundColor: hex,
      borderColor: hex,
    },
    rowStyle: {
      backgroundColor: hexToRgba(hex, 0.14),
    },
    stickyCellStyle: {
      borderLeftColor: hex,
      backgroundColor: hexToRgba(hex, 0.18),
    },
  };
}

export const ROW_COLOR_OPTIONS: RowColorOption[] = DEFAULT_ROW_COLOR_ITEMS.map(toRowColorOption);

export function buildRowColorOptions(items?: ApplicationRowColorItem[] | null): RowColorOption[] {
  if (!items || items.length === 0) return ROW_COLOR_OPTIONS;
  return items.map(toRowColorOption);
}

const DEFAULT_ROW_COLOR_MAP = new Map<string, RowColorOption>(
  ROW_COLOR_OPTIONS.map((opt) => [opt.key, opt]),
);

export function getRowColorMeta(
  color?: ApplicationRowColor | null,
  options?: RowColorOption[],
): RowColorOption | null {
  if (!color) return null;
  const normalized = color.trim().toLowerCase();
  if (options && options.length > 0) {
    const found = options.find((opt) => opt.key === normalized);
    if (found) return found;
  }
  return DEFAULT_ROW_COLOR_MAP.get(normalized) || null;
}

export function formatRowColorTime(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) {
    return date.toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleString('uz-UZ', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRowColorTooltip(
  app: Pick<Application, 'row_color' | 'row_color_by' | 'row_color_updated_at'>,
  canWrite: boolean,
  options?: RowColorOption[],
): string {
  const meta = getRowColorMeta(app.row_color, options);
  if (!meta) {
    return canWrite ? 'Qator rangini belgilash (yoki qatorga o‘ng tugma bosing)' : 'Rangsiz';
  }
  const parts: string[] = [meta.meaning || meta.label];
  if (app.row_color_by) parts.push(app.row_color_by);
  const formattedTime = formatRowColorTime(app.row_color_updated_at);
  if (formattedTime) parts.push(formattedTime);
  if (canWrite) parts.push('(o‘zgartirish uchun bosing)');
  return parts.join(' • ');
}
