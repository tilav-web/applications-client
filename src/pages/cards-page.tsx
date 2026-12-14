import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  Copy,
  CreditCard,
  Edit2,
  ExternalLink,
  Eye,
  Layers,
  Link2,
  Phone,
  Plus,
  Trash2,
  Unlink2,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DossierQuickDrawer } from '@/components/intelligence/dossier-quick-drawer';
import { LiveRadarBadge } from '@/components/intelligence/live-radar-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card as UICard } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { TableRowsSkeleton } from '@/components/ui/page-skeletons';
import {
  PageStatsSheet,
  StatsDistributionBar,
  StatsFilterRow,
  StatsMetricTile,
  StatsSection,
  StatsSheetSkeleton,
  useStatsSheetState,
} from '@/components/ui/page-stats-sheet';
import { PaginationBar } from '@/components/ui/pagination-bar';
import { toast } from '@/components/ui/sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FilterInput, FilterSelect, TableFilterPanel } from '@/components/ui/table-filter-panel';
import {
  TableActionSelect,
  TableCheckbox,
  TableShortcutKbd,
  useTableSelection,
} from '@/components/ui/table-selection-bar';
import type { TableShortcutItem } from '@/components/ui/table-shortcuts.utils';
import { useDebounce } from '@/hooks/use-debounce';
import { usePermissions } from '@/hooks/use-permissions';
import { useAgentPageController } from '@/lib/agent/page-registry';
import { cardsApi, citizensApi } from '@/lib/api';
import { copyTextToClipboard } from '@/lib/clipboard';
import { getErrorMessage } from '@/lib/error';
import { banksSelectQueryOptions } from '@/lib/reference-queries';
import { cn } from '@/lib/utils';
import type { Card } from '@/types/models';

export function CardsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { canWrite } = usePermissions();
  const statsSheet = useStatsSheetState('uvd_stats_sheet_open:cards', false);

  const {
    data: stats,
    isLoading: statsLoading,
    isFetching: statsFetching,
    refetch: refetchStats,
  } = useQuery({
    queryKey: ['cards-stats'],
    queryFn: () => cardsApi.getStats(),
    enabled: statsSheet.isOpen,
    staleTime: 30_000,
  });

  // Alohida aniq filtrlar (AND mantiqida ishlaydi)
  const [cardNumberFilter, setCardNumberFilter] = useState('');
  const debouncedCardNumber = useDebounce(cardNumberFilter, 300);
  const [ownerNameFilter, setOwnerNameFilter] = useState('');
  const debouncedOwnerName = useDebounce(ownerNameFilter, 300);
  const [phoneFilter, setPhoneFilter] = useState('');
  const debouncedPhone = useDebounce(phoneFilter, 300);
  const [expireFilter, setExpireFilter] = useState('');
  const debouncedExpire = useDebounce(expireFilter, 300);
  const [bankFilter, setBankFilter] = useState('');
  const [ownerStateFilter, setOwnerStateFilter] = useState('');

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [isExporting, setIsExporting] = useState(false);
  const [quickPreviewId, setQuickPreviewId] = useState<string | null>(null);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const activeFiltersCount = [
    Boolean(cardNumberFilter.trim()),
    Boolean(ownerNameFilter.trim()),
    Boolean(phoneFilter.trim()),
    Boolean(expireFilter.trim()),
    Boolean(bankFilter),
    Boolean(ownerStateFilter),
  ].filter(Boolean).length;

  const handleClearFilters = () => {
    setCardNumberFilter('');
    setOwnerNameFilter('');
    setPhoneFilter('');
    setExpireFilter('');
    setBankFilter('');
    setOwnerStateFilter('');
    setPage(1);
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      toast.info('Plastik kartalar hisoboti shakllantirilmoqda...');
      const blob = await cardsApi.exportExcel({
        card_number: debouncedCardNumber.trim() || undefined,
        owner_name: debouncedOwnerName.trim() || undefined,
        phone_number: debouncedPhone.trim() || undefined,
        expire_date: debouncedExpire.trim() || undefined,
        bank_id: bankFilter || undefined,
        owner_state: ownerStateFilter || undefined,
      });
      const url = window.URL.createObjectURL(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      const today = new Date().toISOString().slice(0, 10);
      a.download = `Plastik_Kartalar_${today}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Plastik kartalar Excel faylga muvaffaqiyatli yuklab olindi');
    } catch (err) {
      toast.error(`Excel yuklab olishda xatolik: ${getErrorMessage(err)}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Dialog states
  const [modalType, setModalType] = useState<'create' | 'edit' | 'delete' | null>(null);
  const [targetCard, setTargetCard] = useState<Card | null>(null);
  const [formData, setFormData] = useState<Partial<Card>>({});

  // 1. Fetch Cards Query
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: [
      'cards',
      {
        page,
        limit,
        card_number: debouncedCardNumber,
        owner_name: debouncedOwnerName,
        phone_number: debouncedPhone,
        expire_date: debouncedExpire,
        bank_id: bankFilter,
        owner_state: ownerStateFilter,
      },
    ],
    queryFn: () =>
      cardsApi.getAll({
        page,
        limit,
        card_number: debouncedCardNumber.trim() || undefined,
        owner_name: debouncedOwnerName.trim() || undefined,
        phone_number: debouncedPhone.trim() || undefined,
        expire_date: debouncedExpire.trim() || undefined,
        bank_id: bankFilter || undefined,
        owner_state: ownerStateFilter || undefined,
      }),
    placeholderData: (prev) => prev,
  });

  useAgentPageController(
    {
      page_id: 'cards',
      title: 'Plastik kartalar',
      available_actions: [
        'refresh',
        'clear_filters',
        'filter_table',
        'export_excel',
        'toggle_stats',
        'open_create',
      ],
    },
    {
      onRefresh: () => {
        void refetch();
        void refetchStats();
        return true;
      },
      onClearFilters: () => {
        handleClearFilters();
        return true;
      },
      onApplyFilters: (filters) => {
        let applied = false;
        if (typeof filters.card_number === 'string') {
          setCardNumberFilter(filters.card_number);
          applied = true;
        } else if (typeof filters.search === 'string') {
          const digits = filters.search.replace(/\D/g, '');
          if (digits.length >= 4) {
            setCardNumberFilter(filters.search);
          } else {
            setOwnerNameFilter(filters.search);
          }
          applied = true;
        }
        if (typeof filters.owner_name === 'string') {
          setOwnerNameFilter(filters.owner_name);
          applied = true;
        }
        if (typeof filters.phone_number === 'string') {
          setPhoneFilter(filters.phone_number);
          applied = true;
        }
        if (applied) setPage(1);
        return applied;
      },
      onExportExcel: () => {
        void handleExportExcel();
        return true;
      },
      onToggleStats: () => {
        statsSheet.toggle();
        return true;
      },
      onOpenCreate: () => {
        setTargetCard(null);
        setFormData({});
        setModalType('create');
        return true;
      },
    },
  );

  const selection = useTableSelection(data?.items || []);

  const handleBulkDelete = async () => {
    if (selection.selectedIds.length === 0) return;
    try {
      setIsBulkDeleting(true);
      await Promise.all(selection.selectedIds.map((id) => cardsApi.delete(id)));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cards'] }),
        queryClient.invalidateQueries({ queryKey: ['cards-stats'] }),
      ]);
      toast.success(`${selection.selectedIds.length} ta karta o‘chirildi`);
      selection.clearSelection();
      setIsBulkDeleteOpen(false);
    } catch (err) {
      toast.error('O‘chirishda xatolik', { description: getErrorMessage(err) });
    } finally {
      setIsBulkDeleting(false);
    }
  };

  // Fetch Banks and Citizens for select dropdowns
  const { data: banksData } = useQuery(banksSelectQueryOptions());

  const { data: citizensData } = useQuery({
    queryKey: ['citizens', { limit: 100 }],
    queryFn: () => citizensApi.getAll({ limit: 100 }),
    enabled: modalType === 'create' || modalType === 'edit',
    staleTime: 60_000,
  });

  // 2. Prefetch Next Page (1-sahifa chizilib bo'lgandan 450ms keyin tinchgina yuklanadi)
  useEffect(() => {
    if (!data?.meta?.hasNextPage) return;
    const timer = window.setTimeout(() => {
      void queryClient.prefetchQuery({
        queryKey: [
          'cards',
          {
            page: page + 1,
            limit,
            card_number: debouncedCardNumber,
            owner_name: debouncedOwnerName,
            phone_number: debouncedPhone,
            expire_date: debouncedExpire,
            bank_id: bankFilter,
            owner_state: ownerStateFilter,
          },
        ],
        queryFn: () =>
          cardsApi.getAll({
            page: page + 1,
            limit,
            card_number: debouncedCardNumber.trim() || undefined,
            owner_name: debouncedOwnerName.trim() || undefined,
            phone_number: debouncedPhone.trim() || undefined,
            expire_date: debouncedExpire.trim() || undefined,
            bank_id: bankFilter || undefined,
            owner_state: ownerStateFilter || undefined,
          }),
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    data,
    page,
    limit,
    debouncedCardNumber,
    debouncedOwnerName,
    debouncedPhone,
    debouncedExpire,
    bankFilter,
    ownerStateFilter,
    queryClient,
  ]);

  // Mutations
  const createMutation = useMutation({
    mutationFn: () => cardsApi.create(formData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cards'] });
      queryClient.invalidateQueries({ queryKey: ['cards-stats'] });
      closeModal();
      toast.success('Karta muvaffaqiyatli saqlandi');
    },
    onError: (err: unknown) => {
      toast.error('Kartani saqlashda xatolik', { description: getErrorMessage(err) });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => cardsApi.update(targetCard!.id, formData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cards'] });
      queryClient.invalidateQueries({ queryKey: ['cards-stats'] });
      closeModal();
      toast.success('Karta ma‘lumotlari yangilandi');
    },
    onError: (err: unknown) => {
      toast.error('Yangilashda xatolik', { description: getErrorMessage(err) });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => cardsApi.delete(targetCard!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cards'] });
      queryClient.invalidateQueries({ queryKey: ['cards-stats'] });
      selection.clearSelection();
      closeModal();
      toast.success('Karta o‘chirildi');
    },
    onError: (err: unknown) => {
      toast.error('O‘chirishda xatolik', { description: getErrorMessage(err) });
    },
  });

  const openCreateModal = () => {
    setFormData({});
    setTargetCard(null);
    setModalType('create');
  };

  const openDeleteModal = (card: Card) => {
    setTargetCard(card);
    setModalType('delete');
  };

  const closeModal = () => {
    setModalType(null);
    setTargetCard(null);
    setFormData({});
  };

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
          Plastik Kartalar Bazasi
        </h1>

        {canWrite && (
          <Button
            size="sm"
            onClick={openCreateModal}
            className="gap-2 shadow-md shadow-primary/25 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Yangi Karta Qo&apos;shish
          </Button>
        )}
      </div>

      {/* 1. ALOHIDA YUQORI FILTR VA AMALLAR PANELI */}
      <TableFilterPanel
        title="Kartalarni aniq filtrlash"
        activeFiltersCount={activeFiltersCount}
        onClearAll={handleClearFilters}
        onRefresh={() => refetch()}
        isRefreshing={isFetching}
        onExportExcel={handleExportExcel}
        isExporting={isExporting}
        gridClassName="grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6"
        selectionSlot={
          <TableActionSelect
            selectedCount={
              canWrite ? selection.selectedIds.length : selection.singleSelected ? 1 : 0
            }
            singleLabel={
              selection.singleSelected
                ? selection.singleSelected.card_number ||
                  selection.singleSelected.masked_number ||
                  'Karta'
                : null
            }
            onClear={selection.clearSelection}
            shortcuts={(() => {
              const list: TableShortcutItem[] = [];
              const single = selection.singleSelected;
              if (single) {
                list.push(
                  {
                    code: 'Enter',
                    action: () => navigate(`/cards/${single.id}`),
                  },
                  {
                    code: 'KeyV',
                    action: () => setQuickPreviewId(single.id),
                  },
                  {
                    code: 'KeyC',
                    enabled: Boolean(single.card_number),
                    action: () => {
                      if (!single.card_number) return;
                      void copyTextToClipboard(single.card_number).then((ok) => {
                        if (ok) toast.success('Karta raqami nusxalandi');
                        else toast.error('Nusxa olib bo‘lmadi');
                      });
                    },
                  },
                  {
                    code: 'F2',
                    enabled: canWrite,
                    action: () => navigate(`/cards/${single.id}/edit`),
                  },
                  {
                    code: 'Delete',
                    enabled: canWrite,
                    action: () => openDeleteModal(single),
                  },
                );
              } else if (selection.selectedIds.length > 0 && canWrite) {
                list.push({
                  code: 'Delete',
                  action: () => setIsBulkDeleteOpen(true),
                });
              }
              return list;
            })()}
          >
            {selection.singleSelected ? (
              <>
                <DropdownMenuItem
                  data-nav-to={`/cards/${selection.singleSelected!.id}`}
                  onClick={() => navigate(`/cards/${selection.singleSelected!.id}`)}
                  className="gap-2 cursor-pointer text-xs py-2"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-primary" />
                  <span>360° Dosyeni ochish</span>
                  <TableShortcutKbd>Enter</TableShortcutKbd>
                </DropdownMenuItem>

                <DropdownMenuItem
                  onClick={() => setQuickPreviewId(selection.singleSelected!.id)}
                  className="gap-2 cursor-pointer text-xs py-2"
                >
                  <Eye className="h-3.5 w-3.5 text-amber-500" />
                  <span>Tezkor ko‘rish</span>
                  <TableShortcutKbd>V</TableShortcutKbd>
                </DropdownMenuItem>

                {selection.singleSelected.card_number && (
                  <DropdownMenuItem
                    onClick={() => {
                      void copyTextToClipboard(selection.singleSelected!.card_number!).then(
                        (ok) => {
                          if (ok) toast.success('Karta raqami nusxalandi');
                          else toast.error('Nusxa olib bo‘lmadi');
                        },
                      );
                    }}
                    className="gap-2 cursor-pointer text-xs py-2"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Raqamdan nusxa olish</span>
                    <TableShortcutKbd>C</TableShortcutKbd>
                  </DropdownMenuItem>
                )}

                {canWrite && (
                  <>
                    <DropdownMenuItem
                      data-nav-to={`/cards/${selection.singleSelected!.id}/edit`}
                      onClick={() => navigate(`/cards/${selection.singleSelected!.id}/edit`)}
                      className="gap-2 cursor-pointer text-xs py-2"
                    >
                      <Edit2 className="h-3.5 w-3.5 text-blue-500" />
                      <span>To‘liq tahrirlash</span>
                      <TableShortcutKbd>F2</TableShortcutKbd>
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                      onClick={() => openDeleteModal(selection.singleSelected!)}
                      className="gap-2 cursor-pointer text-xs py-2 text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>O‘chirish</span>
                      <TableShortcutKbd>Del</TableShortcutKbd>
                    </DropdownMenuItem>
                  </>
                )}
              </>
            ) : canWrite ? (
              <DropdownMenuItem
                onClick={() => setIsBulkDeleteOpen(true)}
                className="gap-2 cursor-pointer text-xs py-2 text-destructive focus:text-destructive font-semibold"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Tanlanganlarni o‘chirish ({selection.selectedIds.length} ta)</span>
                <TableShortcutKbd>Del</TableShortcutKbd>
              </DropdownMenuItem>
            ) : null}
          </TableActionSelect>
        }
      >
        <FilterInput
          label="Karta raqami (aniq karta)"
          value={cardNumberFilter}
          onChange={(v) => {
            setCardNumberFilter(v);
            setPage(1);
          }}
          placeholder="8600 / 9860 / oxirgi 4..."
          icon={<CreditCard className="h-3.5 w-3.5" />}
          mono
        />

        <FilterInput
          label="Karta egasi F.I.SH"
          value={ownerNameFilter}
          onChange={(v) => {
            setOwnerNameFilter(v);
            setPage(1);
          }}
          placeholder="Familiya yoki ism..."
          icon={<User className="h-3.5 w-3.5" />}
        />

        <FilterInput
          label="Egasi telefon raqami"
          value={phoneFilter}
          onChange={(v) => {
            setPhoneFilter(v);
            setPage(1);
          }}
          placeholder="90 123 45 67..."
          icon={<Phone className="h-3.5 w-3.5" />}
          mono
        />

        <FilterSelect
          label="Emitent Bank"
          value={bankFilter}
          onChange={(v) => {
            setBankFilter(v);
            setPage(1);
          }}
        >
          <option value="">Barcha banklar</option>
          {(banksData?.items || []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </FilterSelect>

        <FilterInput
          label="Muddati (MM/YY)"
          value={expireFilter}
          onChange={(v) => {
            setExpireFilter(v);
            setPage(1);
          }}
          placeholder="Masalan: 08/28"
          icon={<Calendar className="h-3.5 w-3.5" />}
          mono
        />

        <FilterSelect
          label="Shaxsga biriktirilganlik"
          value={ownerStateFilter}
          onChange={(v) => {
            setOwnerStateFilter(v);
            setPage(1);
          }}
        >
          <option value="">Barchasi</option>
          <option value="attached">Fuqaroga biriktirilgan</option>
          <option value="unattached">Biriktirilmagan</option>
        </FilterSelect>
      </TableFilterPanel>

      {/* 2. ALOHIDA AJRATILGAN KARTALAR JADVALI */}
      <UICard className="py-0 gap-0 border-border/80 bg-card/60 backdrop-blur-sm overflow-hidden shadow-2xs">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-11 text-center sticky left-0 z-10 bg-muted/95 backdrop-blur-xs">
                <div className="flex items-center justify-center">
                  <TableCheckbox
                    checked={selection.allSelected}
                    indeterminate={selection.someSelected}
                    onChange={selection.toggleAll}
                    ariaLabel="Barcha kartalarni tanlash"
                  />
                </div>
              </TableHead>
              <TableHead>Karta Raqami</TableHead>
              <TableHead>Muddati / Holat</TableHead>
              <TableHead>Karta Egasi (Fuqaro)</TableHead>
              <TableHead>Faol Telefon (SMS)</TableHead>
              <TableHead>Emitent Bank</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRowsSkeleton rows={8} columns={6} />
            ) : data?.items?.length ? (
              data.items.map((card: Card) => {
                const ownerName = card.citizen?.full_name?.trim() || 'Biriktirilmagan';
                const activePhoneLink =
                  card.card_phones?.find((cp) => cp.is_active) || card.card_phones?.[0] || null;
                const extraPhonesCount = Math.max(0, (card.card_phones?.length || 0) - 1);
                const selected = selection.isSelected(card.id);

                return (
                  <TableRow
                    key={card.id}
                    data-nav-to={`/cards/${card.id}`}
                    title="Bosish — tanlash/bekor qilish, tez ikki marta — ochish"
                    onClick={() => selection.toggleOne(card.id)}
                    onDoubleClick={(e) => {
                      if ((e.target as HTMLElement).closest('[data-nav-stop="true"]')) return;
                      window.getSelection()?.removeAllRanges();
                      navigate(`/cards/${card.id}`);
                    }}
                    className={cn(
                      'cursor-pointer transition-colors group',
                      selected
                        ? 'bg-primary/[0.08] hover:bg-primary/[0.12]'
                        : 'hover:bg-primary/[0.04]',
                    )}
                  >
                    <TableCell
                      data-nav-stop="true"
                      className={cn(
                        'w-11 text-center sticky left-0 z-10 backdrop-blur-xs',
                        selected ? 'bg-primary/[0.08]' : 'bg-card/95',
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        selection.toggleOne(card.id);
                      }}
                    >
                      <div className="flex items-center justify-center">
                        <TableCheckbox
                          checked={selected}
                          onChange={() => selection.toggleOne(card.id)}
                          ariaLabel={`Karta ${card.card_number || ''} ni tanlash`}
                        />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-mono font-bold text-foreground group-hover:text-primary group-hover:underline">
                        {card.card_number || card.masked_number || '—'}
                      </div>
                      {card.card_type && (
                        <span className="text-[10px] font-mono text-muted-foreground">
                          {card.card_type}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      <div className="flex flex-col gap-0.5">
                        <span>{card.expire_date || '—'}</span>
                        {card.card_status && (
                          <span
                            className={cn(
                              'text-[10px] font-sans font-semibold',
                              card.card_status === 'ACTIVE'
                                ? 'text-emerald-600'
                                : card.card_status === 'BLOCKED' || card.card_status === 'ARRESTED'
                                  ? 'text-rose-600'
                                  : 'text-amber-600',
                            )}
                          >
                            {card.card_status === 'ACTIVE'
                              ? 'Faol'
                              : card.card_status === 'BLOCKED'
                                ? 'Bloklangan'
                                : card.card_status === 'ARRESTED'
                                  ? 'Xatlangan'
                                  : 'Muddati o‘tgan'}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell onClick={(e) => card.citizen && e.stopPropagation()}>
                      {card.citizen ? (
                        <button
                          type="button"
                          data-nav-to={`/citizens/${card.citizen!.id}`}
                          onClick={() => navigate(`/citizens/${card.citizen!.id}`)}
                          className="flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          <User className="h-3.5 w-3.5" />
                          <span>{ownerName}</span>
                        </button>
                      ) : card.full_name ? (
                        <span className="text-xs text-foreground">{card.full_name}</span>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {activePhoneLink?.phone ? (
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full shrink-0',
                                activePhoneLink.is_active ? 'bg-emerald-500' : 'bg-slate-400',
                              )}
                              title={activePhoneLink.is_active ? 'Faol raqam' : 'Nofaol raqam'}
                            />
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {activePhoneLink.phone.formatted_number ||
                                activePhoneLink.phone.phone_number}
                            </span>
                            {extraPhonesCount > 0 && (
                              <Badge variant="secondary" className="text-[9.5px] px-1 py-0">
                                +{extraPhonesCount}
                              </Badge>
                            )}
                          </div>
                          {activePhoneLink.phone.citizen?.full_name && (
                            <span className="text-[10.5px] text-muted-foreground truncate max-w-[180px]">
                              {activePhoneLink.phone.citizen.full_name}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {card.bank ? (
                        <Badge
                          variant="outline"
                          className="gap-1 border-primary/30 text-primary text-[11px]"
                        >
                          <Building2 className="h-3 w-3" />
                          {card.bank.name}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                  Hech qanday karta topilmadi
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {data?.meta && (
          <PaginationBar
            page={data.meta.page}
            totalPages={data.meta.totalPages}
            total={data.meta.total}
            limit={limit}
            hasNextPage={data.meta.hasNextPage}
            hasPreviousPage={data.meta.hasPreviousPage}
            onPageChange={(p) => setPage(p)}
            onLimitChange={(newLimit) => {
              setLimit(newLimit);
              setPage(1);
            }}
            isLoading={isLoading}
          />
        )}
      </UICard>

      {/* CREATE / EDIT DIALOG */}
      <Dialog open={modalType === 'create' || modalType === 'edit'} onOpenChange={closeModal}>
        <DialogContent className="sm:max-w-2xl md:max-w-3xl">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle>
                  {modalType === 'create' ? 'Yangi Plastik Karta Qo‘shish' : 'Kartani Tahrirlash'}
                </DialogTitle>
                <DialogDescription>
                  Karta raqami, amal qilish muddati, bank va karta egasi fuqaroni belgilang
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-foreground">
                    Karta Raqami (16 talik) *
                  </label>
                  {formData.card_number && (
                    <LiveRadarBadge type="card_number" value={formData.card_number} />
                  )}
                </div>
                <Input
                  placeholder="8600 1234 5678 9012"
                  maxLength={19}
                  value={formData.card_number || ''}
                  onChange={(e) => setFormData({ ...formData, card_number: e.target.value })}
                  className="h-10 text-xs sm:text-sm font-mono font-bold tracking-wider"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Amal Qilish Muddati (MM/YY)
                </label>
                <Input
                  placeholder="12/28"
                  maxLength={5}
                  value={formData.expire_date || ''}
                  onChange={(e) => setFormData({ ...formData, expire_date: e.target.value })}
                  className="h-10 text-xs sm:text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Karta Egasi (Fuqaro)
                </label>
                <select
                  value={formData.citizen_id || ''}
                  onChange={(e) => setFormData({ ...formData, citizen_id: e.target.value || null })}
                  className="w-full h-10 rounded-lg border border-input bg-background px-3 py-2 text-xs sm:text-sm font-medium shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Fuqaroni tanlang (ixtiyoriy)...</option>
                  {citizensData?.items?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name?.trim() || 'Fuqaro'} ({c.passport || 'Pasportsiz'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Emitent Bank</label>
                <select
                  value={formData.bank_id || ''}
                  onChange={(e) => setFormData({ ...formData, bank_id: e.target.value || null })}
                  className="w-full h-10 rounded-lg border border-input bg-background px-3 py-2 text-xs sm:text-sm font-medium shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="">Bankni tanlang (ixtiyoriy)...</option>
                  {banksData?.items?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="default"
              onClick={closeModal}
              className="text-xs sm:text-sm h-10 px-5 cursor-pointer font-medium"
            >
              Bekor qilish
            </Button>
            <Button
              size="default"
              onClick={() =>
                modalType === 'create' ? createMutation.mutate() : updateMutation.mutate()
              }
              loading={createMutation.isPending || updateMutation.isPending}
              className="text-xs sm:text-sm h-10 px-6 font-semibold shadow-md shadow-primary/25 cursor-pointer"
            >
              {createMutation.isPending || updateMutation.isPending
                ? 'Saqlanmoqda...'
                : 'Kartani Saqlash'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DELETE DIALOG */}
      <Dialog open={modalType === 'delete'} onOpenChange={closeModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Kartani o‘chirish</DialogTitle>
            <DialogDescription>Ushbu kartani bazadan o‘chirmoqchimisiz?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              size="default"
              onClick={closeModal}
              disabled={deleteMutation.isPending}
              className="text-xs sm:text-sm h-10 px-4 cursor-pointer font-medium"
            >
              Bekor qilish
            </Button>
            <Button
              variant="destructive"
              size="default"
              onClick={() => deleteMutation.mutate()}
              loading={deleteMutation.isPending}
              className="text-xs sm:text-sm h-10 px-5 font-semibold cursor-pointer shadow-md shadow-red-500/20"
            >
              {deleteMutation.isPending ? 'O‘chirilmoqda...' : 'Ha, o‘chirish'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={isBulkDeleteOpen}
        onOpenChange={setIsBulkDeleteOpen}
        title={`${selection.selectedIds.length} ta kartani o‘chirish`}
        description="Tanlangan barcha plastik kartalarni o‘chirishni tasdiqlaysizmi?"
        confirmText="Ha, o‘chirilsin"
        cancelText="Bekor qilish"
        variant="destructive"
        isLoading={isBulkDeleting}
        onConfirm={handleBulkDelete}
      />

      <DossierQuickDrawer
        target={quickPreviewId ? { type: 'card', id: quickPreviewId } : null}
        onClose={() => setQuickPreviewId(null)}
      />

      {/* O'NG TOMONDAN SLIDE-OVER OCHILADIGAN KARTALAR STATISTIKASI */}
      <PageStatsSheet
        isOpen={statsSheet.isOpen}
        onOpen={statsSheet.open}
        onClose={statsSheet.close}
        title="Kartalar Statistikasi"
        subtitle="To‘lov tizimlari va emitent banklar kesimi"
        badgeText={
          activeFiltersCount > 0 && typeof data?.meta?.total === 'number'
            ? `Filtr: ${data.meta.total}`
            : undefined
        }
        icon={<CreditCard className="h-4 w-4" />}
        isFetching={statsFetching && Boolean(stats)}
        onRefresh={() => void refetchStats()}
      >
        {statsLoading && !stats ? (
          <StatsSheetSkeleton />
        ) : (
          <>
            <StatsSection>
              <div className="grid grid-cols-2 gap-2.5">
                <StatsMetricTile
                  label="Jami Kartalar"
                  value={stats?.total ?? 0}
                  accent="primary"
                  icon={<CreditCard className="h-3.5 w-3.5" />}
                  active={!ownerStateFilter && !bankFilter}
                  onClick={() => {
                    if (ownerStateFilter || bankFilter) {
                      setOwnerStateFilter('');
                      setBankFilter('');
                      setPage(1);
                    }
                  }}
                  subtext="Yagona karta yozuvlari"
                />

                <StatsMetricTile
                  label="Biriktirilgan"
                  value={stats?.attachedCount ?? 0}
                  accent="emerald"
                  icon={<Link2 className="h-3.5 w-3.5" />}
                  active={ownerStateFilter === 'attached'}
                  onClick={() => {
                    setOwnerStateFilter(ownerStateFilter === 'attached' ? '' : 'attached');
                    setPage(1);
                  }}
                  pill={
                    stats && stats.total > 0 ? (
                      <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                        {Math.round((stats.attachedCount / stats.total) * 100)}%
                      </span>
                    ) : null
                  }
                  title="Fuqaroga biriktirilgan kartalarni filtrlash"
                  subtext="Egasi aniqlangan"
                />

                <StatsMetricTile
                  label="Biriktirilmagan"
                  value={stats?.unattachedCount ?? 0}
                  accent="amber"
                  icon={<Unlink2 className="h-3.5 w-3.5" />}
                  active={ownerStateFilter === 'unattached'}
                  onClick={() => {
                    setOwnerStateFilter(ownerStateFilter === 'unattached' ? '' : 'unattached');
                    setPage(1);
                  }}
                  title="Egasi biriktirilmagan kartalarni filtrlash"
                  subtext="Egasi belgilanmagan"
                />

                <StatsMetricTile
                  label="Milliy Tizim"
                  value={(stats?.uzcardCount ?? 0) + (stats?.humoCount ?? 0)}
                  accent="blue"
                  icon={<Layers className="h-3.5 w-3.5" />}
                  pill={
                    stats && stats.total > 0 ? (
                      <span className="text-[10px] font-mono font-bold px-1 py-0.5 bg-blue-500/12 text-blue-600 dark:text-blue-400">
                        {Math.round(((stats.uzcardCount + stats.humoCount) / stats.total) * 100)}%
                      </span>
                    ) : null
                  }
                  subtext="Uzcard + Humo"
                />
              </div>
            </StatsSection>

            <StatsSection
              title="To‘lov tizimlari"
              icon={<Layers className="h-3.5 w-3.5 text-primary" />}
            >
              <StatsDistributionBar
                total={stats?.total ?? 0}
                segments={[
                  {
                    key: 'uzcard',
                    label: 'Uzcard',
                    count: stats?.uzcardCount ?? 0,
                    colorClass: 'bg-blue-500',
                    dotColorClass: 'bg-blue-500',
                  },
                  {
                    key: 'humo',
                    label: 'Humo',
                    count: stats?.humoCount ?? 0,
                    colorClass: 'bg-emerald-500',
                    dotColorClass: 'bg-emerald-500',
                  },
                  {
                    key: 'visamc',
                    label: 'Visa / MC',
                    count: stats?.visaMasterCount ?? 0,
                    colorClass: 'bg-purple-500',
                    dotColorClass: 'bg-purple-500',
                  },
                  {
                    key: 'other',
                    label: 'Boshqa',
                    count: stats?.otherSystemCount ?? 0,
                    colorClass: 'bg-slate-400',
                    dotColorClass: 'bg-slate-400',
                  },
                ]}
              />
            </StatsSection>

            {(stats?.topBanks?.length ?? 0) > 0 && (
              <StatsSection
                title="Top 5 emitent banklar"
                icon={<Building2 className="h-3.5 w-3.5 text-primary" />}
                hint="Bosib filtrlang"
              >
                <div className="space-y-0.5">
                  {stats!.topBanks.map((b) => {
                    const isActive = bankFilter === b.id;
                    return (
                      <StatsFilterRow
                        key={b.id}
                        label={b.name}
                        count={b.count}
                        percent={b.percent}
                        active={isActive}
                        onClick={() => {
                          setBankFilter(isActive ? '' : b.id);
                          setPage(1);
                        }}
                      />
                    );
                  })}
                </div>
              </StatsSection>
            )}
          </>
        )}
      </PageStatsSheet>
    </div>
  );
}
