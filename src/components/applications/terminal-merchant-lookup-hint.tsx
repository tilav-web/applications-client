import { useQuery } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';

import { useDebounce } from '@/hooks/use-debounce';
import { transfersApi } from '@/lib/api';

interface Props {
  kind: 'terminal' | 'merchant';
  value: string;
  excludeAppId?: string;
}

/**
 * AGENTS.md 1B: terminal/merchant kodi bazada (master jadvalda) mavjud bo'lsa hodimga ko'rsatadi.
 * Saqlashda mavjud yozuvga bog'lanadi, yangisi yaratilmaydi.
 */
export function TerminalMerchantLookupHint({ kind, value, excludeAppId }: Props) {
  const debounced = useDebounce(value.trim(), 380);
  const { data } = useQuery({
    queryKey: ['transfer-code-lookup', kind, debounced, excludeAppId ?? null],
    queryFn: () => transfersApi.lookupCode({ kind, code: debounced, excludeAppId }),
    enabled: debounced.length >= 3,
    staleTime: 30_000,
  });

  if (!data?.found) return null;

  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400"
      title={`Bazadagi ${kind === 'terminal' ? 'terminal' : 'merchant'} biriktiriladi (${data.code})`}
    >
      <CheckCircle2 className="h-3 w-3 shrink-0" />
      Bazada bor: {data.transfersCount} ta o‘tkazma
      {data.applicationsCount > 0 ? `, ${data.applicationsCount} ta ariza` : ''}
    </span>
  );
}
