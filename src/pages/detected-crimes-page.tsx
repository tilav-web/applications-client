import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Edit2,
  Eye,
  FileText,
  Gavel,
  Layers,
  Radar,
  Scale,
  Search,
  ShieldAlert,
  ShieldOff,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { CaseSolvedDialog } from '@/components/detected-crimes/case-solved-dialog';
import { MineFilterHint, MineFilterToggle } from '@/components/responsibilities/mine-filter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { DistrictSearchSelect } from '@/components/ui/district-search-select';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { EntitySearchSelect } from '@/components/ui/entity-search-select';
import { Input } from '@/components/ui/input';
import {
  PageStatsSheet,
  StatsDistributionBar,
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
import {
  type ColumnFilterOption,
  type ColumnSortState,
  TableColumnFilter,
} from '@/components/ui/table-column-filter';
import {
  TableActionSelect,
  TableCheckbox,
  TableSelectAllBanner,
  TableShortcutKbd,
  useTableSelection,
} from '@/components/ui/table-selection-bar';
import type { TableShortcutItem } from '@/components/ui/table-shortcuts.utils';
import { useCaseSolved } from '@/hooks/use-case-solved';
import { useDebounce } from '@/hooks/use-debounce';
import { useInfiniteTableData } from '@/hooks/use-infinite-table';
import { useMineFilter } from '@/hooks/use-mine-filter';
import { usePermissions } from '@/hooks/use-permissions';
import { useAgentPageController } from '@/lib/agent/page-registry';
import {
  detectedCrimesApi,
  detectedCrimeStatusesApi,
  detectionSourcesApi,
  districtsApi,
  investigatorsApi,
} from '@/lib/api';
import { formatCrimeArticle } from '@/lib/crime-article';
import { formatDateDMY } from '@/lib/date';
import { invalidateDetectedCrimeQueries } from '@/lib/detected-crime-cache';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import type { DetectedCrime, DetectedCrimeQualification } from '@/types/models';

const BulkTemplateGeneratorModal = lazy(() =>
  import('@/components/documents/bulk-template-generator-modal').then((m) => ({
    default: m.BulkTemplateGeneratorModal,
  })),
);

const QUAL_LABELS: Record<DetectedCrimeQualification, { label: string; cls: string }> = {
  CRIMINAL: {
    label: 'Jinoyat (JK)',
    cls: 'bg-danger/15 text-danger border-danger/30',
  },
  ADMINISTRATIVE: {
    label: 'Ma’muriy (MJTK)',
    cls: 'bg-warning/15 text-warning border-warning/30',
  },
  PRE_INVESTIGATION: {
    label: 'Tekshiruvda',
    cls: 'bg-sky-500/15 text-sky-600 border-sky-500/30',
  },
};

const QUAL_COLUMN_OPTIONS: ColumnFilterOption[] = [
  { value: 'PRE_INVESTIGATION', label: 'Tekshiruvda' },
  { value: 'CRIMINAL', label: 'Jinoyat (JK)' },
  { value: 'ADMINISTRATIVE', label: 'Ma’muriy (MJTK)' },
];

function splitCsvValues(raw: string): string[] {
  return raw
    ? raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
}

function formatCrimeArticleCell(item: DetectedCrime): { short: string; full: string } {
  if (item.crime?.article) {
    return formatCrimeArticle({
      article: item.crime.article,
      part: item.crime_part,
      band: item.crime_band,
      isAttempt: item.is_attempt_jk25,
    });
  }
  const mjtk = item.mjtk_article || '—';
  return { short: mjtk, full: mjtk };
}

export function DetectedCrimesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { canWrite } = usePermissions();
  const statsSheet = useStatsSheetState('uvd_stats_sheet_open:detected-crimes', false);

  const [page, setPage] = useState(1);
  const { mine, setMine, mineParam } = useMineFilter(setPage);
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [districtId, setDistrictId] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [crimeStatusId, setCrimeStatusId] = useState('');
  const [qualType, setQualType] = useState('');
  const [investigatorId, setInvestigatorId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortState, setSortState] = useState<ColumnSortState | null>(null);
  const [exporting, setExporting] = useState(false);
  /** Qaytarilishi tasdiqlanayotgan jinoyat ishlari */
  const [undoCaseIds, setUndoCaseIds] = useState<string[] | null>(null);
  const [bulkDocxModal, setBulkDocxModal] = useState<{
    isOpen: boolean;
    mode: 'ids' | 'filter';
  }>({ isOpen: false, mode: 'ids' });

  const currentFiltersPayload = {
    search: debouncedSearch || undefined,
    district_id: districtId || undefined,
    detection_source_id: sourceId || undefined,
    crime_status_id: crimeStatusId || undefined,
    qualification_type: qualType || undefined,
    mine: mineParam,
    investigator_id: investigatorId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    sort_by: sortState?.by || undefined,
    sort_order: sortState?.order || undefined,
  };

  // Statistika kartalari ro'yxatdagi faol filtrlar (saralashsiz) bilan bir xil to'plamni hisoblaydi
  const statsFilters = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      district_id: districtId || undefined,
      detection_source_id: sourceId || undefined,
      crime_status_id: crimeStatusId || undefined,
      qualification_type: qualType || undefined,
      mine: mineParam,
      investigator_id: investigatorId || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
    }),
    [
      debouncedSearch,
      districtId,
      sourceId,
      crimeStatusId,
      qualType,
      mineParam,
      investigatorId,
      dateFrom,
      dateTo,
    ],
  );

  const { items, meta, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage, sentinelRef } =
    useInfiniteTableData<DetectedCrime>({
      queryKey: [
        'detected-crimes',
        {
          search: debouncedSearch,
          districtId,
          sourceId,
          crimeStatusId,
          qualType,
          mine,
          investigatorId,
          dateFrom,
          dateTo,
          sortBy: sortState?.by || '',
          sortOrder: sortState?.order || '',
        },
      ],
      page,
      limit,
      queryFn: async ({ page: p, limit: l }) => {
        const res = await detectedCrimesApi.getAll({
          page: p,
          limit: l,
          ...currentFiltersPayload,
        });
        return { data: res.items || [], meta: res.meta };
      },
    });

  const {
    data: stats,
    isLoading: statsLoading,
    isFetching: statsFetching,
    refetch: refetchStats,
  } = useQuery({
    queryKey: [...queryKeys.detectedCrimes.stats, statsFilters],
    queryFn: () => detectedCrimesApi.getStats(statsFilters),
    enabled: statsSheet.isOpen,
    staleTime: 30_000,
  });

  const { data: districtsRes } = useQuery({
    queryKey: ['districts-autocomplete'],
    queryFn: () => districtsApi.getAll({ limit: 500 }),
    staleTime: 10 * 60_000,
  });

  const { data: sources } = useQuery({
    queryKey: ['detection-sources-active'],
    queryFn: () => detectionSourcesApi.getAll(),
    staleTime: 5 * 60_000,
  });

  const { data: crimeStatuses } = useQuery({
    queryKey: ['detected-crime-statuses-active'],
    queryFn: () => detectedCrimeStatusesApi.getAll(),
    staleTime: 5 * 60_000,
  });

  const { data: investigators } = useQuery({
    queryKey: ['investigators-active'],
    queryFn: () => investigatorsApi.getAll(),
    staleTime: 5 * 60_000,
  });

  const investigatorOptions = (investigators || []).map((inv) => ({
    id: inv.id,
    label: inv.full_name,
    sublabel: [inv.position, inv.district?.name].filter(Boolean).join(' • ') || null,
  }));

  const districtColumnOptions = useMemo<ColumnFilterOption[]>(() => {
    const list = districtsRes?.items ?? [];
    const qashqadaryo = list.filter((d) => d.region?.code?.toUpperCase() === 'QASHQADARYO');
    const source = qashqadaryo.length > 0 ? qashqadaryo : list;
    return source.map((d) => ({ value: d.id, label: d.name || '—' }));
  }, [districtsRes?.items]);

  const investigatorColumnOptions = useMemo<ColumnFilterOption[]>(
    () =>
      (investigators ?? []).map((inv) => ({
        value: inv.id,
        label: inv.full_name,
        hint: [inv.position, inv.district?.name].filter(Boolean).join(' • ') || undefined,
      })),
    [investigators],
  );

  const sourceColumnOptions = useMemo<ColumnFilterOption[]>(
    () => (sources ?? []).map((s) => ({ value: s.id, label: s.name })),
    [sources],
  );

  const crimeStatusColumnOptions = useMemo<ColumnFilterOption[]>(
    () => (crimeStatuses ?? []).map((st) => ({ value: st.id, label: st.name })),
    [crimeStatuses],
  );

  const handleSortChange = (next: ColumnSortState | null) => {
    setSortState(next);
    setPage(1);
  };

  const filterResetKey = `${debouncedSearch}|${districtId}|${sourceId}|${crimeStatusId}|${qualType}|${mine}|${investigatorId}|${dateFrom}|${dateTo}`;
  const selection = useTableSelection(items, {
    persistAcrossPages: true,
    totalFilteredCount: meta.total,
    maxBulkLimit: 500,
    resetKey: filterResetKey,
  });

  const undoMutation = useCaseSolved(() => {
    selection.clearSelection();
    setUndoCaseIds(null);
  });
  // «Filtr bo'yicha barchasi» tanlovida ish id'lari ma'lum emas, shuning uchun qaytarish taklif qilinmaydi
  const canUndo =
    canWrite && selection.selectionScope === 'ids' && selection.effectiveSelectedCount > 0;
  const openUndo = () =>
    setUndoCaseIds(selection.selectedItems.map((item) => item.criminal_case_id));

  const handleExport = async () => {
    try {
      setExporting(true);
      const blob = await detectedCrimesApi.exportExcel({
        search: debouncedSearch || undefined,
        district_id: districtId || undefined,
        detection_source_id: sourceId || undefined,
        status_id: crimeStatusId || undefined,
        qualification_type: qualType || undefined,
        mine: mineParam,
        investigator_id: investigatorId || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        sort_by: sortState?.by || undefined,
        sort_order: sortState?.order || undefined,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aniqlangan_jinoyatlar_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success('Excel hisobot yuklab olindi');
    } catch (err) {
      toast.error('Eksportda xatolik', { description: getErrorMessage(err) });
    } finally {
      setExporting(false);
    }
  };

  useAgentPageController(
    {
      page_id: 'detected_crimes',
      title: 'Aniqlangan jinoyatlar',
      available_actions: [
        'refresh',
        'clear_filters',
        'filter_table',
        'export_excel',
        'toggle_stats',
        'open_edit',
        'select_row',
      ],
    },
    {
      onRefresh: () => {
        void invalidateDetectedCrimeQueries(queryClient);
        void refetchStats();
        return true;
      },
      onClearFilters: () => {
        setSearch('');
        setDistrictId('');
        setSourceId('');
        setCrimeStatusId('');
        setQualType('');
        setInvestigatorId('');
        setDateFrom('');
        setDateTo('');
        setSortState(null);
        setPage(1);
        return true;
      },
      onApplyFilters: (filters) => {
        let applied = false;
        if (typeof filters.search === 'string') {
          setSearch(filters.search);
          applied = true;
        }
        if (typeof filters.district_id === 'string') {
          setDistrictId(filters.district_id);
          applied = true;
        }
        if (applied) setPage(1);
        return applied;
      },
      onExportExcel: () => {
        void handleExport();
        return true;
      },
      onToggleStats: () => {
        statsSheet.toggle();
        return true;
      },
      onOpenEdit: (id) => {
        navigate(`/detected-crimes/${id}/edit`);
        return true;
      },
      onSelectRow: (id) => {
        navigate(`/detected-crimes/${id}`);
        return true;
      },
    },
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-danger/15 text-danger flex items-center justify-center">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Aniqlangan Jinoyatlar</h1>
            <p className="text-xs text-muted-foreground">
              Aniqlangan (fosh etilgan) jinoyat ishlari reestri
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TableActionSelect
            selectedCount={selection.effectiveSelectedCount}
            singleLabel={
              selection.singleSelected
                ? selection.singleSelected.decision_number ||
                  selection.singleSelected.case_number ||
                  selection.singleSelected.title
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
                    action: () => navigate(`/detected-crimes/${single.id}`),
                  },
                  {
                    code: 'F2',
                    enabled: canWrite,
                    action: () => navigate(`/detected-crimes/${single.id}/edit`),
                  },
                );
              }
              if (selection.effectiveSelectedCount > 0) {
                list.push(
                  {
                    code: 'KeyW',
                    action: () =>
                      setBulkDocxModal({
                        isOpen: true,
                        mode: selection.selectionScope === 'all_filtered' ? 'filter' : 'ids',
                      }),
                  },
                  {
                    code: 'KeyU',
                    enabled: canUndo && !undoMutation.isPending,
                    action: openUndo,
                  },
                );
              }
              return list;
            })()}
          >
            {selection.singleSelected && (
              <>
                <DropdownMenuItem
                  data-nav-to={`/detected-crimes/${selection.singleSelected!.id}`}
                  onClick={() => navigate(`/detected-crimes/${selection.singleSelected!.id}`)}
                  className="gap-2 cursor-pointer text-xs py-2"
                >
                  <Eye className="h-3.5 w-3.5 text-primary" />
                  <span>Kartochkani ko‘rish</span>
                  <TableShortcutKbd>Enter</TableShortcutKbd>
                </DropdownMenuItem>
                <DropdownMenuItem
                  data-nav-to={`/criminal-cases/${selection.singleSelected.criminal_case_id}`}
                  onClick={() =>
                    navigate(`/criminal-cases/${selection.singleSelected!.criminal_case_id}`)
                  }
                  className="gap-2 cursor-pointer text-xs py-2"
                >
                  <Gavel className="h-3.5 w-3.5 text-primary" />
                  <span>Jinoyat ishini ochish</span>
                </DropdownMenuItem>
                {canWrite && (
                  <DropdownMenuItem
                    data-nav-to={`/detected-crimes/${selection.singleSelected!.id}/edit`}
                    onClick={() =>
                      navigate(`/detected-crimes/${selection.singleSelected!.id}/edit`)
                    }
                    className="gap-2 cursor-pointer text-xs py-2"
                  >
                    <Edit2 className="h-3.5 w-3.5 text-info" />
                    <span>Tahrirlash</span>
                    <TableShortcutKbd>F2</TableShortcutKbd>
                  </DropdownMenuItem>
                )}
              </>
            )}
            <DropdownMenuItem
              onClick={() =>
                setBulkDocxModal({
                  isOpen: true,
                  mode: selection.selectionScope === 'all_filtered' ? 'filter' : 'ids',
                })
              }
              className="gap-2 cursor-pointer text-xs py-2 font-semibold text-info"
            >
              <FileText className="h-3.5 w-3.5 text-info" />
              <span>
                Shablon asosida Word (.docx) yuklash (
                {selection.effectiveSelectedCount.toLocaleString()} ta)
              </span>
              <TableShortcutKbd>W</TableShortcutKbd>
            </DropdownMenuItem>

            {canUndo && (
              <>
                <DropdownMenuSeparator />

                <DropdownMenuItem
                  disabled={undoMutation.isPending}
                  onClick={openUndo}
                  className="gap-2 cursor-pointer text-xs py-2"
                >
                  <ShieldOff className="h-3.5 w-3.5 text-warning" />
                  <span>
                    Aniqlangandan qaytarish ({selection.effectiveSelectedCount.toLocaleString()} ta)
                  </span>
                  <TableShortcutKbd>U</TableShortcutKbd>
                </DropdownMenuItem>
              </>
            )}
          </TableActionSelect>

          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setBulkDocxModal({
                isOpen: true,
                mode:
                  selection.effectiveSelectedCount > 0 && selection.selectionScope === 'ids'
                    ? 'ids'
                    : 'filter',
              })
            }
            className="h-9 gap-1.5 text-xs border-indigo-500/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10 cursor-pointer font-medium"
            title="Tanlangan yoki filtrlangan aniqlangan jinoyatlar bo'yicha Word (.docx) tahlil jadvalini yuklab olish"
          >
            <Layers className="h-4 w-4" />
            Word Tahlil (.docx)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            loading={exporting}
            className="h-9 gap-1.5 text-xs cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Excel eksport
          </Button>
        </div>
      </div>

      {/* Filtrlar */}
      <Card className="border-border/80 bg-card/60">
        <CardContent className="p-3 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="JI №, avvalgi ID, fabula, tergovchi, mahalla..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>

            <DistrictSearchSelect
              districts={districtsRes?.items || []}
              value={districtId}
              onChange={(v) => {
                setDistrictId(v || '');
                setPage(1);
              }}
              onlyRegionCode="QASHQADARYO"
              placeholder="Barcha tumanlar"
              size="sm"
            />

            <EntitySearchSelect
              options={investigatorOptions}
              value={investigatorId || null}
              onChange={(v) => {
                setInvestigatorId(v || '');
                setPage(1);
              }}
              placeholder="Barcha tergovchilar"
              searchPlaceholder="Tergovchi F.I.SH..."
              size="sm"
              showLinkedBadge={false}
            />

            <select
              value={crimeStatusId}
              onChange={(e) => {
                setCrimeStatusId(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="">Barcha holatlar</option>
              {(crimeStatuses || []).map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid items-center grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              value={qualType}
              onChange={(e) => {
                setQualType(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="">Barcha malakalar (JK / MJTK)</option>
              <option value="PRE_INVESTIGATION">Tekshiruvda</option>
              <option value="CRIMINAL">Jinoyat (JK)</option>
              <option value="ADMINISTRATIVE">Ma’muriy (MJTK)</option>
            </select>

            <select
              value={sourceId}
              onChange={(e) => {
                setSourceId(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="">Barcha aniqlash usullari</option>
              {(sources || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div>
              <MineFilterToggle mine={mine} onChange={setMine} />
            </div>
          </div>
        </CardContent>
      </Card>

      <MineFilterHint mine={mine} entity="DETECTED_CRIME" />

      {/* Jadval */}
      <Card className="py-0 gap-0 border-border/80 bg-card/60 overflow-hidden">
        <TableSelectAllBanner
          pageCount={items.length}
          selectedCount={selection.effectiveSelectedCount}
          excludedCount={selection.excludedIds.length}
          totalFilteredCount={meta.total}
          maxBulkLimit={selection.maxBulkLimit}
          selectionScope={selection.selectionScope}
          allPageSelected={selection.allSelected}
          canSelectAllFiltered={selection.canSelectAllFiltered}
          entityPluralLabel="aniqlangan jinoyat"
          onSelectAllFiltered={selection.selectAllFiltered}
          onClear={selection.clearSelection}
        />
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40">
              <TableHead className="w-[46px] px-2.5 text-center">
                <div className="flex items-center justify-center">
                  <TableCheckbox
                    checked={selection.allSelected}
                    indeterminate={selection.someSelected}
                    onChange={selection.toggleAll}
                    ariaLabel="Barcha jinoyatlarni tanlash"
                  />
                </div>
              </TableHead>
              <TableHead className="text-[11px] whitespace-nowrap">
                <TableColumnFilter
                  label="Kod / JI raqami"
                  controls={[
                    {
                      kind: 'text',
                      id: 'search',
                      label: 'JI raqami / Kod / Fabula',
                      value: search,
                      placeholder: 'JI №, avvalgi ID...',
                      mono: true,
                      onChange: (v) => {
                        setSearch(v);
                        setPage(1);
                      },
                    },
                  ]}
                />
              </TableHead>
              <TableHead className="text-[11px] whitespace-nowrap">
                <TableColumnFilter
                  label="Sarlavha & Sanalar"
                  sort={{
                    field: 'detected_at',
                    kind: 'date',
                    current: sortState,
                    onChange: handleSortChange,
                  }}
                  controls={[
                    {
                      kind: 'date-range',
                      id: 'detected_at',
                      label: 'Qayd sanasi',
                      from: dateFrom,
                      to: dateTo,
                      onFromChange: (v) => {
                        setDateFrom(v);
                        setPage(1);
                      },
                      onToChange: (v) => {
                        setDateTo(v);
                        setPage(1);
                      },
                    },
                    {
                      kind: 'text',
                      id: 'search_title',
                      label: 'Sarlavha / matn',
                      value: search,
                      placeholder: 'Sarlavha, fabula...',
                      onChange: (v) => {
                        setSearch(v);
                        setPage(1);
                      },
                    },
                  ]}
                />
              </TableHead>
              <TableHead className="text-[11px] whitespace-nowrap">
                <TableColumnFilter
                  label="Malaka & Modda"
                  controls={[
                    {
                      kind: 'multi-select',
                      id: 'qualification_type',
                      label: 'Malaka (JK / MJTK)',
                      values: splitCsvValues(qualType),
                      options: QUAL_COLUMN_OPTIONS,
                      onChange: (vals) => {
                        setQualType(vals.join(','));
                        setPage(1);
                      },
                    },
                  ]}
                />
              </TableHead>
              <TableHead className="text-[11px] whitespace-nowrap">
                <TableColumnFilter
                  label="Hudud & Tergovchi"
                  controls={[
                    {
                      kind: 'multi-select',
                      id: 'district',
                      label: 'Hudud',
                      values: splitCsvValues(districtId),
                      options: districtColumnOptions,
                      searchPlaceholder: 'Tumanni qidirish...',
                      onChange: (vals) => {
                        setDistrictId(vals.join(','));
                        setPage(1);
                      },
                    },
                    {
                      kind: 'select',
                      id: 'investigator',
                      label: 'Tergovchi',
                      value: investigatorId,
                      options: investigatorColumnOptions,
                      allLabel: 'Barcha tergovchilar',
                      searchable: true,
                      onChange: (v) => {
                        setInvestigatorId(v);
                        setPage(1);
                      },
                    },
                    {
                      kind: 'multi-select',
                      id: 'detection_source',
                      label: 'Manba',
                      values: splitCsvValues(sourceId),
                      options: sourceColumnOptions,
                      searchPlaceholder: 'Manbani qidirish...',
                      onChange: (vals) => {
                        setSourceId(vals.join(','));
                        setPage(1);
                      },
                    },
                  ]}
                />
              </TableHead>
              <TableHead className="text-[11px] whitespace-nowrap">Shaxslar</TableHead>
              <TableHead className="text-[11px] whitespace-nowrap">
                <TableColumnFilter
                  label="Holat & Kartochka"
                  align="end"
                  controls={[
                    {
                      kind: 'multi-select',
                      id: 'crime_status',
                      label: 'Holati',
                      values: splitCsvValues(crimeStatusId),
                      options: crimeStatusColumnOptions,
                      searchPlaceholder: 'Holatni qidirish...',
                      onChange: (vals) => {
                        setCrimeStatusId(vals.join(','));
                        setPage(1);
                      },
                    },
                  ]}
                />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                  Yuklanmoqda...
                </TableCell>
              </TableRow>
            ) : items.length ? (
              items.map((item) => {
                const qMeta = QUAL_LABELS[item.qualification_type] || QUAL_LABELS.PRE_INVESTIGATION;
                const prevJiCount = item.previous_decision_numbers?.length || 0;
                const selected = selection.isSelected(item.id);
                return (
                  <TableRow
                    key={item.id}
                    data-nav-to={`/detected-crimes/${item.id}`}
                    title="Bosish — tanlash/bekor qilish, tez ikki marta — ochish"
                    onClick={() => selection.toggleOne(item.id)}
                    onDoubleClick={(e) => {
                      if ((e.target as HTMLElement).closest('[data-nav-stop="true"]')) return;
                      window.getSelection()?.removeAllRanges();
                      navigate(`/detected-crimes/${item.id}`);
                    }}
                    className={`cursor-pointer ${
                      selected ? 'bg-primary/[0.08] hover:bg-primary/[0.12]' : 'hover:bg-muted/40'
                    }`}
                  >
                    <TableCell
                      data-nav-stop="true"
                      className="w-[46px] px-2.5 text-center"
                      onClick={(e) => {
                        e.stopPropagation();
                        selection.toggleOne(item.id);
                      }}
                    >
                      <div className="flex items-center justify-center">
                        <TableCheckbox
                          checked={selected}
                          onChange={() => selection.toggleOne(item.id)}
                          ariaLabel={`${item.case_number || item.title} ni tanlash`}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="font-mono text-xs font-bold text-primary">
                        {item.decision_number || item.case_number || '—'}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {item.decision_number && item.case_number ? item.case_number : ''}
                        {prevJiCount > 0
                          ? ` • Avval: ${item.previous_decision_numbers![prevJiCount - 1].number}`
                          : ''}
                      </div>
                      <Link
                        to={`/criminal-cases/${item.criminal_case_id}`}
                        data-nav-stop="true"
                        onClick={(e) => e.stopPropagation()}
                        className="text-[10px] font-medium text-primary hover:underline"
                      >
                        Jinoyat ishini ochish
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-[260px]">
                      <div className="text-xs font-semibold truncate">{item.title}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {item.committed_at ? `Sodir: ${formatDateDMY(item.committed_at)} • ` : ''}
                        Qayd: {formatDateDMY(item.detected_at)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Badge variant="outline" className={`text-[10px] ${qMeta.cls}`}>
                          {qMeta.label}
                        </Badge>
                        <span
                          className="text-[11px] font-semibold text-foreground whitespace-nowrap"
                          title={formatCrimeArticleCell(item).full}
                        >
                          {formatCrimeArticleCell(item).short}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-medium">
                        {[
                          item.district?.name,
                          item.neighborhood?.name,
                          item.sector ? `${item.sector}-sektor` : null,
                        ]
                          .filter(Boolean)
                          .join(' • ') || '—'}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate max-w-[210px]">
                        {item.investigator?.full_name
                          ? `${item.investigator.position ? `${item.investigator.position} ` : ''}${item.investigator.full_name}`
                          : item.detection_source?.name || '—'}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        {item.suspects && item.suspects.length > 0 ? (
                          <div className="space-y-0.5">
                            {item.suspects.slice(0, 2).map((s) => (
                              <div
                                key={s.id || s.citizen_id}
                                className="text-xs flex items-center gap-1"
                              >
                                <span className="font-medium truncate max-w-[140px]">
                                  {s.citizen?.full_name?.trim() || 'Shaxs'}
                                </span>
                                {s.is_repeat_offender && (
                                  <Badge
                                    variant="outline"
                                    className="text-[9px] px-1 py-0 border-danger/40 bg-danger/10 text-danger"
                                  >
                                    Takroriy
                                  </Badge>
                                )}
                              </div>
                            ))}
                            {item.suspects.length > 2 && (
                              <span className="text-[10px] text-muted-foreground">
                                +{item.suspects.length - 2} nafar
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground italic">Aniqlanmoqda</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Badge variant="outline" className="text-[10px]">
                          {item.crime_status?.name || item.application_status?.name || 'Aniqlangan'}
                        </Badge>
                        {item.card_approval_status && (
                          <span className="text-[10px] text-muted-foreground">
                            Kartochka: {item.card_approval_status}
                          </span>
                        )}
                        {Array.isArray(item.measures) && item.measures.length > 0 && (
                          <span className="text-[10px] text-success font-medium">
                            {item.measures.length} ta chora ko‘rilgan
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-10 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">Aniqlangan jinoyat topilmadi</p>
                  <p className="mt-1">
                    Ish «Qo‘zg‘atilgan jinoyatlar»da «Aniqlangan qilish» tugmasi bilan yoki importda
                    modda bo‘yicha aniqlangan bo‘ladi.
                  </p>
                  <Link to="/criminal-cases" className="font-semibold text-primary hover:underline">
                    Qo‘zg‘atilgan jinoyatlarga o‘tish
                  </Link>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {meta.total > 0 && (
        <PaginationBar
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={limit}
          hasNextPage={hasNextPage}
          hasPreviousPage={meta.hasPreviousPage}
          onPageChange={setPage}
          onLimitChange={(newLimit) => {
            setLimit(newLimit);
            setPage(1);
          }}
          isLoading={isLoading}
          supportsInfiniteScroll
          loadedCount={items.length}
          isFetchingNextPage={isFetchingNextPage}
          onLoadMore={fetchNextPage}
          sentinelRef={sentinelRef}
        />
      )}

      <CaseSolvedDialog
        open={undoCaseIds !== null}
        onOpenChange={(open) => {
          if (!open) setUndoCaseIds(null);
        }}
        count={undoCaseIds?.length ?? 0}
        isLoading={undoMutation.isPending}
        onConfirm={() => {
          if (undoCaseIds) {
            undoMutation.mutate({ payload: { mode: 'ids', ids: undoCaseIds }, solved: false });
          }
        }}
      />

      {/* YIG'MA SHABLONDAN WORD (.DOCX) TAHLIL YUKLAB OLISH MODALI */}
      {bulkDocxModal.isOpen && (
        <Suspense fallback={null}>
          <BulkTemplateGeneratorModal
            isOpen={bulkDocxModal.isOpen}
            onClose={() => setBulkDocxModal((prev) => ({ ...prev, isOpen: false }))}
            target="detected_crime"
            selectionMode={bulkDocxModal.mode}
            selectedIds={selection.selectedIds}
            filters={currentFiltersPayload}
            estimatedCount={
              bulkDocxModal.mode === 'ids'
                ? selection.selectedIds.length
                : selection.effectiveSelectedCount || meta.total
            }
          />
        </Suspense>
      )}

      {/* O'NG TOMONDAN SLIDE-OVER OCHILADIGAN ANIQLANGAN JINOYATLAR STATISTIKASI */}
      <PageStatsSheet
        isOpen={statsSheet.isOpen}
        onOpen={statsSheet.open}
        onClose={statsSheet.close}
        title="Aniqlangan Jinoyatlar"
        subtitle="Malaka va ijro holati"
        icon={<Radar className="h-4 w-4" />}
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
                  label="Jami Yozuvlar"
                  value={stats?.total ?? 0}
                  accent="primary"
                  icon={<Radar className="h-3.5 w-3.5" />}
                  active={!qualType}
                  onClick={() => {
                    setQualType('');
                    setPage(1);
                  }}
                  subtext="Barcha hisobdagi holatlar"
                />

                <StatsMetricTile
                  label="Jinoyat (JK)"
                  value={stats?.criminalCount ?? 0}
                  accent="rose"
                  icon={<ShieldAlert className="h-3.5 w-3.5" />}
                  active={qualType === 'CRIMINAL'}
                  onClick={() => {
                    setQualType(qualType === 'CRIMINAL' ? '' : 'CRIMINAL');
                    setPage(1);
                  }}
                  subtext="JK moddalari"
                />
              </div>
            </StatsSection>

            <StatsSection
              title="Malaka taqsimoti"
              icon={<Layers className="h-3.5 w-3.5 text-primary" />}
            >
              <StatsDistributionBar
                total={stats?.total ?? 0}
                segments={[
                  {
                    key: 'criminal',
                    label: 'Jinoyat (JK)',
                    count: stats?.criminalCount ?? 0,
                    colorClass: 'bg-danger',
                    dotColorClass: 'bg-danger',
                    active: qualType === 'CRIMINAL',
                    onClick: () => {
                      setQualType(qualType === 'CRIMINAL' ? '' : 'CRIMINAL');
                      setPage(1);
                    },
                  },
                  {
                    key: 'admin',
                    label: 'Ma’muriy (MJTK)',
                    count: stats?.adminCount ?? 0,
                    colorClass: 'bg-warning',
                    dotColorClass: 'bg-warning',
                    active: qualType === 'ADMINISTRATIVE',
                    onClick: () => {
                      setQualType(qualType === 'ADMINISTRATIVE' ? '' : 'ADMINISTRATIVE');
                      setPage(1);
                    },
                  },
                  {
                    key: 'pre',
                    label: 'Tekshiruvda',
                    count: stats?.preInvCount ?? 0,
                    colorClass: 'bg-sky-500',
                    dotColorClass: 'bg-sky-500',
                    active: qualType === 'PRE_INVESTIGATION',
                    onClick: () => {
                      setQualType(qualType === 'PRE_INVESTIGATION' ? '' : 'PRE_INVESTIGATION');
                      setPage(1);
                    },
                  },
                ]}
              />
            </StatsSection>

            <StatsSection
              title="Ijro va muddat holati"
              icon={<Scale className="h-3.5 w-3.5 text-primary" />}
            >
              <div className="grid grid-cols-2 gap-2.5">
                <StatsMetricTile
                  label="Yakunlangan"
                  value={stats?.finalCount ?? 0}
                  accent="emerald"
                  icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  subtext="Sud qarori / yakuniy"
                />

                <StatsMetricTile
                  label="Jarayonda"
                  value={stats?.inProgressCount ?? 0}
                  accent="blue"
                  icon={<Clock className="h-3.5 w-3.5" />}
                  subtext="Tergov davom etmoqda"
                />
              </div>

              {(stats?.overdueCount ?? 0) > 0 && (
                <StatsMetricTile
                  label="Muddati o‘tgan (SLA)"
                  value={stats?.overdueCount ?? 0}
                  accent="rose"
                  icon={<AlertTriangle className="h-3.5 w-3.5" />}
                  subtext="Zudlik bilan chora ko‘rish talab etiladi"
                />
              )}
            </StatsSection>
          </>
        )}
      </PageStatsSheet>
    </div>
  );
}
