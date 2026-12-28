import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type Location, type NavigateFunction, useLocation, useNavigate } from 'react-router-dom';

type UrlValue = string | number | boolean | string[] | null | undefined;

interface UrlParamOptions<T> {
  /** Qiymat o'zgarganda URL'dan olib tashlanadigan kalitlar, odatda `['page']`. */
  resets?: readonly string[];
  /** URL'dagi matnni tekshirib o'qish. `undefined` qaytsa standart qiymat ishlaydi. */
  parse?: (raw: string) => T | undefined;
}

interface SetOptions {
  /** Tarixga yangi yozuv qo'shmasdan joriysini almashtirish (hodim emas, tizim o'zgartirganda). */
  replace?: boolean;
}

type SetUrlParam<T> = (value: T | ((prev: T) => T), options?: SetOptions) => void;

interface PendingNavigation {
  params: URLSearchParams;
  before: string;
  replace: boolean;
}

// Bir vaqtda chaqirilgan bir nechta setter bitta o'tishga (tarixdagi bitta yozuvga) yig'iladi.
// React Router'ning o'zida ketma-ket `setSearchParams` chaqiruvlari bir-birini o'chirib yuboradi.
let pendingNavigation: PendingNavigation | null = null;

function serialize(value: UrlValue): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(encodeURIComponent).join(',');
  if (typeof value === 'boolean') return value ? '1' : '0';
  return String(value);
}

function parseByDefault(raw: string, fallback: UrlValue): UrlValue {
  if (Array.isArray(fallback)) {
    if (!raw) return [];
    try {
      return raw.split(',').map(decodeURIComponent);
    } catch {
      return undefined;
    }
  }
  if (typeof fallback === 'boolean') {
    if (raw === '1' || raw === 'true') return true;
    if (raw === '0' || raw === 'false') return false;
    return undefined;
  }
  if (typeof fallback === 'number') {
    const parsed = Number(raw);
    return raw !== '' && Number.isFinite(parsed) ? parsed : undefined;
  }
  if (typeof fallback === 'string') return raw;
  return raw || undefined;
}

/**
 * Filtr holati URL'da turadi: "Ortga" oldingi filtrni qaytaradi, havola va yangilash uni saqlaydi.
 * `useState` o'rniga ishlatiladi. Standart qiymat URL'ga yozilmaydi.
 *
 * - Bir hodisada bir nechta setter chaqirilsa, tarixga bitta yozuv tushadi.
 * - Matn kiritish maydoni uchun `useUrlText` ishlating.
 * - Filtr o'zgarganda sahifani `useEffect` bilan 1 ga qaytarmang ("Ortga" buziladi), `resets` bering.
 */
export function useUrlParam(
  key: string,
  defaultValue: string,
  options?: UrlParamOptions<string>,
): [string, SetUrlParam<string>];
export function useUrlParam(
  key: string,
  defaultValue: number,
  options?: UrlParamOptions<number>,
): [number, SetUrlParam<number>];
export function useUrlParam<T extends UrlValue>(
  key: string,
  defaultValue: T,
  options?: UrlParamOptions<T>,
): [T, SetUrlParam<T>];
export function useUrlParam<T extends UrlValue>(
  key: string,
  defaultValue: T,
  options: UrlParamOptions<T> = {},
): [T, SetUrlParam<T>] {
  const location = useLocation();
  const navigate = useNavigate();
  const raw = new URLSearchParams(location.search).get(key);

  const latest = useRef({ location, navigate, defaultValue, options });
  useLayoutEffect(() => {
    latest.current = { location, navigate, defaultValue, options };
  });

  const defaultKey = serialize(defaultValue);
  const value = useMemo(
    () => readValue(raw, defaultValue, options.parse),
    // Massiv va `parse` har renderda yangi bo'lishi mumkin; qiymat faqat matni o'zgarsa yangilanadi
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [raw, defaultKey],
  );

  const setValue = useCallback<SetUrlParam<T>>(
    (next, setOptions) => {
      const { location: from, defaultValue: fallback, options: opts } = latest.current;
      const pending = openPending(from.search, () => latest.current);
      const previous = readValue(pending.params.get(key), fallback, opts.parse);
      const resolved = typeof next === 'function' ? next(previous) : next;

      const text = serialize(resolved);
      if (text === serialize(previous)) return;
      if (text === serialize(fallback)) pending.params.delete(key);
      else pending.params.set(key, text);
      for (const other of opts.resets ?? []) pending.params.delete(other);
      if (!setOptions?.replace) pending.replace = false;
    },
    [key],
  );

  return [value, setValue];
}

function readValue<T extends UrlValue>(
  raw: string | null,
  fallback: T,
  parse?: (raw: string) => T | undefined,
): T {
  if (raw === null) return fallback;
  const parsed = parse ? parse(raw) : (parseByDefault(raw, fallback) as T | undefined);
  return parsed === undefined ? fallback : parsed;
}

function openPending(
  search: string,
  current: () => { location: Location; navigate: NavigateFunction },
): PendingNavigation {
  if (pendingNavigation) return pendingNavigation;

  const params = new URLSearchParams(search);
  const pending: PendingNavigation = { params, before: params.toString(), replace: true };
  pendingNavigation = pending;
  queueMicrotask(() => {
    pendingNavigation = null;
    const after = pending.params.toString();
    if (after === pending.before) return;
    const { location, navigate } = current();
    void navigate(
      { search: after ? `?${after}` : '' },
      // `state` (dosye izi, eslatma qiymati) filtr o'zgarganda yo'qolmasin
      {
        replace: pending.replace,
        state: location.state as unknown,
        preventScrollReset: true,
        flushSync: true,
      },
    );
  });
  return pending;
}

const TEXT_DELAY_MS = 400;
/** Shu vaqt ichida davom etgan yozish tarixda alohida yozuv bo'lmaydi. */
const TYPING_SESSION_MS = 2_000;
/** Bir bosishda o'zgargan bir nechta matn maydoni (masalan summa oralig'i) bitta yozuv bo'ladi. */
const SAME_ACTION_MS = 250;
let lastTextCommitAt = 0;

/**
 * Qidiruv matni uchun: `text` darhol yangilanadi (input uchun), `committed` yozish to'xtagach
 * URL'ga tushadi (so'rov uchun). Har harf emas, bitta yozish tarixda bitta yozuv bo'ladi.
 */
export function useUrlText(
  key: string,
  options: { resets?: readonly string[]; delay?: number } = {},
): { text: string; setText: (value: string) => void; committed: string } {
  const { resets, delay = TEXT_DELAY_MS } = options;
  const [committed, setCommitted] = useUrlParam(key, '', { resets });
  const [draft, setDraft] = useState<string | null>(null);

  // URL o'zgardi (yozuv tushdi yoki "Ortga" bosildi): input yana URL'ga ergashadi
  const [prevCommitted, setPrevCommitted] = useState(committed);
  if (prevCommitted !== committed) {
    setPrevCommitted(committed);
    setDraft(null);
  }

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastCommit = useRef({ at: 0, value: '' });
  const committedRef = useRef(committed);
  useEffect(() => {
    committedRef.current = committed;
    return () => clearTimeout(timer.current);
  }, [committed]);

  const setText = useCallback(
    (next: string) => {
      setDraft(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(
        () => {
          const now = Date.now();
          const { at, value } = lastCommit.current;
          // "Ortga" bosilgan bo'lsa qiymat boshqa bo'ladi, unda eski yozuv almashtirilmaydi
          const sameTyping = now - at < TYPING_SESSION_MS && value === committedRef.current;
          setCommitted(next, {
            replace: sameTyping || Math.abs(now - lastTextCommitAt) < SAME_ACTION_MS,
          });
          lastCommit.current = { at: now, value: next };
          lastTextCommitAt = now;
        },
        // Tozalash tugmasi darhol ishlaydi
        next === '' ? 0 : delay,
      );
    },
    [delay, setCommitted],
  );

  return { text: draft ?? committed, setText, committed };
}
