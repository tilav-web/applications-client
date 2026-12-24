import { useCallback, useEffect, useState } from 'react';

/**
 * Rasmiy hujjatni chop etish: `start()` hujjatni render qilishga ruxsat beradi, keyingi kadrda
 * brauzer chop etish oynasi ochiladi, oyna yopilgach (`afterprint`) hujjat DOM'dan olib tashlanadi.
 * `title` — "PDF sifatida saqlash"dagi fayl nomi uchun vaqtincha `document.title`.
 */
export function usePrintDocument(title: string) {
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!printing) return;
    const prevTitle = document.title;
    document.title = title;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    // Portal DOM'ga tushgach chop etish oynasini ochish
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('afterprint', done);
      document.title = prevTitle;
    };
  }, [printing, title]);

  const start = useCallback(() => setPrinting(true), []);
  return { printing, start };
}
