import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

interface TextInput {
  text: string;
  committed: string;
  setText: (value: string) => void;
}

/**
 * "Tozalash": bir nechta filtr bitta o'tishda olib tashlanadi (tarixga bitta yozuv).
 * `inputs` — `useUrlText` maydonlari: URL'ga hali tushmagan yozuv qaytib qolmasligi uchun.
 */
export function useClearUrlParams() {
  const [, setSearchParams] = useSearchParams();
  return useCallback(
    (keys: readonly string[], inputs: readonly TextInput[] = []) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const key of keys) next.delete(key);
          return next;
        },
        { flushSync: true, preventScrollReset: true },
      );
      for (const input of inputs) if (input.text !== input.committed) input.setText('');
    },
    [setSearchParams],
  );
}
