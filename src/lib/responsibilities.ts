import { queryOptions } from '@tanstack/react-query';

import {
  responsibilitiesApi,
  type ResponsibilityEntityType,
  type ResponsibilityInput,
  type ResponsibilityItem,
} from '@/lib/api';
import { formatAmountInput } from '@/lib/formatters';
import { queryKeys } from '@/lib/query-keys';

export const RESPONSIBILITY_ENTITIES: ReadonlyArray<{
  value: ResponsibilityEntityType;
  label: string;
}> = [
  { value: 'APPLICATION', label: 'Murojaatlar' },
  { value: 'CRIMINAL_CASE', label: 'Qo‘zg‘atilgan jinoyatlar' },
  { value: 'DETECTED_CRIME', label: 'Aniqlangan jinoyatlar' },
];

export const RESPONSIBILITY_ENTITY_LABELS: Record<ResponsibilityEntityType, string> = {
  APPLICATION: 'Murojaatlar',
  CRIMINAL_CASE: 'Qo‘zg‘atilgan jinoyatlar',
  DETECTED_CRIME: 'Aniqlangan jinoyatlar',
};

export const EMPTY_RESPONSIBILITIES: ResponsibilityItem[] = [];

/** Server bilan bir xil kalit (server: responsibility.types.ts) */
export function responsibilityKey(r: ResponsibilityInput): string {
  const value =
    r.criterion === 'CRIME_METHOD'
      ? r.crime_method_id
      : r.criterion === 'CRIME'
        ? r.crime_id
        : r.criterion === 'MIN_AMOUNT'
          ? Number(r.min_amount)
          : '';
  return `${r.entity_type}|${r.criterion}|${value ?? ''}`;
}

export function sameResponsibilities(
  a: readonly ResponsibilityInput[],
  b: readonly ResponsibilityInput[],
): boolean {
  if (a.length !== b.length) return false;
  const keys = new Set(a.map(responsibilityKey));
  return b.every((r) => keys.has(responsibilityKey(r)));
}

/** `from` turidagi sozlamani boshqa turlarga to'liq ko'chiradi (ulardagi eskisi almashadi) */
export function copyToOtherEntities(
  items: readonly ResponsibilityItem[],
  from: ResponsibilityEntityType,
): ResponsibilityItem[] {
  const own = items.filter((r) => r.entity_type === from);
  const existing = new Map(items.map((r) => [responsibilityKey(r), r]));
  return RESPONSIBILITY_ENTITIES.flatMap(({ value }) =>
    value === from
      ? own
      : own.map((r) => {
          const copy: ResponsibilityItem = { ...r, entity_type: value, source: undefined };
          return existing.get(responsibilityKey(copy)) ?? copy;
        }),
  );
}

export function responsibilityLabel(r: ResponsibilityItem): string {
  if (r.criterion === 'MIN_AMOUNT') {
    return `Zarar ${formatAmountInput(r.min_amount)} so‘mdan yuqori`;
  }
  if (r.criterion === 'REPEAT') return 'Takroriy murojaat yoki karta';
  return r.label ?? '—';
}

export function myResponsibilitiesQueryOptions() {
  return queryOptions({
    queryKey: queryKeys.responsibilities.mine,
    queryFn: () => responsibilitiesApi.getMine(),
    staleTime: 5 * 60_000,
  });
}

/** 409 ADMIN_RESPONSIBILITY: admin belgilagan qaysi mas'uliyatlar o'zgarayotgani */
export function adminLockedItems(err: unknown): ResponsibilityItem[] | null {
  if (typeof err !== 'object' || err === null || !('response' in err)) return null;
  const data = (err as { response?: { data?: { code?: string; items?: ResponsibilityItem[] } } })
    .response?.data;
  return data?.code === 'ADMIN_RESPONSIBILITY' ? (data.items ?? []) : null;
}
