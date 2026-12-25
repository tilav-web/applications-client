import { useQuery } from '@tanstack/react-query';

import { customIconsApi } from '@/lib/api';
import { toCustomIconView } from '@/lib/custom-icon';
import { queryKeys } from '@/lib/query-keys';

/** Hodimlar yuklagan SVG ikonkalar (butun tizim uchun yagona kesh) */
export function useCustomIcons() {
  return useQuery({
    queryKey: queryKeys.references.customIcons,
    queryFn: async () => (await customIconsApi.getAll()).map(toCustomIconView),
    staleTime: 10 * 60_000,
  });
}
