import { queryOptions } from '@tanstack/react-query';

import {
  responsibilitiesApi,
  type ResponsibilityEntityType,
  type ResponsibilityItem,
  type ResponsibilityOverview,
  type ResponsibilityOverviewUser,
} from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { responsibilityKey, responsibilityLabel } from '@/lib/responsibilities';
import type { Crime, CrimeMethod } from '@/types/models';

export interface OverviewRow {
  key: string;
  item: ResponsibilityItem;
  label: string;
  group: string;
  /** Oxirgi 30 kundagi yozuvlar; null — bu mezon bo'yicha hisoblanmaydi */
  count: number | null;
  owners: Array<{ user: ResponsibilityOverviewUser; source: 'ADMIN' | 'SELF' }>;
}

export function responsibilityOverviewQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.responsibilities.overview,
    queryFn: () => responsibilitiesApi.getOverview(),
    staleTime: 30_000,
  });
}

export type EntityCounts = Partial<Record<ResponsibilityEntityType, number>>;

export function countResponsibilitiesByUser(
  assignments: ResponsibilityOverview['assignments'],
): Map<string, EntityCounts> {
  const map = new Map<string, EntityCounts>();
  for (const a of assignments) {
    const counts = map.get(a.user_id) ?? {};
    counts[a.entity_type] = (counts[a.entity_type] ?? 0) + 1;
    map.set(a.user_id, counts);
  }
  return map;
}

export function overviewUserName(u: ResponsibilityOverviewUser): string {
  return [u.last_name, u.first_name].filter(Boolean).join(' ') || u.username;
}

export function usersWithoutResponsibility(
  data: ResponsibilityOverview,
): ResponsibilityOverviewUser[] {
  const busy = new Set(data.assignments.map((a) => a.user_id));
  // Rahbariyat barcha svodkani ko'radi — ogohlantirish faqat ijrochi hodimlar uchun
  return data.users.filter((u) => !busy.has(u.id) && u.role !== 'SUPER_ADMIN' && u.role !== 'BOSS');
}

/** Usul va moddalar qatorlari: ko'p yozuvlilari (e'tibor kerak bo'lganlari) tepada */
export function buildOverviewRows(
  data: ResponsibilityOverview,
  entity: ResponsibilityEntityType,
  methods: readonly Pick<CrimeMethod, 'id' | 'name' | 'group_name'>[],
  crimes: readonly Pick<Crime, 'id' | 'article' | 'title'>[],
): OverviewRow[] {
  const users = new Map(data.users.map((u) => [u.id, u]));
  const owners = new Map<string, OverviewRow['owners']>();
  for (const a of data.assignments) {
    const user = users.get(a.user_id);
    if (a.entity_type !== entity || !user) continue;
    const key = responsibilityKey(a);
    const list = owners.get(key) ?? [];
    list.push({ user, source: a.source });
    owners.set(key, list);
  }
  const byMethod = new Map<string, number>();
  const byCrime = new Map<string, number>();
  for (const c of data.counts) {
    if (c.entity_type !== entity) continue;
    if (c.crime_method_id)
      byMethod.set(c.crime_method_id, (byMethod.get(c.crime_method_id) ?? 0) + c.count);
    if (c.crime_id) byCrime.set(c.crime_id, (byCrime.get(c.crime_id) ?? 0) + c.count);
  }

  const row = (
    item: ResponsibilityItem,
    label: string,
    group: string,
    count: number | null,
  ): OverviewRow => {
    const key = responsibilityKey(item);
    return { key, item: { ...item, label }, label, group, count, owners: owners.get(key) ?? [] };
  };
  // Summa va takroriylik — cheksiz mezonlar: faqat kimdadir belgilangan bo'lsa ko'rsatiladi
  const special = new Map<string, OverviewRow>();
  for (const a of data.assignments) {
    if (a.entity_type !== entity || (a.criterion !== 'MIN_AMOUNT' && a.criterion !== 'REPEAT'))
      continue;
    const r = row(
      { entity_type: entity, criterion: a.criterion, min_amount: a.min_amount },
      responsibilityLabel(a),
      'Boshqa mezon',
      null,
    );
    special.set(r.key, r);
  }
  return [
    ...special.values(),
    ...methods.map((m) =>
      row(
        { entity_type: entity, criterion: 'CRIME_METHOD', crime_method_id: m.id },
        m.name,
        `Usul · ${m.group_name || 'Boshqa'}`,
        byMethod.get(m.id) ?? 0,
      ),
    ),
    ...crimes.map((c) =>
      row(
        { entity_type: entity, criterion: 'CRIME', crime_id: c.id },
        [c.article, c.title].filter(Boolean).join(' — ') || '—',
        'Modda',
        byCrime.get(c.id) ?? 0,
      ),
    ),
  ].sort((a, b) => (b.count ?? Infinity) - (a.count ?? Infinity) || 0);
}
