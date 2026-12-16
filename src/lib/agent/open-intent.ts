import type { AnalystCardEntry } from '@/store/use-agent-hud-store';

const OPEN_VERB = /(^|\s)(och|ochib|ochgin|oching|ko['‘’ʻ]rsat)/iu;
const RECORD_ROUTE = /^\/applications\/[0-9a-f-]{36}$/i;
const LIST_ROUTE = /^\/applications(\?|$)/;

/** True when the employee asked to open the result ("…tushganini och", "…ni ochib ber"). */
export function asksToOpen(question: string): boolean {
  return OPEN_VERB.test(question);
}

/**
 * Where "…ni och" should go once the facts card is ready: the single matching application,
 * or the applications page with the same filters. `null` when the card has nothing to open.
 */
export function pickOpenTarget(entry: Pick<AnalystCardEntry, 'mode' | 'links'>): string | null {
  if (entry.mode === 'error') return null;
  const links = entry.links ?? [];
  const records = links.filter((l) => RECORD_ROUTE.test(l.route));
  const list = links.find((l) => LIST_ROUTE.test(l.route) && !RECORD_ROUTE.test(l.route));
  if (records.length === 1) return records[0].route;
  return list?.route ?? records[0]?.route ?? null;
}
