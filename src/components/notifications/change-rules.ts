import type { ChangeCatalogGroup, ChangeRules } from '@/lib/api';

/** Faqat standartdan farqi saqlanadi: keyin qo'shilgan maydonlar standart bilan ishlaydi */
export function setRules(
  rules: Readonly<Record<string, boolean>>,
  group: ChangeCatalogGroup,
  keys: readonly string[],
  on: boolean,
): Record<string, boolean> {
  const next = { ...rules };
  for (const key of keys) {
    if (on === group.default_on) delete next[key];
    else next[key] = on;
  }
  return next;
}

export const isOn = (rules: Record<string, boolean>, group: ChangeCatalogGroup, key: string) =>
  rules[key] ?? group.default_on;

export function signature(rules: ChangeRules): string {
  return JSON.stringify(
    Object.entries(rules)
      .map(([kind, r]) => [kind, Object.entries(r).sort(([a], [b]) => a.localeCompare(b))] as const)
      .filter(([, r]) => r.length > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}
