import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Palette, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { usePermissions } from '@/hooks/use-permissions';
import { rowColorsApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import type { ApplicationRowColorItem } from '@/types/models';

const HEX_COLOR_PRESETS = [
  '#F59E0B', // Sariq
  '#EF4444', // Qizil
  '#10B981', // Yashil
  '#0EA5E9', // Ko'k
  '#A855F7', // Binafsha
  '#F97316', // To'q sariq
  '#EC4899', // Pushti
  '#14B8A6', // Firuza
  '#6366F1', // Indigo
  '#64748B', // Kulrang
];

export function RowColorsReferenceTab() {
  const queryClient = useQueryClient();
  const { canWrite, role } = usePermissions();
  const canDeleteRowColor = role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'STAFF';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ApplicationRowColorItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApplicationRowColorItem | null>(null);

  const [name, setName] = useState('');
  const [meaning, setMeaning] = useState('');
  const [hexColor, setHexColor] = useState('#F59E0B');
  const [sortOrder, setSortOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);

  const { data: items, isLoading } = useQuery({
    queryKey: queryKeys.references.rowColorsAll,
    queryFn: () => rowColorsApi.getAll(true),
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setMeaning('');
    setHexColor(HEX_COLOR_PRESETS[(items?.length || 0) % HEX_COLOR_PRESETS.length]);
    setSortOrder((items?.length || 0) + 1);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (item: ApplicationRowColorItem) => {
    setEditing(item);
    setName(item.name);
    setMeaning(item.meaning || '');
    setHexColor(item.hex_color || '#F59E0B');
    setSortOrder(item.sort_order ?? 0);
    setIsActive(item.is_active !== false);
    setModalOpen(true);
  };

  const invalidateColorCaches = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.references.rowColorsAll });
    void queryClient.invalidateQueries({ queryKey: queryKeys.references.rowColorsActive });
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload: Partial<ApplicationRowColorItem> = {
        name: name.trim(),
        meaning: meaning.trim(),
        hex_color: hexColor.trim().toUpperCase(),
        sort_order: Number(sortOrder) || 0,
        is_active: isActive,
      };
      return editing ? rowColorsApi.update(editing.id, payload) : rowColorsApi.create(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      invalidateColorCaches();
      toast.success(editing ? 'Qator rangi yangilandi' : 'Yangi qator rangi qo‘shildi');
    },
    onError: (err) => toast.error('Xatolik', { description: getErrorMessage(err) }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => rowColorsApi.delete(id),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidateColorCaches();
      toast.success('Qator rangi o‘chirildi');
    },
    onError: (err) => toast.error('O‘chirib bo‘lmadi', { description: getErrorMessage(err) }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Arizalar jadvalida qatorlarni belgilash uchun ranglar va ularning ma’nolarini boshqaring.
          Hodim rang ustiga sichqonchani olib borganda (hover) shu yerda kiritilgan ma’no ko‘rinadi.
        </p>
        {canWrite && (
          <Button size="sm" onClick={openCreate} className="h-9 gap-1.5 text-xs cursor-pointer">
            <Plus className="h-4 w-4" />
            Yangi rang qo‘shish
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-border overflow-hidden bg-card/60">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="text-[11px] w-12 text-center">#</TableHead>
              <TableHead className="text-[11px]">Rang</TableHead>
              <TableHead className="text-[11px]">Ma’nosi (Hover matni)</TableHead>
              <TableHead className="text-[11px]">Kodi</TableHead>
              <TableHead className="text-[11px]">Holat</TableHead>
              {canWrite && <TableHead className="text-[11px] text-right w-24">Amallar</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                  Yuklanmoqda...
                </TableCell>
              </TableRow>
            ) : (items || []).length ? (
              (items || []).map((item, idx) => (
                <TableRow key={item.id}>
                  <TableCell className="text-center font-mono text-[11px] text-muted-foreground">
                    {item.sort_order ?? idx + 1}
                  </TableCell>
                  <TableCell className="text-xs font-semibold whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-5 w-5 rounded-full border border-black/15 shadow-2xs shrink-0"
                        style={{ backgroundColor: item.hex_color || '#F59E0B' }}
                        title={item.hex_color}
                      />
                      <span>{item.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs font-medium text-foreground max-w-[360px]">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.hex_color || '#F59E0B' }}
                      />
                      <span>{item.meaning || '—'}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {item.code}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {item.is_active !== false ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                      >
                        Faol
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[10px] text-muted-foreground">
                        Nofaol
                      </Badge>
                    )}
                  </TableCell>
                  {canWrite && (
                    <TableCell className="text-right space-x-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(item)}
                        className="h-7 w-7 p-0 cursor-pointer"
                        title="Tahrirlash"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      {canDeleteRowColor && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteTarget(item)}
                          className="h-7 w-7 p-0 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          title="O‘chirish"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                  Hozircha qator ranglari kiritilmagan
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Yaratish / Tahrirlash Modali */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Palette className="h-4 w-4 text-primary" />
              {editing ? 'Qator rangini tahrirlash' : 'Yangi qator rangi qo‘shish'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Rang ustiga sichqoncha olib borilganda aynan kiritilgan ma’no chiqadi.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground">
                Rang ma’nosi (Hover da chiqadigan matn) *
              </label>
              <Input
                value={meaning}
                onChange={(e) => setMeaning(e.target.value)}
                placeholder="Masalan: Shoshilinch / Muhim ariza"
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Rang nomi *</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Masalan: Qizil"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Tartib raqami</label>
                <Input
                  type="number"
                  min={0}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Rang tanlash (HEX)</label>
              <div className="flex flex-wrap items-center gap-2">
                {HEX_COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setHexColor(c)}
                    className={`h-6 w-6 rounded-full cursor-pointer transition-transform ${
                      hexColor.toUpperCase() === c.toUpperCase()
                        ? 'ring-2 ring-offset-2 ring-primary scale-110'
                        : 'hover:scale-105 border border-black/10'
                    }`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
                <label className="inline-flex items-center gap-1.5 ml-1 text-[11px] font-mono text-muted-foreground cursor-pointer">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(hexColor) ? hexColor : '#F59E0B'}
                    onChange={(e) => setHexColor(e.target.value.toUpperCase())}
                    className="h-6 w-8 rounded border border-border bg-transparent cursor-pointer p-0"
                  />
                  <span>{hexColor.toUpperCase()}</span>
                </label>
              </div>
            </div>

            {editing && (
              <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-border"
                />
                <span>Faol holatda (Arizalar ro‘yxatida ko‘rinadi)</span>
              </label>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(false)}
              className="text-xs cursor-pointer"
            >
              Bekor qilish
            </Button>
            <Button
              size="sm"
              disabled={!name.trim() || !meaning.trim() || saveMut.isPending}
              onClick={() => saveMut.mutate()}
              className="text-xs cursor-pointer"
            >
              {saveMut.isPending ? 'Saqlanmoqda...' : 'Saqlash'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Qator rangini o‘chirish"
        description={`«${deleteTarget?.name || ''} (${deleteTarget?.meaning || ''})» rangini o‘chirishni tasdiqlaysizmi? Agar birorta arizada ishlatilayotgan bo‘lsa, o‘chirish o‘rniga nofaol qilib qo‘yishingiz mumkin.`}
        variant="destructive"
        isLoading={deleteMut.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMut.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
