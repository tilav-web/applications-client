import type {
  FlowEdgeStatus,
  FlowEdgeView,
  FlowIssueSeverity,
  FlowPreviewResult,
  FlowTargetKind,
} from '@/lib/api/flow-import';

export const EMPTY_EDGES: FlowEdgeView[] = [];

export function formatCard(card: string | null | undefined): string {
  if (!card) return '—';
  return card.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatAmount(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
    .format(n)
    .replace(/\u00A0/g, ' ');
}

/** `2026-11-08T15:54:53+05:00` → `08.11.2026 15:54:53` (Toshkent vaqti, serverdan kelgan ko'rinishda) */
export function formatAt(
  iso: string | null | undefined,
  precision?: 'second' | 'minute' | null,
): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}${precision === 'minute' ? '' : `:${m[6]}`}`;
}

/** Tahrir maydoni uchun: ISO → `2026-11-08 15:54:53` */
export function isoToEditable(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 19).replace('T', ' ');
}

export const STATUS_META: Record<
  FlowEdgeStatus,
  { label: string; short: string; badge: string; row: string; cell: string }
> = {
  new: {
    label: 'Yangi yaratiladi',
    short: 'Yangi',
    badge: 'bg-info/10 text-info border-info/30',
    row: 'border-l-info',
    cell: 'bg-info/15',
  },
  exists: {
    label: 'Bazada bor — mavjud yozuvga bog‘lanadi',
    short: 'Bazada bor',
    badge: 'bg-success/10 text-success border-success/30',
    row: 'border-l-success',
    cell: 'bg-success/15',
  },
  similar: {
    label: 'O‘xshash yozuv bor — qaror kerak',
    short: 'Qaror kerak',
    badge: 'bg-warning/10 text-warning border-warning/40',
    row: 'border-l-warning',
    cell: 'bg-warning/20',
  },
  error: {
    label: 'Xato — tuzating yoki chiqaring',
    short: 'Xato',
    badge: 'bg-danger/10 text-danger border-danger/30',
    row: 'border-l-danger',
    cell: 'bg-danger/20',
  },
  excluded: {
    label: 'Importdan chiqarilgan',
    short: 'Chiqarilgan',
    badge: 'bg-muted text-muted-foreground border-border',
    row: 'border-l-border',
    cell: 'bg-muted line-through',
  },
};

export const SEVERITY_META: Record<FlowIssueSeverity, { label: string; text: string; bg: string }> =
  {
    error: { label: 'Xato', text: 'text-danger', bg: 'bg-danger/10 border-danger/30' },
    warning: {
      label: 'Ogohlantirish',
      text: 'text-warning',
      bg: 'bg-warning/10 border-warning/30',
    },
    info: { label: 'Ma‘lumot', text: 'text-info', bg: 'bg-info/10 border-info/30' },
  };

export const TARGET_LABEL: Record<FlowTargetKind, string> = {
  CARD: 'Karta',
  CASH: 'Bankomat (naqd)',
  PLATFORM: 'To‘lov / merchant',
  CRYPTO: 'Kripto-birja / hamyon',
  OTHER: 'Boshqa kanal',
};

export const FIELD_LABEL: Record<string, string> = {
  card_from: 'Jo‘natuvchi karta',
  amount: 'Summa',
  at: 'Vaqt',
  terminal: 'Terminal ID',
  merchant_id: 'Merchant ID',
  description: 'Tavsif / Ilova',
  target: 'Qabul qiluvchi',
  note: 'Izoh',
};

/** `C3` → { row: 3, col: 3 } */
export function parseCellAddress(addr: string): { row: number; col: number } | null {
  const m = /^([A-Z]+)(\d+)$/.exec(addr);
  if (!m) return null;
  let col = 0;
  for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(m[2]), col };
}

export function colLetter(col: number): string {
  let s = '';
  let n = col;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** PDF OCR ishonchi shundan past bo'lsa — sariq (server OCR_CONFIDENCE_WARN bilan bir xil) */
export const OCR_LOW = 75;

/**
 * Zanjir boshidagi (jabrlanuvchi) kartani arizaga oldindan bog'lash:
 * - ariza ichidan ochilganda — shu ariza;
 * - aks holda: fayldagi birinchi o'tkazma arizada hodim kiritgan o'tkazmaga mos kelsa — o'sha ariza,
 *   yoki karta faqat bitta arizada jabrlanuvchi kartasi bo'lsa — o'sha ariza.
 * Hodim keyin ro'yxatdan boshqasini tanlashi yoki "Arizasiz" qilishi mumkin.
 */
export function defaultAssignments(
  result: FlowPreviewResult,
  applicationId?: string,
): Record<string, string | null> {
  if (!applicationId) {
    const auto: Record<string, string | null> = {};
    for (const root of result.roots) {
      const anchored = new Set(
        result.edges
          .filter((e) => e.rootCard === root && e.depth === 0)
          .map((e) => e.match?.exact?.applicationId)
          .filter((id): id is string => Boolean(id)),
      );
      const suggestions = result.rootSuggestions[root] ?? [];
      if (anchored.size === 1) auto[root] = [...anchored][0];
      else if (anchored.size === 0 && suggestions.length === 1) auto[root] = suggestions[0].id;
    }
    return auto;
  }
  const out: Record<string, string | null> = {};
  for (const root of result.roots) {
    if ((result.rootSuggestions[root] ?? []).some((s) => s.id === applicationId))
      out[root] = applicationId;
  }
  if (!Object.keys(out).length && result.roots.length === 1) out[result.roots[0]] = applicationId;
  return out;
}
