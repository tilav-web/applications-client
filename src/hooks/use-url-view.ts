import { useCallback } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

/**
 * Dosye sahifalaridagi tab / ko'rinish URL'da. `useUrlParam` dan farqi: `location.state`
 * saqlanadi — unda breadcrumb izi turadi (`useDossierTrail`).
 */
export function useUrlView<T extends string>(
  key: string,
  defaultValue: T,
  allowed: readonly T[],
): [T, (next: string) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = useLocation();
  const isAllowed = (raw: string | null): raw is T =>
    (allowed as readonly (string | null)[]).includes(raw);
  const raw = searchParams.get(key);
  const value = isAllowed(raw) ? raw : defaultValue;

  const setValue = useCallback(
    (next: string) => {
      if (next === value) return;
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next === defaultValue) params.delete(key);
          else params.set(key, next);
          return params;
        },
        { state, preventScrollReset: true },
      );
    },
    [value, setSearchParams, state, defaultValue, key],
  );

  return [value, setValue];
}
