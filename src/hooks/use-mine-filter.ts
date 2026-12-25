import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * "Menga tegishli" filtri. Yagona manba — URL (`?mine=1`): bildirishnomadagi havola hodim shu
 * sahifada turganida ham ishlaydi. Holat o'zgarsa ro'yxat 1-sahifaga qaytadi.
 */
export function useMineFilter(setPage: (page: number) => void) {
  const [searchParams, setSearchParams] = useSearchParams();
  const mine = searchParams.get('mine') === '1';

  const [prevMine, setPrevMine] = useState(mine);
  if (prevMine !== mine) {
    setPrevMine(mine);
    setPage(1);
  }

  const setMine = useCallback(
    (on: boolean) =>
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (on) next.set('mine', '1');
          else next.delete('mine');
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );

  return { mine, setMine, mineParam: mine ? '1' : undefined };
}
