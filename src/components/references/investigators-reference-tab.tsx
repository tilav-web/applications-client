import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Plus, Search, Trash2, UserCheck } from 'lucide-react';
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
import { investigatingOrgansApi, investigatorsApi } from '@/lib/api';
import { getErrorMessage } from '@/lib/error';
import { districtsSelectQueryOptions } from '@/lib/reference-queries';
import { matchesLatinSearch } from '@/lib/transliterate';
import type { Investigator } from '@/types/models';

export function InvestigatorsReferenceTab() {
  const queryClient = useQueryClient();
  const { canWrite } = usePermissions();

  const { text: search, setText: setSearch } = useUrlText('search', { delay: 300 });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Investigator | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Investigator | null>(null);

  const [fullName, setFullName] = useState('');
  const [position, setPosition] = useState('Tergovchi');
  const [rank, setRank] = useState('');
  const [phone, setPhone] = useState('');
  const [organId, setOrganId] = useState('');
  const [districtId, setDistrictId] = useState('');

  const { data: items, isLoading } = useQuery({
    queryKey: ['investigators-all'],
    queryFn: () => investigatorsApi.getAll({ include_inactive: true }),
  });

  const { data: organs } = useQuery({
    queryKey: ['investigating-organs-active'],
    queryFn: () => investigatingOrgansApi.getAll(),
  });

  const { data: districtsRes } = useQuery(districtsSelectQueryOptions());

  const filtered = (items || []).filter(
    (item) =>
      !search.trim() ||
      matchesLatinSearch(item.full_name, search) ||
      (item.position ? matchesLatinSearch(item.position, search) : false) ||
      (item.investigating_organ?.name
        ? matchesLatinSearch(item.investigating_organ.name, search)
        : false) ||
      (item.district?.name ? matchesLatinSearch(item.district.name, search) : false),
  );

  const openCreate = () => {
    setEditing(null);
    setFullName('');
    setPosition('Tergovchi');
    setRank('');
    setPhone('');
    setOrganId('');
    setDistrictId('');
    setModalOpen(true);
  };

  const openEdit = (item: Investigator) => {
    setEditing(item);
    setFullName(item.full_name);
    setPosition(item.position || '');
    setRank(item.rank || '');
    setPhone(item.phone_number || '');
    setOrganId(item.investigating_organ_id || '');
    setDistrictId(item.district_id || '');
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        full_name: fullName.trim(),
        position: position.trim() || null,
        rank: rank.trim() || null,
        phone_number: phone.trim() || null,
        investigating_organ_id: organId || null,
        district_id: districtId || null,
      };
      return editing
        ? investigatorsApi.update(editing.id, payload)
        : investigatorsApi.create(payload);
    },
    onSuccess: () => {
      setModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['investigators-all'] });
      void queryClient.invalidateQueries({ queryKey: ['investigators-active'] });
      toast.success(
        editing ? 'Tergovchi ma’lumotlari yangilandi' : 'Tergovchi / surishtiruvchi saqlandi',
      );
    },
    onError: (err) => toast.error('Xatolik', { description: getErrorMessage(err) }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => investigatorsApi.delete(id),
    onSuccess: () => {
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['investigators-all'] });
      void queryClient.invalidateQueries({ queryKey: ['investigators-active'] });
      toast.success('Tergovchi o‘chirildi');
    },
    onError: (err) => toast.error('O‘chirib bo‘lmadi', { description: getErrorMessage(err) }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="F.I.SH., lavozim yoki tergov organi bo‘yicha qidirish..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>
        {canWrite && (
          <Button size="sm" onClick={openCreate} className="h-9 gap-1.5 text-xs cursor-pointer">
            <Plus className="h-4 w-4" />
            Yangi tergovchi / surishtiruvchi
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-border overflow-hidden bg-card/60">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="text-[11px]">F.I.SH.</TableHead>
              <TableHead className="text-[11px]">Lavozimi / Unvoni</TableHead>
              <TableHead className="text-[11px]">Tergov organi</TableHead>
              <TableHead className="text-[11px]">Tuman</TableHead>
              <TableHead className="text-[11px]">Telefon</TableHead>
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
            ) : filtered.length > 0 ? (
              filtered.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>{item.full_name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {item.position ? (
                      <Badge variant="outline" className="text-[10px]">
                        {item.position}
                      </Badge>
                    ) : (
                      '—'
                    )}
                    {item.rank && (
                      <span className="ml-1.5 text-[11px] text-muted-foreground">{item.rank}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-xs max-w-[260px] truncate">
                    {item.investigating_organ?.name || '—'}
                  </TableCell>
                  <TableCell className="text-xs">{item.district?.name || '—'}</TableCell>
                  <TableCell className="text-xs font-mono">{item.phone_number || '—'}</TableCell>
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
                <TableCell colSpan={6} className="text-center py-8 text-xs text-muted-foreground">
                  Tergovchilar ro‘yxati bo‘sh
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
              {editing ? 'Tergovchini tahrirlash' : 'Yangi tergovchi / surishtiruvchi'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Jinoyat ishlari yurituvida bo‘lgan tergovchi yoki surishtiruvchi profili.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold">To‘liq F.I.SH. *</label>
              <Input
                placeholder="Masalan: Tilovmurodova Dinora Nusrat qizi"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Lavozimi</label>
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">— Tanlang —</option>
                  <option value="Tergovchi">Tergovchi</option>
                  <option value="Katta tergovchi">Katta tergovchi</option>
                  <option value="Surishtiruvchi">Surishtiruvchi</option>
                  <option value="Katta surishtiruvchi">Katta surishtiruvchi</option>
                  <option value="O'ta muhim ishlar bo'yicha tergovchi">
                    O‘ta muhim ishlar bo‘yicha tergovchi
                  </option>
                  <option value="Tergov bo'linmasi boshlig'i">Tergov bo‘linmasi boshlig‘i</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Unvoni</label>
                <Input
                  placeholder="Kapitan, Mayor..."
                  value={rank}
                  onChange={(e) => setRank(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Telefon</label>
                <Input
                  placeholder="+998..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Tergov organi</label>
                <select
                  value={organId}
                  onChange={(e) => setOrganId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">— Tergov organini tanlang —</option>
                  {(organs || []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">Tuman</label>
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
              disabled={!fullName.trim() || saveMut.isPending}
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
        title="Tergovchini o‘chirish"
        description={`«${deleteTarget?.full_name || ''}» yozuvini o‘chirishni tasdiqlaysizmi?`}
        variant="destructive"
        isLoading={deleteMut.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMut.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
