import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { ResponsibilityInput, ResponsibilityItem, ResponsibilityOverview } from '@/lib/api';
import { type OverviewRow, overviewUserName } from '@/lib/responsibility-overview';

import { ResponsibilityEditor } from './responsibility-editor';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  BOSS: 'Rahbar',
  INSPECTOR: 'Inspektor',
  STAFF: 'Xodim',
  DISTRICT_OFFICER: 'Tuman mas’uli',
};

interface Props {
  overview: ResponsibilityOverview;
  initialUserIds: readonly string[];
  /** Jadvalda belgilangan qatorlar */
  initialItems: readonly OverviewRow[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (action: 'add' | 'remove', userIds: string[], items: ResponsibilityInput[]) => void;
}

/** Bir nechta hodimga birdan biriktirish yoki olib tashlash (boshqa mas'uliyatlariga tegmaydi) */
export function BulkAssignDialog({
  overview,
  initialUserIds,
  initialItems,
  saving,
  onClose,
  onSubmit,
}: Props) {
  const [userIds, setUserIds] = useState<ReadonlySet<string>>(() => new Set(initialUserIds));
  const [items, setItems] = useState<ResponsibilityItem[]>(() => initialItems.map((r) => r.item));
  const [search, setSearch] = useState('');

  const assignedCount = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of overview.assignments) map.set(a.user_id, (map.get(a.user_id) ?? 0) + 1);
    return map;
  }, [overview.assignments]);
  const users = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? overview.users.filter((u) =>
          `${overviewUserName(u)} ${u.username} ${ROLE_LABELS[u.role] ?? ''}`
            .toLowerCase()
            .includes(q),
        )
      : overview.users;
  }, [overview.users, search]);
  const allShown = users.length > 0 && users.every((u) => userIds.has(u.id));

  const setMany = (ids: readonly string[], on: boolean) =>
    setUserIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const ready = userIds.size > 0 && items.length > 0;
  const submit = (action: 'add' | 'remove') => onSubmit(action, [...userIds], items);

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Mas’uliyat biriktirish</DialogTitle>
          <DialogDescription>
            Tanlangan hodimlarning boshqa mas’uliyatlari o‘zgarmaydi. Ularga xabar boradi.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-foreground">Hodimlar</h3>
            <span className="rounded-full bg-primary/10 px-2 text-xs font-semibold tabular-nums text-primary">
              {userIds.size}
            </span>
            <button
              type="button"
              onClick={() =>
                setMany(
                  users.map((u) => u.id),
                  !allShown,
                )
              }
              className="cursor-pointer text-xs font-medium text-primary hover:underline"
            >
              {allShown ? 'Belgini olib tashlash' : 'Hammasini belgilash'}
            </button>
            <div className="relative ml-auto w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Hodimni qidirish"
                placeholder="Hodimni qidirish…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>
          <div className="grid max-h-48 gap-x-3 overflow-y-auto rounded-lg border border-border/70 bg-background/60 p-2 sm:grid-cols-2">
            {users.map((u) => (
              <label
                key={u.id}
                className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs hover:bg-muted"
              >
                <input
                  type="checkbox"
                  checked={userIds.has(u.id)}
                  onChange={(e) => setMany([u.id], e.target.checked)}
                  className="h-3.5 w-3.5 shrink-0 accent-primary"
                />
                <span className="truncate text-foreground">{overviewUserName(u)}</span>
                <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">
                  {assignedCount.has(u.id)
                    ? `${assignedCount.get(u.id)} ta`
                    : (ROLE_LABELS[u.role] ?? u.role)}
                </span>
              </label>
            ))}
            {!users.length && (
              <p className="py-3 text-center text-xs text-muted-foreground sm:col-span-2">
                Topilmadi
              </p>
            )}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">Nimaga mas’ul</h3>
          <ResponsibilityEditor value={items} onChange={setItems} />
        </section>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={!ready || saving}
            onClick={() => submit('remove')}
            className="cursor-pointer text-danger hover:bg-danger/10 hover:text-danger"
          >
            Olib tashlash
          </Button>
          <Button
            type="button"
            disabled={!ready}
            loading={saving}
            onClick={() => submit('add')}
            className="cursor-pointer"
          >
            Biriktirish
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
