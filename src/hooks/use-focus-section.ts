import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { MissingKey } from '@/lib/application-missing';

/** `?focus=<key>` → tahrirlash formasidagi bo'lim selektorlari (birinchi topilgani). */
const FOCUS_TARGETS: Record<MissingKey, string[]> = {
  damage: ['[data-focus-section="damage"]', '[data-agent-section="transfers"]'],
  crime_method: ['[data-agent-section="incident"]'],
  transfer_date: ['[data-agent-section="transfers"]'],
  transfer_amount: ['[data-agent-section="transfers"]'],
  card: ['[data-agent-section="transfers"]'],
  parent: ['[data-agent-section="appeal"]'],
};

/** Ariza yuklanib bo'lgach (`ready`) kerakli bo'limga bir marta siljiydi. */
export function useFocusSection(ready: boolean) {
  const [searchParams] = useSearchParams();
  const focus = searchParams.get('focus');
  const doneRef = useRef(false);

  useEffect(() => {
    if (!ready || doneRef.current || !focus || !(focus in FOCUS_TARGETS)) return;
    // Forma maydonlari to'ldirilib, balandlik o'rnashishini kutamiz
    const timer = window.setTimeout(() => {
      doneRef.current = true;
      for (const selector of FOCUS_TARGETS[focus as MissingKey]) {
        const el = document.querySelector(selector);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [ready, focus]);
}
