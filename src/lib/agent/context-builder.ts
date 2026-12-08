import type { QueryClient } from '@tanstack/react-query';

import { getActivePageContextSnapshot } from '@/lib/agent/page-registry';
import type { ClientContextSnapshot, ReferenceHintItem } from '@/lib/agent/site-manifest';
import { queryKeys } from '@/lib/query-keys';

export const CLIENT_TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export function extractReferenceHints(raw: unknown): ReferenceHintItem[] {
  if (!raw) return [];
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'object' &&
        raw !== null &&
        'items' in raw &&
        Array.isArray((raw as { items?: unknown }).items)
      ? (raw as { items: unknown[] }).items
      : [];
  const out: ReferenceHintItem[] = [];
  for (const item of arr) {
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id : null;
    const name =
      typeof rec.name === 'string'
        ? rec.name
        : typeof rec.article === 'string'
          ? rec.article
          : typeof rec.label === 'string'
            ? rec.label
            : null;
    if (id && name) {
      out.push({ id, name });
    }
    if (out.length >= 80) break;
  }
  return out;
}

export function buildAgentClientContext(params: {
  pathname: string;
  userRole: string | null;
  isRoot: boolean;
  isAuthenticated: boolean;
  queryClient?: QueryClient | null;
}): ClientContextSnapshot {
  const qc = params.queryClient;
  const districts = qc
    ? extractReferenceHints(
        qc.getQueryData(queryKeys.references.districts) ??
          qc.getQueryData(queryKeys.references.districtsSelect),
      )
    : [];
  const crimes = qc
    ? extractReferenceHints(
        qc.getQueryData(queryKeys.references.crimes) ??
          qc.getQueryData(queryKeys.references.crimesSelect),
      )
    : [];
  const statuses = qc
    ? extractReferenceHints(
        qc.getQueryData(queryKeys.references.statuses) ??
          qc.getQueryData(queryKeys.references.statusesSelect),
      )
    : [];

  return {
    current_route: params.pathname,
    user_role: params.userRole,
    is_root: params.isRoot,
    is_authenticated: params.isAuthenticated,
    active_page: getActivePageContextSnapshot(),
    reference_hints: { districts, crimes, statuses },
    tab_id: CLIENT_TAB_ID,
    is_focused:
      typeof document !== 'undefined'
        ? !document.hidden && (typeof document.hasFocus === 'function' ? document.hasFocus() : true)
        : true,
  };
}

export function refreshActiveAgentQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({
    refetchType: 'active',
    predicate: (q) => {
      const head = q.queryKey[0];
      return head !== 'geo' && head !== 'regions' && head !== 'districts-autocomplete';
    },
  });
}
