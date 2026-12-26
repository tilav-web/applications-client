import type {
  StaffActivityRow,
  StaffOverview,
  StaffOverviewRow,
  StaffPeriodKey,
  StaffPeriodParams,
  StaffResponsibleFilter,
  StaffTimelineFilter,
  StaffTimelineItem,
} from '@/lib/api';

import { formatDateDMY, formatLocalDateISO } from './date';

/** Hodimlar faoliyatini ko'ra oladigan rollar (server ham shuni tekshiradi) */
export const STAFF_ACTIVITY_ROLES: string[] = ['SUPER_ADMIN', 'BOSS'];

export const NO_DATA = 'ma’lumot yo‘q';

export const STAFF_PERIODS: { value: StaffPeriodKey; label: string }[] = [
  { value: 'today', label: 'Bugun' },
  { value: 'week', label: 'Hafta' },
  { value: 'month', label: 'Oy' },
  { value: 'custom', label: 'Oraliq' },
];

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** URL dan davr; noto'g'ri yoki chala oraliq bugungi kunga tushadi */
export function periodFromSearch(params: URLSearchParams): StaffPeriodParams {
  const period = STAFF_PERIODS.find((p) => p.value === params.get('period'))?.value ?? 'today';
  if (period !== 'custom') return { period };
  const today = formatLocalDateISO();
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? '';
  return {
    period,
    startDate: YMD.test(from) ? from : today,
    endDate: YMD.test(to) ? to : today,
  };
}

/** Davrni boshqa sahifaga o'tkazish uchun: "?period=week" */
export function periodSearch(p: StaffPeriodParams): string {
  const out = new URLSearchParams({ period: p.period });
  if (p.startDate) out.set('from', p.startDate);
  if (p.endDate) out.set('to', p.endDate);
  return `?${out.toString()}`;
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} daq`;
  return m ? `${h} soat ${m} daq` : `${h} soat`;
}

export type StaffState = 'all' | 'active' | 'idle' | 'never';

export const stateOf = (row: StaffActivityRow): Exclude<StaffState, 'all'> =>
  !row.last_active_at ? 'never' : row.active ? 'active' : 'idle';

export const STAFF_STATES: { value: StaffState; label: string }[] = [
  { value: 'all', label: 'Hammasi' },
  { value: 'active', label: 'Faol' },
  { value: 'idle', label: 'Davrda faol emas' },
  { value: 'never', label: 'Hech qachon kirmagan' },
];

export const SORT_KEYS = [
  'name',
  'last_active_at',
  'active_minutes',
  'created',
  'changed',
  'status_changed',
  'viewed',
  'responsible',
] as const;
export type StaffSortKey = (typeof SORT_KEYS)[number];

export function filterStaff(
  rows: readonly StaffOverviewRow[],
  f: { search: string; role: string; state: StaffState },
): StaffOverviewRow[] {
  const q = f.search.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (f.state === 'all' || stateOf(r) === f.state) &&
      (!f.role || r.role === f.role) &&
      (!q || r.name.toLowerCase().includes(q)),
  );
}

/** Ma'lumoti yo'q qatorlar yo'nalishdan qat'i nazar oxirida; teng bo'lsa ism bo'yicha */
export function sortStaff(
  rows: readonly StaffOverviewRow[],
  key: StaffSortKey,
  desc: boolean,
): StaffOverviewRow[] {
  const byName = (a: StaffOverviewRow, b: StaffOverviewRow) => a.name.localeCompare(b.name, 'uz');
  return [...rows].sort((a, b) => {
    if (key === 'name') return desc ? byName(b, a) : byName(a, b);
    const x = key === 'responsible' ? (a.responsible?.worked ?? null) : a[key];
    const y = key === 'responsible' ? (b.responsible?.worked ?? null) : b[key];
    if (x === null || y === null) return x === y ? byName(a, b) : x === null ? 1 : -1;
    const diff = x < y ? -1 : x > y ? 1 : 0;
    return (desc ? -diff : diff) || byName(a, b);
  });
}

/** Davr qisman yoki butunlay ma'lumot yig'ilishidan oldin bo'lsa — izoh */
export function trackingNotes({
  period,
  tracked_since: since,
}: Pick<StaffOverview, 'period' | 'tracked_since'>): string[] {
  const late = (day: string | null) => !day || day > period.start_day;
  const note = (label: string, day: string | null) =>
    late(day) ? [`${label} ${day ? `${formatDateDMY(day)} dan` : 'hali'} yig‘ila boshlagan`] : [];
  return [
    ...note('Faol vaqt', since.active),
    ...note('O‘zgartirilgan yozuvlar', since.changed),
    ...note('Ko‘rish va eksport', since.audit),
  ];
}

export const SECTION_LABELS: Record<string, string> = {
  dashboard: 'Boshqaruv markazi',
  applications: 'Murojaatlar',
  'criminal-cases': 'Jinoyat ishlari',
  'detected-crimes': 'Aniqlangan jinoyatlar',
  citizens: 'Fuqarolar',
  cards: 'Kartalar',
  dossier: 'Dosye',
  transfers: 'O‘tkazmalar',
  'financial-flow': 'Moliyaviy oqim',
  reports: 'Hisobotlar',
  comparison: 'Solishtirish',
  references: 'Ma’lumotnomalar',
  'regional-summaries': 'Viloyat svodkasi',
  templates: 'Shablonlar',
  users: 'Hodimlar',
  responsibilities: 'Mas’uliyatlar',
  'staff-activity': 'Hodimlar faoliyati',
  audit: 'Audit',
  admin: 'Boshqaruv',
  'map-settings': 'Xarita sozlamalari',
  'watch-notes': 'Eslatmalar',
  profile: 'Profil',
  other: 'Boshqa',
};

export const TIMELINE_FILTERS: { value: StaffTimelineFilter | 'all'; label: string }[] = [
  { value: 'all', label: 'Hammasi' },
  { value: 'created', label: 'Kiritgan' },
  { value: 'changed', label: 'O‘zgartirgan' },
  { value: 'viewed', label: 'Ko‘rgan' },
  { value: 'export', label: 'Eksport va import' },
];

export const RESPONSIBLE_FILTERS: { value: StaffResponsibleFilter | 'total'; label: string }[] = [
  { value: 'untouched', label: 'Tegmagan' },
  { value: 'overdue', label: 'Muddati o‘tgan' },
  { value: 'other', label: 'Boshqa mas’ul ishlagan' },
  { value: 'opened', label: 'Ochib ko‘rgan' },
  { value: 'changed', label: 'O‘zgartirgan' },
  { value: 'total', label: 'Hammasi' },
];

const RECORD_PATHS: Record<string, string> = {
  application: '/applications/',
  criminal_case: '/criminal-cases/',
  detected_crime: '/detected-crimes/',
  citizen: '/citizens/',
  card: '/cards/',
  phone: '/dossier/phone/',
  identifier: '/dossier/identifier/',
};

export function recordPath(item: {
  entity_type: string | null;
  entity_id: string | null;
  deleted?: boolean;
}): string | null {
  const base = item.entity_type && RECORD_PATHS[item.entity_type];
  return base && item.entity_id && !item.deleted ? base + item.entity_id : null;
}

const OBJECTS: Record<string, string> = {
  application: 'murojaatini',
  criminal_case: 'jinoyat ishini',
  detected_crime: 'aniqlangan jinoyatini',
  citizen: 'fuqaro ma’lumotini',
  card: 'karta ma’lumotini',
  phone: 'telefon dosyesini',
  identifier: 'identifikator dosyesini',
};

const VERBS: Record<string, string> = {
  created: 'kiritdi',
  changed: 'tahrirladi',
  viewed: 'ko‘rdi',
  other: 'qo‘shdi',
};

/** Yozuv nomidan keyingi matn: "murojaatini tahrirladi" */
export function workText(item: StaffTimelineItem): string {
  if (item.kind === 'login') return 'Tizimga kirdi';
  if (item.kind === 'export' || item.kind === 'import') return item.detail ?? 'Fayl yuklab olindi';
  if (item.kind === 'status') return 'murojaati holatini o‘zgartirdi';
  const object =
    OBJECTS[item.entity_type ?? ''] ?? `(${(item.entity ?? 'yozuv').toLowerCase()}) yozuvini`;
  return `${object} ${VERBS[item.kind] ?? 'o‘zgartirdi'}`;
}
