import { useMutation, useQueryClient } from '@tanstack/react-query';

import { toast } from '@/components/ui/sonner';
import type { BulkSelectionPayload } from '@/components/ui/table-selection-bar';
import { criminalCasesApi } from '@/lib/api';
import { invalidateCriminalCaseQueries } from '@/lib/criminal-case-cache';
import { getErrorMessage } from '@/lib/error';

export interface CaseSolvedVariables {
  payload: BulkSelectionPayload<Record<string, string | undefined>>;
  solved: boolean;
}

/**
 * Jinoyat ishini «Aniqlangan» qilish yoki qaytarish. Aniqlangan jinoyat yozuvini server
 * o'zi yaratadi/olib tashlaydi.
 */
export function useCaseSolved(onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ payload, solved }: CaseSolvedVariables) =>
      criminalCasesApi.bulkUpdateSolved(payload, solved),
    onSuccess: (res, { solved }) => {
      const count = res.affected.toLocaleString();
      toast.success(
        solved
          ? `${count} ta jinoyat ishi «Aniqlangan» qilindi`
          : `${count} ta jinoyat ishi aniqlangandan qaytarildi`,
      );
      onDone?.();
      void Promise.all(invalidateCriminalCaseQueries(queryClient));
    },
    onError: (err) => {
      toast.error('Holatni yangilashda xatolik', { description: getErrorMessage(err) });
    },
  });
}
