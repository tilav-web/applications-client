import { useCallback } from 'react';

import type { ColumnSortState } from '@/components/ui/table-column-filter';

import { useUrlParam, useUrlText } from './use-url-param';

/** Ro'yxat sahifalari uchun `useUrlParam` ustidagi yordamchilar: filtr o'zgarsa sahifa 1 ga qaytadi. */

const PAGE_RESET = ['page'] as const;

/** Sanab o'tilgan qiymatlardan boshqasi URL'dan o'qilmaydi. */
export function oneOf<T extends string>(...allowed: readonly T[]) {
  return (raw: string): T | undefined => allowed.find((value) => value === raw);
}

function parsePage(raw: string): number | undefined {
  const page = Number(raw);
  return Number.isInteger(page) && page > 0 ? page : undefined;
}

/** -1 — cheksiz scroll rejimi. */
function parseLimit(raw: string): number | undefined {
  const limit = Number(raw);
  return Number.isInteger(limit) && (limit === -1 || (limit > 0 && limit <= 500))
    ? limit
    : undefined;
}

export function useUrlPage() {
  return useUrlParam('page', 1, { parse: parsePage });
}

export function useUrlLimit() {
  return useUrlParam('limit', 25, { resets: PAGE_RESET, parse: parseLimit });
}

export function useUrlFilter<T extends string = string>(
  key: string,
  options: { defaultValue?: NoInfer<T>; parse?: (raw: string) => NoInfer<T> | undefined } = {},
) {
  return useUrlParam<T>(key, options.defaultValue ?? ('' as T), {
    resets: PAGE_RESET,
    parse: options.parse,
  });
}

/**
 * Matnli filtr: `[input matni, yozish, so'rovdagi qiymat, darhol yozish]`.
 * "Darhol yozish" boshqa setterlar bilan bitta tarix yozuviga yig'iladi ("Tozalash", agent).
 */
export function useUrlTextFilter(key: string, delay = 300) {
  const { text, setText, committed } = useUrlText(key, { resets: PAGE_RESET, delay });
  const [, setNow] = useUrlFilter(key);

  const commit = useCallback(
    (value: string) => {
      setNow(value);
      // Hali URL'ga tushmagan matn va uning taymeri ham almashsin
      if (text !== committed) setText(value);
    },
    [setNow, setText, text, committed],
  );

  return [text, setText, committed, commit] as const;
}

export function useUrlSort(fields: readonly string[]) {
  const [by, setBy] = useUrlFilter('sort_by', { parse: oneOf(...fields) });
  const [order, setOrder] = useUrlFilter<'' | 'asc' | 'desc'>('sort_order', {
    parse: oneOf('asc', 'desc'),
  });

  const sort: ColumnSortState | null = by ? { by, order: order || 'desc' } : null;
  const setSort = useCallback(
    (next: ColumnSortState | null) => {
      setBy(next?.by ?? '');
      setOrder(next?.order ?? '');
    },
    [setBy, setOrder],
  );

  return [sort, setSort] as const;
}
