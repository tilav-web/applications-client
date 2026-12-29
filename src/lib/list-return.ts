import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Yozuv sahifasidan filtri bilan qaytiladigan ro'yxatlar */
const LIST_PATHS = [
  '/applications',
  '/citizens',
  '/cards',
  '/criminal-cases',
  '/detected-crimes',
] as const;

// Filtrda ism yoki pasport bo'lishi mumkin, shuning uchun localStorage emas: tab yopilsa o'chadi
const storageKey = (path: string) => `uvd_list_return:${path}`;

/**
 * Ro'yxatning shu tabdagi oxirgi manzili (filtr va sahifa raqami bilan).
 * "Orqaga" tugmalari `navigate('/applications')` o'rniga shuni ishlatadi, aks holda filtr o'chadi.
 */
export function listReturnPath(path: string): string {
  if (!LIST_PATHS.some((item) => item === path)) return path;
  try {
    return path + (window.sessionStorage.getItem(storageKey(path)) ?? '');
  } catch {
    return path;
  }
}

/** Ochiq ro'yxatning filtrini eslab qoladi. AppLayout ichida bir marta turadi. */
export function ListReturnTracker() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    const path = pathname.replace(/\/+$/, '');
    if (!LIST_PATHS.some((item) => item === path)) return;
    try {
      window.sessionStorage.setItem(storageKey(path), search);
    } catch {
      // Xotira yopiq bo'lsa "Orqaga" filtrsiz ro'yxatni ochadi
    }
  }, [pathname, search]);

  return null;
}
