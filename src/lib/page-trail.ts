import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

import { navigationConfig } from '@/config/navigation';

/** Hodim shu tabda yurgan yo'lning bitta qadami */
export interface TrailEntry {
  path: string;
  /** Filtr va sahifa raqami (`?district_id=7&page=3`) */
  search: string;
  label: string;
}

interface TrailState {
  steps: TrailEntry[];
  /** Har bir menyu sahifasining oxirgi filtri */
  searches: Record<string, string>;
}

// Filtrda ism yoki pasport bo'lishi mumkin, shuning uchun localStorage emas: tab yopilsa o'chadi
const STORAGE_KEY = 'uvd_page_trail';
const MAX_STEPS = 8;
const MAX_REMEMBERED = 50;

/** Menyu sahifalari: yo'l shulardan boshlanadi */
const ROOT_LABELS = new Map<string, string>([
  ['/applications/statistics', 'Arizalar statistikasi'],
  ['/criminal-cases/statistics', 'Jinoyatlar statistikasi'],
  ...navigationConfig
    .flatMap((item) => [item, ...(item.children ?? [])])
    .map((item): [string, string] => [item.path, item.title]),
]);

/** Yozuv sahifalari. Tahrirlash va yaratish formalari yo'lga kirmaydi: ularga "Orqaga" qaytilmaydi. */
const RECORD_LABELS: [RegExp, string][] = [
  [/^\/(applications|criminal-cases|detected-crimes|watch-notes)\/(create|new|edit)$/, ''],
  [/^\/applications\/[^/]+$/, 'Ariza'],
  [/^\/applications\/[^/]+\/relations$/, 'Ariza bog‘liqliklari'],
  [/^\/criminal-cases\/[^/]+$/, 'Jinoyat ishi'],
  [/^\/detected-crimes\/[^/]+$/, 'Aniqlangan jinoyat'],
  [/^\/citizens\/[^/]+$/, 'Fuqaro'],
  [/^\/cards\/[^/]+$/, 'Karta'],
  [/^\/dossier\/[^/]+\/[^/]+$/, 'Dosye'],
  [/^\/watch-notes\/[^/]+$/, 'Eslatma'],
  [/^\/staff-activity\/[^/]+$/, 'Hodim faoliyati'],
];

const cleanPath = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

function load(): TrailState {
  try {
    const saved = JSON.parse(
      window.sessionStorage.getItem(STORAGE_KEY) ?? 'null',
    ) as TrailState | null;
    if (Array.isArray(saved?.steps) && saved.searches) return saved;
  } catch {
    // Buzilgan yoki yopiq xotira: yo'l bo'sh boshlanadi
  }
  return { steps: [], searches: {} };
}

let state = load();
/** Brauzerning "Ortga" tugmasi eski sahifani ochganda o'sha paytdagi yo'l tiklanadi */
const byHistoryKey = new Map<string, TrailEntry[]>();
const listeners = new Set<() => void>();

function commit(next: TrailState) {
  state = next;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Saqlanmasa ham yo'l sahifa yangilanguncha ishlaydi
  }
  listeners.forEach((notify) => notify());
}

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};
const getSteps = () => state.steps;

/** `path` gacha bosib o'tilgan qadamlar */
function stepsBefore(steps: TrailEntry[], path: string): TrailEntry[] {
  const index = steps.findIndex((step) => step.path === path);
  return index >= 0 ? steps.slice(0, index) : steps;
}

function visit(path: string, search: string, historyKey: string, isPop: boolean) {
  const rootLabel = ROOT_LABELS.get(path);
  const label = rootLabel ?? RECORD_LABELS.find(([pattern]) => pattern.test(path))?.[1];
  if (!label) return;

  const known = (isPop && byHistoryKey.get(historyKey)) || state.steps;
  const previous = rootLabel ? [] : stepsBefore(known, path);
  const entry = { path, search, label: known.find((step) => step.path === path)?.label ?? label };
  // Uzun yo'lda boshlang'ich ro'yxat va oxirgi qadamlar qoladi
  const steps =
    previous.length >= MAX_STEPS
      ? [previous[0], ...previous.slice(2 - MAX_STEPS), entry]
      : [...previous, entry];

  byHistoryKey.delete(historyKey);
  byHistoryKey.set(historyKey, steps);
  if (byHistoryKey.size > MAX_REMEMBERED) {
    byHistoryKey.delete(byHistoryKey.keys().next().value as string);
  }
  commit({
    steps,
    searches: rootLabel ? { ...state.searches, [path]: search } : state.searches,
  });
}

function rename(path: string, label: string) {
  if (!state.steps.some((step) => step.path === path && step.label !== label)) return;
  commit({
    ...state,
    steps: state.steps.map((step) => (step.path === path ? { ...step, label } : step)),
  });
}

/**
 * Ro'yxatning shu tabdagi oxirgi manzili (filtr va sahifa raqami bilan).
 * Yozuv o'chirilganda ishlatiladi; oddiy "Orqaga" uchun `usePageBack`.
 */
export function listReturnPath(path: string): string {
  return path + (state.searches[path] ?? '');
}

/** Yurilgan yo'lni yozib boradi. AppLayout ichida bir marta, sahifalardan oldin turadi. */
export function PageTrailTracker() {
  const { pathname, search, key } = useLocation();
  const isPop = useNavigationType() === 'POP';

  useEffect(() => {
    visit(cleanPath(pathname), search, key, isPop);
  }, [pathname, search, key, isPop]);

  return null;
}

/**
 * "Orqaga" va "Bekor qilish" tugmalari uchun: hodim kelgan sahifaga bitta qadam qaytaradi,
 * filtri bilan. Sahifa to'g'ridan-to'g'ri (yangi tabda) ochilgan bo'lsa `fallback` ro'yxati ochiladi.
 * `label` berilsa, keyingi sahifalarda shu sahifa shu nom bilan ko'rinadi.
 */
export function usePageBack(fallback: string, label?: string) {
  const navigate = useNavigate();
  const path = cleanPath(useLocation().pathname);
  const steps = useSyncExternalStore(subscribe, getSteps);

  useEffect(() => {
    if (label) rename(path, label);
  }, [path, label]);

  const previous = useMemo(
    () =>
      stepsBefore(steps, path).map((step) => ({ label: step.label, to: step.path + step.search })),
    [steps, path],
  );
  const last = previous.at(-1);
  const to = last?.to ?? listReturnPath(fallback);
  const goBack = useCallback(() => void navigate(to), [navigate, to]);

  return { previous, to, label: last?.label ?? ROOT_LABELS.get(fallback) ?? 'Ro‘yxat', goBack };
}
