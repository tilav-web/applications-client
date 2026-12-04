import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  FileSpreadsheet,
  Gavel,
  History,
  Link2,
  Link2Off,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import { CriminalCaseImportDialog } from '@/components/criminal-cases/criminal-case-import-dialog';
import { LinkApplicationsDialog } from '@/components/criminal-cases/link-applications-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type TableColumnDef,
  TableColumnsManager,
  useTableColumns,
} from '@/components/ui/table-columns-manager';
import {
  TableActionSelect,
  TableCheckbox,
  TableSelectAllBanner,
  useTableSelection,
} from '@/components/ui/table-selection-bar';
import { useDebounce } from '@/hooks/use-debounce';
import { crimesApi, criminalCasesApi, districtsApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store';
import type { CriminalCase } from '@/types/models';

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const CRIMINAL_CASE_COLUMNS: readonly TableColumnDef[] = [
  { id: 'case_number', label: 'ЖИ рақами / 1-Shakl ID', defaultVisible: true, locked: true },
  { id: 'crime', label: 'JK Moddasi', defaultVisible: true },
  { id: 'location', label: 'Hudud (Tuman / MFY)', defaultVisible: true },
  { id: 'initiated_at', label: 'Qo‘zg‘atilgan sana', defaultVisible: true },
  { id: 'investigator', label: 'Tergovchi / Organ', defaultVisible: true },
  { id: 'applications', label: 'Biriktirilgan arizalar', defaultVisible: true },
  { id: 'status', label: 'Holati (Fosh etilganlik)', defaultVisible: true },
  { id: 'cyber_district', label: 'Kiber jinoyat tumani', defaultVisible: false },
  { id: 'cards', label: 'Matndagi kartalar', defaultVisible: false },
  { id: 'fabula', label: 'Жиноят матни (qisqa)', defaultVisible: false },
];

export function CriminalCasesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const canWrite = user?.role !== 'BOSS';

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [districtId, setDistrictId] = useState('');
  const [crimeId, setCrimeId] = useState('');
  const [linkState, setLinkState] = useState<'all' | 'linked' | 'unlinked'>('all');
  const [isSolved, setIsSolved] = useState<'' | 'true' | 'false'>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [linkTargetCase, setLinkTargetCase] = useState<CriminalCase | null>(null);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);

  const tableColumns = useTableColumns('criminal_cases_v1', CRIMINAL_CASE_COLUMNS);

  const { data: districtsRes } = useQuery({
    queryKey: ['districts-filter-all'],
    queryFn: () => districtsApi.getAll({ limit: 500 }),
    staleTime: 5 * 60 * 1000,
  });
  const districts = districtsRes?.items || [];

  const { data: crimesRes } = useQuery({
    queryKey: ['crimes-filter-all'],
    queryFn: () => crimesApi.getAll({ limit: 500 }),
    staleTime: 5 * 60 * 1000,
  });
  const crimes = crimesRes?.items || [];

  const { data: stats, refetch: refetchStats } = useQuery({
    queryKey: ['criminal-cases-stats', districtId],
    queryFn: () =>
      criminalCasesApi.getStats({
        period: 'all',
        district_id: districtId || undefined,
      }),
  });

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: [
      'criminal-cases',
      page,
      debouncedSearch,
      districtId,
      crimeId,
      linkState,
      isSolved,
      dateFrom,
      dateTo,
    ],
    queryFn: () =>
      criminalCasesApi.getAll({
        page,
        limit: 25,
        search: debouncedSearch || undefined,
        district_id: districtId || undefined,
        crime_id: crimeId || undefined,
        link_state: linkState,
        is_solved: isSolved,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
  });

  const items = data?.items || [];
  const meta = data?.meta || { total: 0, page: 1, limit: 25, totalPages: 1 };

  const filterResetKey = `${debouncedSearch}|${districtId}|${crimeId}|${linkState}|${isSolved}|${dateFrom}|${dateTo}`;
  const selection = useTableSelection(items, {
    persistAcrossPages: true,
    totalFilteredCount: meta.total,
    resetKey: filterResetKey,
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) => criminalCasesApi.bulkDelete(ids),
    onSuccess: (res) => {
      toast.success(`${res.affected} ta qo‘zg‘atilgan jinoyat ishi o‘chirildi`);
      setIsBulkDeleteOpen(false);
      selection.clearSelection();
      queryClient.invalidateQueries({ queryKey: ['criminal-cases'] });
      queryClient.invalidateQueries({ queryKey: ['criminal-cases-stats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'O‘chirishda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  const bulkSolvedMutation = useMutation({
    mutationFn: ({ ids, solved }: { ids: string[]; solved: boolean }) =>
      criminalCasesApi.bulkUpdateSolved(ids, solved),
    onSuccess: (res, vars) => {
      toast.success(
        `${res.affected} ta jinoyat ishi «${vars.solved ? 'Fosh etilgan' : 'Fosh etilmagan'}» deb belgilandi`,
      );
      selection.clearSelection();
      queryClient.invalidateQueries({ queryKey: ['criminal-cases'] });
      queryClient.invalidateQueries({ queryKey: ['criminal-cases-stats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Holatni yangilashda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  const handleRefresh = () => {
    refetch();
    refetchStats();
  };

  const handleResetFilters = () => {
    setSearch('');
    setDistrictId('');
    setCrimeId('');
    setLinkState('all');
    setIsSolved('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    search || districtId || crimeId || linkState !== 'all' || isSolved || dateFrom || dateTo,
  );

  const renderCell = (colId: string, item: CriminalCase) => {
    const appsCount = item.linked_applications_count ?? 0;
    const prevNumbers = item.previous_case_numbers || [];
    const articleText = [
      item.crime?.article || item.crime_article_raw,
      item.crime_part,
      item.crime_band ? `${item.crime_band}-b.` : null,
    ]
      .filter(Boolean)
      .join(' ');

    switch (colId) {
      case 'case_number':
        return (
          <TableCell key={colId} className="py-3 align-top">
            <div className="font-mono font-bold text-primary text-xs">
              {item.case_number || 'Raqamsiz'}
            </div>
            {item.external_stat_id && (
              <div className="font-mono text-[10px] text-muted-foreground">
                ID: {item.external_stat_id}
              </div>
            )}
            {prevNumbers.length > 0 && (
              <div
                className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-700 dark:text-amber-300"
                title={`Avvalgi raqamlar: ${prevNumbers.map((p) => p.number).join(', ')}`}
              >
                <History className="h-2.5 w-2.5" />
                <span>eski: {prevNumbers[prevNumbers.length - 1].number}</span>
              </div>
            )}
          </TableCell>
        );

      case 'crime':
        return (
          <TableCell key={colId} className="py-3 align-top">
            <div className="font-semibold text-foreground text-xs">{articleText || '—'}</div>
            {item.crime_gravity && (
              <div className="text-[11px] text-muted-foreground">{item.crime_gravity}</div>
            )}
          </TableCell>
        );

      case 'location':
        return (
          <TableCell key={colId} className="py-3 align-top">
            <div className="font-medium text-foreground text-xs">{item.district?.name || '—'}</div>
            {item.neighborhood?.name && (
              <div className="text-[11px] text-muted-foreground">{item.neighborhood.name}</div>
            )}
          </TableCell>
        );

      case 'initiated_at':
        return (
          <TableCell key={colId} className="py-3 align-top font-mono text-[11px]">
            <div>{formatDate(item.initiated_at)}</div>
            {item.committed_at && (
              <div className="text-[10px] text-muted-foreground">
                Sodir: {formatDate(item.committed_at)}
              </div>
            )}
          </TableCell>
        );

      case 'investigator':
        return (
          <TableCell key={colId} className="py-3 align-top max-w-[230px]">
            <div className="font-medium text-foreground text-xs truncate">
              {item.investigator?.full_name || item.investigator_raw || '—'}
            </div>
            {item.investigating_organ?.name && (
              <div className="text-[11px] text-muted-foreground truncate">
                {item.investigating_organ.name}
              </div>
            )}
          </TableCell>
        );

      case 'applications':
        return (
          <TableCell key={colId} className="py-3 align-top">
            {appsCount > 0 ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1 font-semibold text-[11px]">
                <Link2 className="h-3 w-3" />
                <span>{appsCount} ta ariza</span>
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-amber-500/40 text-amber-700 dark:text-amber-300 bg-amber-500/5 gap-1 text-[11px]"
              >
                <AlertCircle className="h-3 w-3" />
                <span>Biriktirilmagan</span>
              </Badge>
            )}
          </TableCell>
        );

      case 'status':
        return (
          <TableCell key={colId} className="py-3 align-top">
            <div className="flex flex-col gap-1">
              {item.is_solved ? (
                <Badge className="w-fit bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 gap-1 text-[10px]">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Fosh etilgan</span>
                </Badge>
              ) : (
                <Badge variant="secondary" className="w-fit text-[10px]">
                  Fosh etilmagan
                </Badge>
              )}
              {item.card_approval_status && (
                <span className="text-[10px] text-muted-foreground truncate max-w-[140px]">
                  {item.card_approval_status}
                </span>
              )}
            </div>
          </TableCell>
        );

      case 'cyber_district':
        return (
          <TableCell key={colId} className="py-3 align-top text-xs text-muted-foreground">
            {item.cyber_district?.name || '—'}
          </TableCell>
        );

      case 'cards': {
        const cards = item.extracted_card_numbers || [];
        return (
          <TableCell key={colId} className="py-3 align-top font-mono text-[11px]">
            {cards.length > 0 ? (
              <div className="space-y-0.5">
                {cards.slice(0, 2).map((c) => (
                  <div key={c}>{c}</div>
                ))}
                {cards.length > 2 && (
                  <span className="text-[10px] text-muted-foreground">+{cards.length - 2} ta</span>
                )}
              </div>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </TableCell>
        );
      }

      case 'fabula':
        return (
          <TableCell key={colId} className="py-3 align-top max-w-[260px]">
            <p className="line-clamp-2 text-[11px] text-muted-foreground">{item.fabula || '—'}</p>
          </TableCell>
        );

      default:
        return <TableCell key={colId} />;
    }
  };

  return (
    <div className="space-y-5">
      {/* Header actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight flex items-center gap-2">
            <Gavel className="h-5 w-5 text-primary" />
            <span>Qo‘zg‘atilgan Jinoyatlar</span>
            <Badge variant="secondary" className="font-mono text-xs">
              {meta.total} ta
            </Badge>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            1-Shakl bo‘yicha qo‘zg‘atilgan jinoyat ishlari ro‘yxati va ularga biriktirilgan arizalar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Tanlangan qatorlar uchun amallar dropdown (Arizalar jadvalidagi kabi) */}
          <TableActionSelect
            selectedCount={selection.effectiveSelectedCount}
            singleLabel={
              selection.singleSelected
                ? `ЖИ № ${selection.singleSelected.case_number || selection.singleSelected.external_stat_id || 'Raqamsiz'}`
                : null
            }
            onClear={selection.clearSelection}
          >
            {selection.singleSelected ? (
              <>
                <DropdownMenuItem
                  onClick={() => navigate(`/criminal-cases/${selection.singleSelected!.id}`)}
                  className="gap-2 cursor-pointer text-xs py-2"
                >
                  <Eye className="h-3.5 w-3.5 text-primary" />
                  <span>Kartochkani ko‘rish</span>
                </DropdownMenuItem>

                {canWrite && (
                  <>
                    <DropdownMenuItem
                      onClick={() => setLinkTargetCase(selection.singleSelected)}
                      className="gap-2 cursor-pointer text-xs py-2 font-semibold text-emerald-600 dark:text-emerald-400"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Ariza biriktirish...</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      onClick={() =>
                        navigate(`/criminal-cases/${selection.singleSelected!.id}/edit`)
                      }
                      className="gap-2 cursor-pointer text-xs py-2"
                    >
                      <Edit2 className="h-3.5 w-3.5 text-blue-500" />
                      <span>Tahrirlash</span>
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                      disabled={bulkSolvedMutation.isPending}
                      onClick={() =>
                        bulkSolvedMutation.mutate({
                          ids: [selection.singleSelected!.id],
                          solved: !selection.singleSelected!.is_solved,
                        })
                      }
                      className="gap-2 cursor-pointer text-xs py-2"
                    >
                      {selection.singleSelected.is_solved ? (
                        <>
                          <ShieldOff className="h-3.5 w-3.5 text-amber-500" />
                          <span>Fosh etilmagan deb belgilash</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 text-blue-500" />
                          <span>Fosh etilgan deb belgilash</span>
                        </>
                      )}
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                      onClick={() => setIsBulkDeleteOpen(true)}
                      className="gap-2 cursor-pointer text-xs py-2 text-destructive focus:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Jinoyat ishini o‘chirish</span>
                    </DropdownMenuItem>
                  </>
                )}
              </>
            ) : (
              <>
                {canWrite && selection.selectionScope === 'ids' ? (
                  <>
                    <DropdownMenuItem
                      disabled={bulkSolvedMutation.isPending}
                      onClick={() =>
                        bulkSolvedMutation.mutate({
                          ids: selection.selectedIds,
                          solved: true,
                        })
                      }
                      className="gap-2 cursor-pointer text-xs py-2 font-medium text-blue-600 dark:text-blue-400"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Fosh etilgan deb belgilash ({selection.selectedIds.length} ta)</span>
                    </DropdownMenuItem>

                    <DropdownMenuItem
                      disabled={bulkSolvedMutation.isPending}
                      onClick={() =>
                        bulkSolvedMutation.mutate({
                          ids: selection.selectedIds,
                          solved: false,
                        })
                      }
                      className="gap-2 cursor-pointer text-xs py-2"
                    >
                      <ShieldOff className="h-3.5 w-3.5 text-amber-500" />
                      <span>Fosh etilmagan deb belgilash ({selection.selectedIds.length} ta)</span>
                    </DropdownMenuItem>

                    <DropdownMenuSeparator />

                    <DropdownMenuItem
                      onClick={() => setIsBulkDeleteOpen(true)}
                      className="gap-2 cursor-pointer text-xs py-2 text-destructive focus:text-destructive font-semibold"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Tanlanganlarni o‘chirish ({selection.selectedIds.length} ta)</span>
                    </DropdownMenuItem>
                  </>
                ) : (
                  <div className="px-2 py-2 text-[11px] text-muted-foreground">
                    {canWrite
                      ? 'Ommaviy o‘zgartirish va o‘chirish uchun qatorlarni alohida belgilang.'
                      : 'Sizda faqat ko‘rish huquqi mavjud.'}
                  </div>
                )}
              </>
            )}
          </TableActionSelect>

          <TableColumnsManager
            orderedColumns={tableColumns.orderedColumns}
            visibleSet={tableColumns.visibleSet}
            isCustomized={tableColumns.isCustomized}
            onToggle={tableColumns.toggleColumn}
            onMove={tableColumns.moveColumn}
            onReorder={tableColumns.reorderColumn}
            onShowAll={tableColumns.showAll}
            onReset={tableColumns.resetDefaults}
          />

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isFetching}
            className="h-9 gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin text-primary' : ''}`} />
            <span>Yangilash</span>
          </Button>

          {canWrite && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsImportOpen(true)}
                className="h-9 gap-1.5 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Excel yuklash (1-Shakl)</span>
              </Button>

              <Button
                type="button"
                size="sm"
                onClick={() => navigate('/criminal-cases/create')}
                className="h-9 gap-1.5 font-semibold"
              >
                <Plus className="h-4 w-4" />
                <span>Qo‘lda qo‘shish</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card
          onClick={() => {
            setLinkState('all');
            setIsSolved('');
            setPage(1);
          }}
          className="cursor-pointer border-border/80 hover:border-primary/40 transition-all bg-card/70"
        >
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Jami jinoyat ishlari</p>
              <p className="text-2xl font-extrabold mt-1 font-mono">{stats?.totalCases ?? 0}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Gavel className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => {
            setLinkState('linked');
            setPage(1);
          }}
          className="cursor-pointer border-emerald-500/30 hover:border-emerald-500/60 transition-all bg-emerald-500/[0.03]"
        >
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Ariza biriktirilgan</p>
              <p className="text-2xl font-extrabold mt-1 font-mono text-emerald-600 dark:text-emerald-400">
                {stats?.linkedCases ?? 0}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Link2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => {
            setLinkState('unlinked');
            setPage(1);
          }}
          className="cursor-pointer border-amber-500/30 hover:border-amber-500/60 transition-all bg-amber-500/[0.03]"
        >
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Biriktirilmagan</p>
              <p className="text-2xl font-extrabold mt-1 font-mono text-amber-600 dark:text-amber-400">
                {stats?.unlinkedCases ?? 0}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Link2Off className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => {
            setIsSolved('true');
            setPage(1);
          }}
          className="cursor-pointer border-blue-500/30 hover:border-blue-500/60 transition-all bg-blue-500/[0.03]"
        >
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Fosh etilgan</p>
              <p className="text-2xl font-extrabold mt-1 font-mono text-blue-600 dark:text-blue-400">
                {stats?.solvedCases ?? 0}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters bar */}
      <Card className="border-border/80 bg-card/70">
        <CardContent className="p-3.5 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <div className="md:col-span-4 relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="ЖИ рақами, eski ID, F.I.O (Kirill/Lotin), karta..."
                className="pl-9 h-9 text-xs"
              />
            </div>

            <select
              value={districtId}
              onChange={(e) => {
                setDistrictId(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="">Barcha tumanlar</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={crimeId}
              onChange={(e) => {
                setCrimeId(e.target.value);
                setPage(1);
              }}
              className="md:col-span-2 h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="">Barcha moddalar</option>
              {crimes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.article} {c.title && c.title !== c.article ? `— ${c.title}` : ''}
                </option>
              ))}
            </select>

            <select
              value={linkState}
              onChange={(e) => {
                setLinkState(e.target.value as 'all' | 'linked' | 'unlinked');
                setPage(1);
              }}
              className="md:col-span-2 h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">Ariza bog‘lanishi: Barchasi</option>
              <option value="linked">Ariza biriktirilgan</option>
              <option value="unlinked">Biriktirilmagan</option>
            </select>

            <select
              value={isSolved}
              onChange={(e) => {
                setIsSolved(e.target.value as '' | 'true' | 'false');
                setPage(1);
              }}
              className="md:col-span-2 h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
            >
              <option value="">Fosh etilganlik: Barchasi</option>
              <option value="true">Fosh etilgan (Ҳа)</option>
              <option value="false">Fosh etilmagan (Йўқ)</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Qo‘zg‘atilgan sana:</span>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="h-8 w-36 text-xs font-mono"
              />
              <span className="text-muted-foreground">—</span>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="h-8 w-36 text-xs font-mono"
              />
            </div>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="h-8 text-xs text-muted-foreground hover:text-foreground"
              >
                Filtrlarni tozalash
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Table (Arizalar jadvali uslubida: Checkbox + SelectAllBanner + Ustunlar) */}
      <Card className="py-0 gap-0 border-border/80 bg-card/80 overflow-hidden shadow-2xs">
        <TableSelectAllBanner
          pageCount={items.length}
          selectedCount={selection.selectedIds.length}
          totalFilteredCount={meta.total}
          maxBulkLimit={selection.maxBulkLimit}
          selectionScope={selection.selectionScope}
          allPageSelected={selection.allSelected}
          canSelectAllFiltered={selection.canSelectAllFiltered}
          entityPluralLabel="jinoyat ishi"
          onSelectAllFiltered={selection.selectAllFiltered}
          onClear={selection.clearSelection}
        />

        <Table>
          <TableHeader>
            <TableRow className="border-b border-border bg-muted/40 hover:bg-muted/40">
              <TableHead className="w-[52px] h-10 px-3 text-center sticky left-0 z-10 bg-muted/95 backdrop-blur-xs">
                <div className="flex items-center justify-center">
                  <TableCheckbox
                    checked={selection.allSelected}
                    indeterminate={selection.someSelected}
                    onChange={selection.toggleAll}
                    ariaLabel="Barcha jinoyat ishlarini tanlash"
                  />
                </div>
              </TableHead>
              {tableColumns.visibleColumns.map((col) => (
                <TableHead
                  key={col.id}
                  className="h-10 text-[11px] uppercase tracking-wider font-semibold text-muted-foreground"
                >
                  {col.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>

          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell
                  colSpan={tableColumns.visibleColumns.length + 1}
                  className="py-12 text-center text-muted-foreground"
                >
                  <div className="inline-flex items-center gap-2 text-xs">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    <span>Ma’lumotlar yuklanmoqda...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={tableColumns.visibleColumns.length + 1}
                  className="py-14 text-center text-muted-foreground"
                >
                  <div className="flex flex-col items-center gap-2">
                    <Gavel className="h-8 w-8 opacity-30" />
                    <p className="text-sm font-medium text-foreground">
                      Qo‘zg‘atilgan jinoyat ishlari topilmadi
                    </p>
                    <p className="text-xs max-w-md">
                      1-Shakl Excel faylini yuklang yoki qo‘lda yangi jinoyat ishi qo‘shing.
                    </p>
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => {
                const checked = selection.isSelected(item.id);
                return (
                  <TableRow
                    key={item.id}
                    onClick={() => navigate(`/criminal-cases/${item.id}`)}
                    className={cn(
                      'cursor-pointer transition-colors',
                      checked ? 'bg-primary/[0.06] hover:bg-primary/[0.09]' : 'hover:bg-muted/40',
                    )}
                  >
                    <TableCell
                      className={cn(
                        'w-[52px] px-3 py-3 text-center align-top sticky left-0 z-10',
                        checked ? 'bg-primary/[0.08]' : 'bg-card/95',
                      )}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-center pt-0.5">
                        <TableCheckbox
                          checked={checked}
                          onChange={() => selection.toggleOne(item.id)}
                          ariaLabel={`ЖИ № ${item.case_number || item.external_stat_id || item.id} ni tanlash`}
                        />
                      </div>
                    </TableCell>
                    {tableColumns.visibleColumns.map((col) => renderCell(col.id, item))}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        {/* Pagination */}
        {meta.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
            <span className="text-muted-foreground">
              Sahifa <strong className="text-foreground">{meta.page}</strong> / {meta.totalPages} (
              {meta.total} ta yozuv)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Oldingi
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="h-8 gap-1"
              >
                Keyingi
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Excel Import Dialog */}
      <CriminalCaseImportDialog
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        onImported={handleRefresh}
      />

      {/* Jadvaldan to'g'ridan-to'g'ri Ariza biriktirish Dialogi */}
      {linkTargetCase && (
        <LinkApplicationsDialog
          open={Boolean(linkTargetCase)}
          onOpenChange={(open) => {
            if (!open) setLinkTargetCase(null);
          }}
          criminalCaseId={linkTargetCase.id}
          caseNumber={linkTargetCase.case_number}
          alreadyLinkedIds={(linkTargetCase.applications || []).map((a) => a.id)}
          onLinked={() => {
            selection.clearSelection();
            handleRefresh();
          }}
        />
      )}

      {/* Bulk Delete confirmation */}
      <Dialog open={isBulkDeleteOpen} onOpenChange={setIsBulkDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {selection.selectedIds.length === 1
                ? 'Jinoyat ishini o‘chirish'
                : `${selection.selectedIds.length} ta jinoyat ishini o‘chirish`}
            </DialogTitle>
            <DialogDescription>
              {selection.singleSelected ? (
                <>
                  <strong>
                    ЖИ №{' '}
                    {selection.singleSelected.case_number ||
                      selection.singleSelected.external_stat_id}
                  </strong>{' '}
                  yozuvini o‘chirmoqchimisiz? Unga bog‘langan arizalar o‘chmaydi, faqat bog‘lanish
                  uziladi.
                </>
              ) : (
                <>
                  Tanlangan <strong>{selection.selectedIds.length} ta</strong> jinoyat ishini
                  o‘chirmoqchimisiz? Ularga bog‘langan arizalar o‘chmaydi, faqat bog‘lanish uziladi.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsBulkDeleteOpen(false)}
              disabled={bulkDeleteMutation.isPending}
            >
              Bekor qilish
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={bulkDeleteMutation.isPending || selection.selectedIds.length === 0}
              onClick={() => bulkDeleteMutation.mutate(selection.selectedIds)}
            >
              {bulkDeleteMutation.isPending ? 'O‘chirilmoqda...' : 'O‘chirish'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
