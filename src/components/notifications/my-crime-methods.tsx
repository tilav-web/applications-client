import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Pencil, Save, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { notificationsApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { crimeMethodsActiveQueryOptions } from '@/lib/reference-queries';

interface Props {
  assigned: ReadonlyArray<{ id: string; name: string }>;
}

/**
 * Hodimning bildirishnoma yo'nalishlari (jinoyat usullari).
 * Admin hodim yaratishda biriktirgani — boshlang'ich qiymat; hodim o'zi o'zgartira oladi.
 * Faqat xabarlarga ta'sir qiladi, arizalarni ko'rish huquqiga emas.
 */
export const MyCrimeMethods = memo(function MyCrimeMethods({ assigned }: Props) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [search, setSearch] = useState('');

  const { data: methods } = useQuery({ ...crimeMethodsActiveQueryOptions(), enabled: editing });

  const saveMut = useMutation({
    mutationFn: (ids: string[]) => notificationsApi.updateMyCrimeMethods(ids),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my-notification-prefs'] });
      setEditing(false);
      toast.success('Jinoyat usullaringiz saqlandi');
    },
    onError: (err) => toast.error('Saqlashda xatolik', { description: getErrorMessage(err) }),
  });

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, Array<{ id: string; name: string }>>();
    for (const m of methods ?? []) {
      if (q && !`${m.name} ${m.group_name ?? ''}`.toLowerCase().includes(q)) continue;
      const g = m.group_name || 'Boshqa';
      map.set(g, [...(map.get(g) ?? []), { id: m.id, name: m.name }]);
    }
    return [...map];
  }, [methods, search]);

  const startEdit = () => {
    setDraft(assigned.map((m) => m.id));
    setSearch('');
    setEditing(true);
  };
  const toggle = (id: string) =>
    setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));

  return (
    <div className="space-y-2 rounded-xl border border-warning/30 bg-warning/[0.06] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
          <BellRing className="h-3.5 w-3.5 text-warning" />
          Mening jinoyat usullarim
          <span className="font-normal text-muted-foreground">
            · {editing ? draft.length : assigned.length} ta
          </span>
        </div>
        {editing ? (
          <div className="flex gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setEditing(false)}
              className="h-7 gap-1 text-xs cursor-pointer"
            >
              <X className="h-3 w-3" />
              Bekor
            </Button>
            <Button
              type="button"
              size="sm"
              loading={saveMut.isPending}
              onClick={() => saveMut.mutate(draft)}
              className="h-7 gap-1 text-xs cursor-pointer"
            >
              <Save className="h-3 w-3" />
              Saqlash
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={startEdit}
            className="h-7 gap-1 text-xs cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
            O‘zgartirish
          </Button>
        )}
      </div>

      {!editing && (
        <div className="flex flex-wrap gap-1.5">
          {assigned.length ? (
            assigned.map((m) => (
              <Badge
                key={m.id}
                variant="outline"
                className="border-warning/40 bg-background/80 text-[11px] font-semibold text-warning"
              >
                {m.name}
              </Badge>
            ))
          ) : (
            <span className="text-[11px] text-muted-foreground">
              Tanlanmagan — “O‘zgartirish” orqali o‘zingizga kerakli usullarni belgilang.
            </span>
          )}
        </div>
      )}

      {editing && (
        <div className="space-y-2">
          <Input
            autoFocus
            placeholder="Usul nomi bo‘yicha qidirish…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 text-xs"
          />
          <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-border/70 bg-background/70 p-2">
            {groups.map(([group, items]) => (
              <div key={group}>
                <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {group}
                </div>
                <div className="grid gap-0.5 sm:grid-cols-2">
                  {items.map((m) => (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-xs hover:bg-muted"
                    >
                      <input
                        type="checkbox"
                        checked={draft.includes(m.id)}
                        onChange={() => toggle(m.id)}
                        className="accent-primary"
                      />
                      <span className="truncate">{m.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {!groups.length && (
              <div className="py-3 text-center text-xs text-muted-foreground">
                {methods ? 'Topilmadi' : 'Yuklanmoqda…'}
              </div>
            )}
          </div>
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">
        Shu usullar bo‘yicha yangi ariza kiritilsa yoki o‘tkazilsa xabar keladi. Admin hodim
        yaratishda biriktirgan bo‘lsa ham, o‘zingiz o‘zgartira olasiz. Arizalarni ko‘rish
        huquqingizga ta’sir qilmaydi.
      </p>
    </div>
  );
});
