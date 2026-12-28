import { useCallback } from 'react';

import { useUrlParam } from './use-url-param';

/**
 * "Menga tegishli" filtri. Yagona manba — URL (`?mine=1`): bildirishnomadagi havola hodim shu
 * sahifada turganida ham ishlaydi. Holat o'zgarsa ro'yxat 1-sahifaga qaytadi.
 */
export function useMineFilter() {
  const [mine, setValue] = useUrlParam('mine', false, {
    resets: ['page'],
    parse: (raw) => raw === '1',
  });
  const setMine = useCallback((on: boolean) => setValue(on), [setValue]);

  return { mine, setMine, mineParam: mine ? '1' : undefined };
}
