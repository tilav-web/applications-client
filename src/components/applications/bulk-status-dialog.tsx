import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import { applicationsApi } from '@/lib/api';
import { invalidateApplicationAggregateQueries } from '@/lib/application-cache';
import { getErrorMessage } from '@/lib/error';
import { applicationStatusesSelectQueryOptions } from '@/lib/reference-queries';
import type { ApplicationStatusItem } from '@/types/models';

export const BULK_STATUS_MAX = 200;

const EMPTY_STATUSES: ApplicationStatusItem[] = [];

interface BulkStatusDialogProps {
  /** Aniq belgilangan arizalar */
  ids: string[];
  count: number;
  /** "Filtr bo'yicha hammasi" tanlangan — bu amal uni qo'llamaydi */
  allByFilter: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function BulkStatusDialog({
  ids,
  count,
  allByFilter,
  onClose,
  onSuccess,
}: BulkStatusDialogProps) {
  const queryClient = useQueryClient();
  const [statusId, setStatusId] = useState('');
  const [note, setNote] = useState('');

  const { data: statusesData } = useQuery(applicationStatusesSelectQueryOptions());
  const statuses = (statusesData?.items ?? EMPTY_STATUSES).filter(
    (s) => !s.requires_decision && !s.requires_rejection_reason && s.category !== 'EXTENDED',
  );

  const mutation = useMutation({
    mutationFn: () =>
      applicationsApi.bulkUpdateStatus({
        ids,
        status_id: statusId,
        note: note.trim() || undefined,
      }),
    onSuccess: async (res) => {
      toast.success(
        `${res.updated.toLocaleString()} ta ariza o‘zgartirildi, ${res.skipped.toLocaleString()} tasi o‘tkazib yuborildi`,
      );
      onSuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['applications'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['application-detail'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-statistics'], refetchType: 'all' }),
        ...invalidateApplicationAggregateQueries(queryClient),
      ]);
    },
    onError: (err) => {
      toast.error('Holatni o‘zgartirishda xatolik', { description: getErrorMessage(err) });
    },
  });

  const blockedReason = allByFilter
    ? 'Filtr bo‘yicha hammasi tanlangan. Arizalarni jadvaldan birma-bir belgilang.'
    : ids.length > BULK_STATUS_MAX
      ? `Bir martada ko‘pi bilan ${BULK_STATUS_MAX} ta ariza o‘zgartiriladi. Tanlovni kamaytiring.`
      : null;

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Holatini o‘zgartirish</DialogTitle>
          <DialogDescription>Tanlangan: {count.toLocaleString()} ta ariza</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-semibold">Yangi holat</span>
            <select
              value={statusId}
              onChange={(e) => setStatusId(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="">Holatni tanlang</option>
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <p className="text-muted-foreground">
            Qaror, rad etish sababi yoki yangi muddat kerak bo‘lgan holatlar ariza sahifasida
            birma-bir qo‘yiladi.
          </p>
          <label className="block space-y-1">
            <span className="font-semibold">Izoh (ixtiyoriy)</span>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-md border border-input bg-background p-2 text-xs"
            />
          </label>
          {blockedReason && <p className="text-danger">{blockedReason}</p>}
          {mutation.isError && (
            <p role="alert" className="text-danger">
              {getErrorMessage(mutation.error)}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={mutation.isPending} onClick={onClose}>
            Bekor qilish
          </Button>
          <Button
            type="button"
            disabled={!statusId || Boolean(blockedReason) || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {count.toLocaleString()} ta arizani o‘zgartirish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
