import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { toast } from '@/components/ui/sonner';
import { responsibilitiesApi, type ResponsibilityItem } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import {
  adminLockedItems,
  EMPTY_RESPONSIBILITIES,
  myResponsibilitiesQueryOptions,
  RESPONSIBILITY_ENTITY_LABELS,
  responsibilityKey,
  responsibilityLabel,
  sameResponsibilities,
} from '@/lib/responsibilities';

import { ResponsibilityEditor } from './responsibility-editor';

/** Hodimning o'z mas'uliyati: qaysi yozuvlar haqida xabar olishi va "Menga tegishli" ro'yxati */
export function MyResponsibilities() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery(myResponsibilitiesQueryOptions());
  const saved = data?.items ?? EMPTY_RESPONSIBILITIES;
  const [draft, setDraft] = useState<ResponsibilityItem[] | null>(null);
  const [locked, setLocked] = useState<ResponsibilityItem[] | null>(null);

  const value = draft ?? saved;
  const dirty = draft !== null && !sameResponsibilities(draft, saved);
  const adminKeys = useMemo(
    () => new Set(saved.filter((r) => r.source === 'ADMIN').map(responsibilityKey)),
    [saved],
  );

  const saveMut = useMutation({
    mutationFn: (confirmed: boolean) => responsibilitiesApi.saveMine(value, confirmed),
    onSuccess: (res, confirmed) => {
      queryClient.setQueryData(queryKeys.responsibilities.mine, res);
      setDraft(null);
      setLocked(null);
      // "Menga tegishli" ro'yxatlari yangi qoidaga o'tsin
      void queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.criminalCases.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.detectedCrimes.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.detectedCrimes.stats });
      toast.success(
        confirmed ? 'Mas’uliyat o‘zgartirildi, adminga xabar berildi' : 'Mas’uliyat saqlandi',
      );
    },
    onError: (err) => {
      const items = adminLockedItems(err);
      if (items) setLocked(items);
      else toast.error('Saqlashda xatolik', { description: getErrorMessage(err) });
    },
  });

  if (isLoading) return <div className="h-56 animate-pulse rounded-xl bg-muted/40" />;
  if (isError) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-danger/30 bg-danger/5 p-3.5 text-xs text-foreground">
        Mas’uliyatlar yuklanmadi.
        <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
          Qayta urinish
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-3.5">
      {!value.length && (
        <p className="rounded-md border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-[11.5px] text-foreground">
          Mas’uliyat belgilanmagan: alohida yozuvlar haqida xabar kelmaydi, faqat kunlik svodka
          keladi.
        </p>
      )}
      <ResponsibilityEditor value={value} onChange={setDraft} adminKeys={adminKeys} />
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-3">
        {dirty && (
          <>
            <span className="mr-auto text-[11.5px] text-muted-foreground">
              Saqlanmagan o‘zgarish bor
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={saveMut.isPending}
              onClick={() => setDraft(null)}
              className="cursor-pointer text-xs"
            >
              Bekor qilish
            </Button>
          </>
        )}
        <Button
          type="button"
          size="sm"
          disabled={!dirty}
          loading={saveMut.isPending}
          onClick={() => saveMut.mutate(false)}
          className="cursor-pointer gap-1.5 text-xs"
        >
          <Save className="h-3.5 w-3.5" />
          Saqlash
        </Button>
      </div>

      <ConfirmDialog
        open={locked !== null}
        onOpenChange={(open) => !open && setLocked(null)}
        title="Bu mas’uliyatlarni admin sizga belgilagan"
        description={
          <>
            <span className="block">
              Davom etsangiz, quyidagilar sizdan olib tashlanadi va adminga xabar boradi:
            </span>
            <span className="mt-2 block max-h-48 space-y-1 overflow-y-auto">
              {(locked ?? EMPTY_RESPONSIBILITIES).map((r) => (
                <span key={responsibilityKey(r)} className="block text-foreground">
                  <b>{RESPONSIBILITY_ENTITY_LABELS[r.entity_type]}:</b> {responsibilityLabel(r)}
                </span>
              ))}
            </span>
          </>
        }
        confirmText="Baribir o‘zgartirish"
        isLoading={saveMut.isPending}
        onConfirm={() => saveMut.mutate(true)}
      />
    </div>
  );
}
