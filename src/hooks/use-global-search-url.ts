import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

const QUERY_KEY = 'gs';
const CATEGORY_KEY = 'gs_cat';
const COMMIT_DELAY_MS = 220;

/** React Router tarixdagi o'rnini `history.state.idx` da saqlaydi. */
function historyIndex(): number | null {
  const state = window.history.state as { idx?: unknown } | null;
  return typeof state?.idx === 'number' ? state.idx : null;
}

/**
 * Ctrl+K oynasining holati URL'da (`?gs=matn&gs_cat=cards`): natija ochilgach "Ortga" bosilsa
 * qidiruv o'sha holida qaytadi.
 *
 * - Oyna ochilishi va bo'lim tanlash tarixga yozuv qo'shadi, matn yozish joriy yozuvni yangilaydi.
 * - Yopilganda oyna qo'shgan yozuvlar ortga o'raladi, tarixda ortiqcha qadam qolmaydi.
 */
export function useGlobalSearchUrl() {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const committedQuery = params.get(QUERY_KEY) ?? '';
  const open = params.has(QUERY_KEY);
  const category = params.get(CATEGORY_KEY) || 'all';

  const [draft, setDraft] = useState<string | null>(null);
  const [prevKey, setPrevKey] = useState(location.key);
  if (prevKey !== location.key) {
    setPrevKey(location.key);
    setDraft(null);
  }

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const openedFrom = useRef<number | null>(null);
  const latest = useRef({ search: location.search, state: location.state as unknown, draft });
  useEffect(() => {
    latest.current = { search: location.search, state: location.state as unknown, draft };
  });
  useEffect(() => () => clearTimeout(timer.current), [location.key]);

  const update = useCallback(
    (change: (next: URLSearchParams) => void, replace: boolean) => {
      const next = new URLSearchParams(latest.current.search);
      change(next);
      const search = next.toString();
      void navigate(
        { search: search ? `?${search}` : '' },
        { replace, state: latest.current.state, preventScrollReset: true, flushSync: true },
      );
    },
    [navigate],
  );

  const setOpen = useCallback(
    (nextOpen: boolean, initialQuery?: string) => {
      const isOpen = new URLSearchParams(latest.current.search).has(QUERY_KEY);
      if (nextOpen) {
        if (isOpen && initialQuery === undefined) return;
        if (!isOpen) openedFrom.current = historyIndex();
        update((next) => next.set(QUERY_KEY, initialQuery ?? ''), isOpen);
        return;
      }
      if (!isOpen) return;
      clearTimeout(timer.current);
      const from = openedFrom.current;
      const now = historyIndex();
      openedFrom.current = null;
      if (from !== null && now !== null && now > from) {
        void navigate(from - now);
        return;
      }
      // Havola yoki sahifa yangilanishi bilan ochilgan: ortda oynadan oldingi yozuv yo'q
      update((next) => {
        next.delete(QUERY_KEY);
        next.delete(CATEGORY_KEY);
      }, true);
    },
    [navigate, update],
  );

  const setQuery = useCallback(
    (value: string) => {
      setDraft(value);
      clearTimeout(timer.current);
      timer.current = setTimeout(
        () => update((next) => next.set(QUERY_KEY, value), true),
        COMMIT_DELAY_MS,
      );
    },
    [update],
  );

  const setCategory = useCallback(
    (value: string) => {
      const { draft: typed, search } = latest.current;
      if ((new URLSearchParams(search).get(CATEGORY_KEY) || 'all') === value) return;
      update((next) => {
        if (typed !== null) next.set(QUERY_KEY, typed);
        if (value === 'all') next.delete(CATEGORY_KEY);
        else next.set(CATEGORY_KEY, value);
      }, false);
    },
    [update],
  );

  return {
    open,
    setOpen,
    query: draft ?? committedQuery,
    setQuery,
    committedQuery,
    category,
    setCategory,
  };
}
