import { useCallback, useRef, useState } from 'react';

import { applicationsApi, type ExtractedDamage } from '@/lib/api';

export interface DamageSuggestion {
  text: string;
  amount: number;
  currency: ExtractedDamage['currency'];
}

/**
 * Fabuladagi summani serverdan so'raydi: har bir alohida matn uchun bir marta.
 * Faqat taklif qaytaradi — hech narsa o'zi qo'shilmaydi.
 */
export function useDamageSuggestion() {
  const [suggestion, setSuggestion] = useState<DamageSuggestion | null>(null);
  // null — summa topilmadi, so'rov kutilmoqda yoki taklif yopilgan
  const cacheRef = useRef(new Map<string, DamageSuggestion | null>());
  const latestTextRef = useRef('');

  const checkDamageText = useCallback((rawText: string, answered: boolean) => {
    const text = rawText.trim();
    latestTextRef.current = text;
    const cache = cacheRef.current;
    setSuggestion(cache.get(text) ?? null);
    if (answered || !/\d/.test(text) || cache.has(text)) return;
    cache.set(text, null);
    applicationsApi
      .extractDamage(text)
      .then(({ amount, currency }) => {
        if (!amount || amount <= 0) return;
        const found = { text, amount, currency };
        cache.set(text, found);
        if (latestTextRef.current === text) setSuggestion(found);
      })
      .catch(() => {
        // taklif ixtiyoriy — xato ko'rsatilmaydi
      });
  }, []);

  const closeSuggestion = useCallback(() => {
    cacheRef.current.set(latestTextRef.current, null);
    setSuggestion(null);
  }, []);

  return { suggestion, checkDamageText, closeSuggestion };
}
