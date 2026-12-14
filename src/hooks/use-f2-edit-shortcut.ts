import { useEffect, useRef } from 'react';

import {
  hasOpenModalDialog,
  isEditableKeyboardTarget,
} from '@/components/ui/table-shortcuts.utils';

/**
 * Detail sahifalarda F2 — jadvaldagidek tahrirlashni ochish.
 * Matn yozilayotganda yoki dialog ochiq bo'lsa ishlamaydi.
 */
export function useF2EditShortcut(enabled: boolean, onEdit: () => void) {
  const onEditRef = useRef(onEdit);
  useEffect(() => {
    onEditRef.current = onEdit;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'F2' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (isEditableKeyboardTarget(e.target) || hasOpenModalDialog()) return;
      e.preventDefault();
      onEditRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
