import { useEffect } from 'react';

import { staffActivityApi } from '@/lib/api/staff-activity';

const MINUTE_MS = 60_000;
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const;
const LISTENER_OPTIONS = { passive: true, capture: true } as const;

/** Yo'lning birinchi qismi: "/applications/123" -> "applications" (ID yuborilmaydi) */
export function activitySection(pathname: string): string {
  return pathname.split('/')[1] || 'dashboard';
}

/**
 * Faol vaqtni o'lchaydi: hodim harakat qilgan har daqiqa uchun bitta belgi yuboradi.
 * Harakat bo'lmasa so'rov ham yo'q, shuning uchun ochiq qolgan oyna sanalmaydi.
 * Nima bosilgani yoki yozilgani yuborilmaydi — faqat bo'lim nomi.
 */
export function ActivityHeartbeat() {
  useEffect(() => {
    let lastPingAt = -Infinity;
    const onActivity = (e: Event) => {
      // Dastur (AI agent) o'zi bosgan tugmalar hodim harakati emas
      if (!e.isTrusted) return;
      const now = performance.now();
      if (now - lastPingAt < MINUTE_MS) return;
      lastPingAt = now;
      staffActivityApi.ping(activitySection(window.location.pathname)).catch(() => {
        // Hodim ishiga ta'sir qilmaydi: keyingi daqiqada yana uriniladi
      });
    };
    EVENTS.forEach((name) => window.addEventListener(name, onActivity, LISTENER_OPTIONS));
    return () =>
      EVENTS.forEach((name) => window.removeEventListener(name, onActivity, LISTENER_OPTIONS));
  }, []);

  return null;
}
