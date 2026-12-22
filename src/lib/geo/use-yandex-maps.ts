import { useEffect, useState } from 'react';

/**
 * Yandex Maps 2.1 skriptini bir marta yuklaydi (dashboard xaritasi bilan bir xil
 * `yandex-maps-script-tag` — ikki sahifa bir skriptni bo'lishadi, qayta yuklanmaydi).
 */
const SCRIPT_ID = 'yandex-maps-script-tag';
const API_KEY = (import.meta.env.VITE_YANDEX_MAPS_API_KEY || '').trim();

interface YmapsReadyLike {
  ready: (cb: () => void) => void;
}

function getYmaps(): YmapsReadyLike | undefined {
  return (window as unknown as { ymaps?: YmapsReadyLike }).ymaps;
}

export function useYandexMaps(retryKey = 0): { ready: boolean; error: string | null } {
  const [ready, setReady] = useState(() => Boolean(getYmaps()));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const markReady = () => getYmaps()?.ready(() => alive && setReady(true));
    if (getYmaps()) {
      markReady();
      return () => {
        alive = false;
      };
    }

    let script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
    if (script?.dataset.failed === 'true') {
      script.remove();
      script = null;
    }
    const onLoad = () => {
      if (alive) setError(null);
      markReady();
    };
    const onError = () => {
      if (script) script.dataset.failed = 'true';
      if (alive) setError('Yandex xaritasi yuklanmadi (tarmoq yoki API cheklovi).');
    };
    const timeout = window.setTimeout(() => {
      if (alive && !getYmaps()) setError('Xarita yuklanishi juda uzoq davom etdi.');
    }, 15_000);

    if (!script) {
      script = document.createElement('script');
      script.id = SCRIPT_ID;
      const key = API_KEY ? `apikey=${encodeURIComponent(API_KEY)}&` : '';
      script.src = `https://api-maps.yandex.ru/2.1/?${key}lang=uz_UZ`;
      script.async = true;
      document.body.appendChild(script);
    }
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    return () => {
      alive = false;
      window.clearTimeout(timeout);
      script?.removeEventListener('load', onLoad);
      script?.removeEventListener('error', onError);
    };
  }, [retryKey]);

  return { ready, error };
}
