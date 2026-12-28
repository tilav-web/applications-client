import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Edit2, Plus, Search, Trash2 } from 'lucide-react';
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
import { DistrictSearchSelect } from '@/components/ui/district-search-select';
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
import { useUrlText } from '@/hooks/use-url-param';
import { investigatingOrgansApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { districtsSelectQueryOptions } from '@/lib/reference-queries';
import { matchesLatinSearch } from '@/lib/transliterate';
import type { InvestigatingOrgan } from '@/types/models';

export function InvestigatingOrgansReferenceTab() {
  const queryClient = useQueryClient();
  const { canWrite } = usePermissions();

  const { text: search, setText: setSearch } = useUrlText('search', { delay: 300 });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InvestigatingOrgan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InvestigatingOrgan | null>(null);

  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [isActive, setIsActive] = useState(true);

  const { data: items, isLoading } = useQuery({
    queryKey: ['investigating-organs-all'],
    queryFn: () => investigatingOrgansApi.getAll({ include_inactive: true }),
  });

  const { data: districtsRes } = useQuery(districtsSelectQueryOptions());

  const filtered = (items || []).filter(
    (item) =>
      !search.trim() ||
      matchesLatinSearch(item.name, search) ||
      (item.short_name ? matchesLatinSearch(item.short_name, search) : false) ||
      (item.district?.name ? matchesLatinSearch(item.district.name, search) : false),
  );

  const openCreate = () => {
    setEditing(null);
    setName('');
    setShortName('');
    setDistrictId('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (item: InvestigatingOrgan) => {
    setEditing(item);
    setName(item.name);
    setShortName(item.short_name || '');
    setDistrictId(item.district_id || '');
    setIsActive(item.is_active !== false);
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        short_name: shortName.trim() || null,
        district_id: districtId || null,
        is_active: isActive,
      };
      return editing
        ? investigatingOrgansApi.update(editing.id, payload)
        : investigatingOrgansApi.create(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['investigating-organs-all'] });
      void queryClient.invalidateQueries({ queryKey: ['investigating-organs-active'] });
      toast.success(editing ? 'Tergov organi yangilandi' : 'Tergov organi saqlandi');
    },
    onError: (err) => toast.error('Xatolik', { description: getErrorMessage(err) }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => investigatingOrgansApi.delete(id),
    onSuccess: () => {
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['investigating-organs-all'] });
      void queryClient.invalidateQueries({ queryKey: ['investigating-organs-active'] });
      toast.success('Tergov organi o‘chirildi');
    },
    onError: (err) => toast.error('O‘chirib bo‘lmadi', { description: getErrorMessage(err) }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Tergov organi yoki tuman bo‘yicha qidirish..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>
        {canWrite && (
          <Button size="sm" onClick={openCreate} className="h-9 gap-1.5 text-xs cursor-pointer">
            <Plus className="h-4 w-4" />
            Yangi tergov organi
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-border overflow-hidden bg-card/60">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="text-[11px]">Tergov organi / bo‘linmasi nomi</TableHead>
              <TableHead className="text-[11px]">Qisqa nomi</TableHead>
              <TableHead className="text-[11px]">Tuman</TableHead>
              <TableHead className="text-[11px]">Holati</TableHead>
              {canWrite && <TableHead className="text-[11px] text-right w-24">Amallar</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                  Yuklanmoqda...
                </TableCell>
              </TableRow>
            ) : filtered.length > 0 ? (
              filtered.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>{item.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs font-mono text-muted-foreground">
                    {item.short_name || '—'}
                  </TableCell>
                  <TableCell className="text-xs">{item.district?.name || '—'}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        item.is_active !== false
                          ? 'text-[10px] border-success/30 text-success bg-success/10'
                          : 'text-[10px] text-muted-foreground'
                      }
                    >
                      {item.is_active !== false ? 'Faol' : 'Nofaol'}
                    </Badge>
                  </TableCell>
                  {canWrite && (
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 cursor-pointer"
                          onClick={() => openEdit(item)}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive cursor-pointer"
                          onClick={() => setDeleteTarget(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-xs text-muted-foreground">
                  Tergov organlari topilmadi
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              {editing ? 'Tergov organini tahrirlash' : 'Yangi tergov organi qo‘shish'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Jinoyat ishlari yurituvidagi tergov bo‘linmasi / guruhi nomi.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold">To‘liq nomi *</label>
              <Input
                placeholder="Masalan: Koson tumani IIB huzuridagi Tergov bo‘linmasi"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Qisqa nomi</label>
                <Input
                  placeholder="Koson t. IIB TB"
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Tegishli tuman</label>
                <DistrictSearchSelect
                  districts={districtsRes?.items || []}
                  value={districtId || null}
                  onChange={(v) => setDistrictId(v || '')}
                  onlyRegionCode="QASHQADARYO"
                  placeholder="Tumanni tanlang..."
                  size="sm"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Bekor qilish
            </Button>
            <Button
              size="sm"
              disabled={!name.trim() || saveMut.isPending}
              loading={saveMut.isPending}
              onClick={() => saveMut.mutate()}
            >
              Saqlash
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Tergov organini o‘chirish"
        description={`«${deleteTarget?.name || ''}» tergov organini o‘chirishni tasdiqlaysizmi?`}
        variant="destructive"
        isLoading={deleteMut.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMut.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
