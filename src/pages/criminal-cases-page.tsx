import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Edit2,
  Eye,
  History,
  Link2,
  Plus,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

import {
  formatCriminalCaseDamage,
  PLATFORM_LABELS,
  PROCEDURAL_STAGE_META,
} from '@/components/criminal-cases/criminal-case-badges';
import { CriminalCasesStatsPanel } from '@/components/criminal-cases/criminal-cases-stats-panel';
import { LinkApplicationsDialog } from '@/components/criminal-cases/link-applications-dialog';
import { CaseSolvedDialog } from '@/components/detected-crimes/case-solved-dialog';
import { parseFilterAmountInput } from '@/components/reports/district-report-filters.util';
import { MineFilterHint, MineFilterToggle } from '@/components/responsibilities/mine-filter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { InfoTooltip } from '@/components/ui/info-tooltip';
import { TableRowsSkeleton } from '@/components/ui/page-skeletons';
import { useStatsSheetState } from '@/components/ui/page-stats-sheet';
import { PaginationBar } from '@/components/ui/pagination-bar';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  type ColumnFilterControl,
  type ColumnFilterOption,
  type ColumnSortState,
  type NumberRangePreset,
  TableColumnFilter,
} from '@/components/ui/table-column-filter';
import {
  type TableColumnDef,
  TableColumnsManager,
  type TableFilterDef,
  TableFiltersManager,
  useTableColumns,
  useTableFilters,
} from '@/components/ui/table-columns-manager';
import {
  FilterInput,
  FilterMultiSelect,
  type FilterMultiSelectPreset,
  FilterSelect,
  TableFilterPanel,
} from '@/components/ui/table-filter-panel';
import {
  type BulkSelectionPayload,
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
import { useAgentPageController } from '@/lib/agent/page-registry';
import { criminalCasesApi } from '@/lib/api';
import { formatCrimeArticle } from '@/lib/crime-article';
import { invalidateCriminalCaseQueries } from '@/lib/criminal-case-cache';
import { formatDateDMY } from '@/lib/date';
import {
  crimeMethodsActiveQueryOptions,
  criminalCodeCrimesSelectQueryOptions,
  districtsSelectQueryOptions,
} from '@/lib/reference-queries';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store';
import { useImportJobsStore } from '@/store/use-import-jobs-store';
import type { CriminalCase } from '@/types/models';

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return formatDateDMY(d);
}

const CRIMINAL_CASE_COLUMNS: readonly TableColumnDef[] = [
  { id: 'case_number', label: 'ЖИ рақами / Hisob ID', defaultVisible: true, locked: true },
  { id: 'crime', label: 'JK Moddasi', defaultVisible: true },
  { id: 'damage', label: 'Zarar summasi', defaultVisible: true },
  { id: 'method_platform', label: 'Usul / Platforma', defaultVisible: true },
  { id: 'location', label: 'Hudud (Tuman / MFY)', defaultVisible: true },
  { id: 'initiated_at', label: 'Qo‘zg‘atilgan sana', defaultVisible: true },
  { id: 'investigator', label: 'Tergovchi / Organ', defaultVisible: true },
  { id: 'applications', label: 'Biriktirilgan arizalar', defaultVisible: true },
  { id: 'status', label: 'Protsessual holat', defaultVisible: true },
  { id: 'victim', label: 'Jabrlanuvchi', defaultVisible: false },
  { id: 'cyber_district', label: 'Kiber jinoyat tumani', defaultVisible: false },
  { id: 'cards', label: 'Matndagi kartalar', defaultVisible: false },
  { id: 'fabula', label: 'Жиноят матни (qisqa)', defaultVisible: false },
];

const DAMAGE_AMOUNT_PRESETS: NumberRangePreset[] = [
  { label: '1 mln+', min: '1000000' },
  { label: '5 mln+', min: '5000000' },
  { label: '10 mln+', min: '10000000' },
  { label: '50 mln+', min: '50000000' },
  { label: '100 mln+', min: '100000000' },
];

const CRIME_PART_OPTIONS: ColumnFilterOption[] = ['1', '2', '3', '4'].map((v) => ({
  value: v,
  label: `${v}-qism`,
}));

const CRIME_BAND_OPTIONS: ColumnFilterOption[] = ['а', 'б', 'в', 'г', 'д'].map((v) => ({
  value: v,
  label: `"${v}" band`,
}));

const PROCEDURAL_STAGE_OPTIONS: ColumnFilterOption[] = [
  { value: 'SENT_TO_COURT', label: 'Sudga yuborildi' },
  { value: 'TERMINATED', label: 'Tugatilgan / Yarashuv' },
  { value: 'WANTED', label: 'Qidiruvda' },
  { value: 'IN_INVESTIGATION', label: 'Faol tergovda' },
  { value: 'SUSPENDED_UNKNOWN', label: 'To‘xtatilgan (noma’lum)' },
];

const PLATFORM_COLUMN_OPTIONS: ColumnFilterOption[] = [
  { value: 'TELEGRAM', label: 'Telegram' },
  { value: 'BANK_APP', label: 'Bank / To‘lov' },
  { value: 'INSTAGRAM', label: 'Instagram' },
  { value: 'SMS_CALL', label: 'SMS / Qo‘ng‘iroq' },
  { value: 'GAME', label: 'O‘yin (PUBG)' },
  { value: 'OLX', label: 'OLX / Savdo' },
  { value: 'WEBSITE', label: 'Veb / Havola' },
];

const LINK_STATE_OPTIONS: ColumnFilterOption[] = [
  { value: 'linked', label: 'Ariza biriktirilgan' },
  { value: 'unlinked', label: 'Biriktirilmagan' },
];

const SOLVED_COLUMN_OPTIONS: ColumnFilterOption[] = [
  { value: 'true', label: 'Aniqlangan (fosh etilgan)' },
  { value: 'false', label: 'Aniqlanmagan' },
];

const DQ_WARNING_OPTIONS: ColumnFilterOption[] = [
  { value: 'true', label: 'Ogohlantirishli (Copy-paste tekshiruvi)' },
  { value: 'false', label: 'Ogohlantirishsiz' },
];

function splitCsvValues(raw: string): string[] {
  return raw
    ? raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
}

const CRIMINAL_CASE_FILTERS: readonly TableFilterDef[] = [
  { id: 'search', label: 'Umumiy qidiruv', defaultVisible: true },
  { id: 'district', label: 'Tuman / Shahar', defaultVisible: true },
  { id: 'crime', label: 'JK Moddasi', defaultVisible: true },
  { id: 'procedural_stage', label: 'Protsessual holat', defaultVisible: true },
  { id: 'crime_method', label: 'Jinoyat usuli', defaultVisible: true },
  { id: 'platform', label: 'Platforma', defaultVisible: false },
  { id: 'link_state', label: 'Ariza bog‘lanishi', defaultVisible: false },
  { id: 'is_solved', label: 'Aniqlangan (fosh etilgan)', defaultVisible: false },
  { id: 'dq_warning', label: 'Ma’lumot sifati', defaultVisible: false },
  { id: 'date_from', label: 'Qo‘zg‘atilgan (dan)', defaultVisible: false },
  { id: 'date_to', label: 'Qo‘zg‘atilgan (gacha)', defaultVisible: false },
  { id: 'committed_from', label: 'Sodir bo‘lgan (dan)', defaultVisible: false },
  { id: 'committed_to', label: 'Sodir bo‘lgan (gacha)', defaultVisible: false },
  { id: 'min_amount', label: 'Zarar (dan, so‘m)', defaultVisible: false },
  { id: 'max_amount', label: 'Zarar (gacha, so‘m)', defaultVisible: false },
];

export function CriminalCasesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canWrite = user?.role !== 'BOSS';

  const initialParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;

  const [page, setPage] = useState(1);
  const { mine, setMine, mineParam } = useMineFilter(setPage);
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [districtId, setDistrictId] = useState(() => initialParams?.get('district_id') || '');
  const [crimeId, setCrimeId] = useState(() => initialParams?.get('crime_id') || '');
  const [crimePart, setCrimePart] = useState(() => initialParams?.get('crime_part') || '');
  const [crimeBand, setCrimeBand] = useState(() => initialParams?.get('crime_band') || '');
  const [crimeMethodId, setCrimeMethodId] = useState(
    () => initialParams?.get('crime_method_id') || '',
  );
  const [proceduralStage, setProceduralStage] = useState(
    () => initialParams?.get('procedural_stage') || '',
  );
  const [platform, setPlatform] = useState(() => initialParams?.get('platform') || '');
  const [dqWarning, setDqWarning] = useState<'' | 'true' | 'false'>('');
  const [linkState, setLinkState] = useState<'all' | 'linked' | 'unlinked'>(() => {
    const ls = initialParams?.get('link_state');
    return ls === 'linked' || ls === 'unlinked' ? ls : 'all';
  });
  const [isSolved, setIsSolved] = useState<'' | 'true' | 'false'>(() => {
    const s = initialParams?.get('is_solved');
    return s === 'true' || s === 'false' ? s : '';
  });
  const [dateFrom, setDateFrom] = useState(() => initialParams?.get('date_from') || '');
  const [dateTo, setDateTo] = useState(() => initialParams?.get('date_to') || '');
  const [committedFrom, setCommittedFrom] = useState(
    () => initialParams?.get('committed_from') || '',
  );
  const [committedTo, setCommittedTo] = useState(() => initialParams?.get('committed_to') || '');
  const [minAmount, setMinAmount] = useState(() => initialParams?.get('min_amount') || '');
  const [maxAmount, setMaxAmount] = useState(() => initialParams?.get('max_amount') || '');
  const debouncedMinAmount = useDebounce(minAmount, 350);
  const debouncedMaxAmount = useDebounce(maxAmount, 350);
  const parsedMinAmount = parseFilterAmountInput(debouncedMinAmount);
  const parsedMaxAmount = parseFilterAmountInput(debouncedMaxAmount);
  const [sortState, setSortState] = useState<ColumnSortState | null>(null);

  const [linkTargetCase, setLinkTargetCase] = useState<CriminalCase | null>(null);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const openImportDialogFor = useImportJobsStore((s) => s.openDialogFor);

  const statsSheet = useStatsSheetState('uvd_criminal_cases_stats_open', false);
  const tableColumns = useTableColumns('criminal_cases_v2', CRIMINAL_CASE_COLUMNS);
  const tableFilters = useTableFilters('criminal_cases_filters_v2', CRIMINAL_CASE_FILTERS);

  const { data: districtsRes } = useQuery(districtsSelectQueryOptions());
  const districts = districtsRes?.items || [];

  const { data: crimesRes } = useQuery(criminalCodeCrimesSelectQueryOptions());
  const crimes = crimesRes?.items || [];

  const { data: crimeMethodsRes } = useQuery(crimeMethodsActiveQueryOptions(null));
  const crimeMethods = crimeMethodsRes || [];

  const districtColumnOptions = useMemo<ColumnFilterOption[]>(() => {
    const list = districtsRes?.items ?? [];
    const qashqadaryo = list.filter((d) => d.region?.code?.toUpperCase() === 'QASHQADARYO');
    const source = qashqadaryo.length > 0 ? qashqadaryo : list;
    return source.map((d) => ({ value: d.id, label: d.name || '—' }));
  }, [districtsRes?.items]);

  const crimeColumnOptions = useMemo<ColumnFilterOption[]>(
    () =>
      (crimesRes?.items ?? []).map((c) => ({
        value: c.id,
        label:
          `${c.article || ''}${c.title && c.title !== c.article ? ` — ${c.title}` : ''}`.trim() ||
          '—',
        hint: c.description || undefined,
      })),
    [crimesRes?.items],
  );

  const crimeColumnPresets = useMemo<FilterMultiSelectPreset[]>(() => {
    const list = crimesRes?.items ?? [];
    const art168 = list.find((c) => (c.article || '').toLowerCase().startsWith('168'));
    const art169 = list.find((c) => (c.article || '').toLowerCase().startsWith('169'));
    return art168 && art169
      ? [
          {
            label: '168 + 169-modda (Firibgarlik + O‘g‘rilik)',
            values: [art168.id, art169.id],
          },
        ]
      : [];
  }, [crimesRes?.items]);

  const crimeMethodColumnOptions = useMemo<ColumnFilterOption[]>(
    () =>
      (crimeMethodsRes ?? []).map((m) => ({
        value: m.id,
        label: m.name,
        hint: m.description || undefined,
      })),
    [crimeMethodsRes],
  );

  const handleSortChange = (next: ColumnSortState | null) => {
    setSortState(next);
    setPage(1);
  };

  const currentFilters = {
    search: debouncedSearch || undefined,
    district_id: districtId || undefined,
    crime_id: crimeId || undefined,
    crime_part: crimePart || undefined,
    crime_band: crimeBand || undefined,
    crime_method_id: crimeMethodId || undefined,
    procedural_stage: proceduralStage || undefined,
    platform: platform || undefined,
    has_data_quality_warning: dqWarning || undefined,
    link_state: linkState,
    is_solved: isSolved || undefined,
    mine: mineParam,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    committed_from: committedFrom || undefined,
    committed_to: committedTo || undefined,
    min_amount: parsedMinAmount !== undefined ? String(parsedMinAmount) : undefined,
    max_amount: parsedMaxAmount !== undefined ? String(parsedMaxAmount) : undefined,
  };

  const {
    items,
    meta,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    sentinelRef,
  } = useInfiniteTableData<CriminalCase>({
    queryKey: [
      'criminal-cases',
      debouncedSearch,
      districtId,
      crimeId,
      crimePart,
      crimeBand,
      crimeMethodId,
      proceduralStage,
      platform,
      dqWarning,
      linkState,
      isSolved,
      mine,
      dateFrom,
      dateTo,
      committedFrom,
      committedTo,
      parsedMinAmount,
      parsedMaxAmount,
      sortState?.by || '',
      sortState?.order || '',
    ],
    page,
    limit,
    queryFn: async ({ page: p, limit: l }) => {
      const res = await criminalCasesApi.getAll({
        page: p,
        limit: l,
        search: debouncedSearch || undefined,
        district_id: districtId || undefined,
        crime_id: crimeId || undefined,
        crime_part: crimePart || undefined,
        crime_band: crimeBand || undefined,
        crime_method_id: crimeMethodId || undefined,
        procedural_stage: proceduralStage || undefined,
        platform: platform || undefined,
        has_data_quality_warning: dqWarning,
        link_state: linkState,
        is_solved: isSolved,
        mine: mineParam,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        committed_from: committedFrom || undefined,
        committed_to: committedTo || undefined,
        min_amount: parsedMinAmount,
        max_amount: parsedMaxAmount,
        sort_by: sortState?.by || undefined,
        sort_order: sortState?.order || undefined,
      });
      return { data: res.items || [], meta: res.meta };
    },
  });

  const activeFiltersCount = [
    mine,
    search.trim(),
    districtId,
    crimeId,
    crimePart,
    crimeBand,
    crimeMethodId,
    proceduralStage,
    platform,
    dqWarning,
    linkState !== 'all' ? linkState : '',
    isSolved,
    dateFrom,
    dateTo,
    committedFrom,
    committedTo,
    minAmount.trim(),
    maxAmount.trim(),
  ].filter(Boolean).length;

  const filterResetKey = `${debouncedSearch}|${districtId}|${crimeId}|${crimePart}|${crimeBand}|${crimeMethodId}|${proceduralStage}|${platform}|${dqWarning}|${linkState}|${isSolved}|${mine}|${dateFrom}|${dateTo}|${committedFrom}|${committedTo}|${parsedMinAmount ?? ''}|${parsedMaxAmount ?? ''}`;
  const selection = useTableSelection(items, {
    persistAcrossPages: true,
    totalFilteredCount: meta.total,
    resetKey: filterResetKey,
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: (payload: BulkSelectionPayload<Record<string, string | undefined>>) =>
      criminalCasesApi.bulkDelete(payload),
    onSuccess: (res) => {
      toast.success(`${res.affected.toLocaleString()} ta qo‘zg‘atilgan jinoyat ishi o‘chirildi`);
      setIsBulkDeleteOpen(false);
      selection.clearSelection();
      // O'chirish bog'langan arizalarni uzadi va statusini tiklaydi
      invalidateCriminalCaseQueries(queryClient, { includeApplications: true });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'O‘chirishda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  /** Tasdiq kutayotgan «Aniqlangan» amali */
  const [solvedRequest, setSolvedRequest] = useState<{
    payload: BulkSelectionPayload<Record<string, string | undefined>>;
    solved: boolean;
  } | null>(null);
  const bulkSolvedMutation = useCaseSolved(() => {
    selection.clearSelection();
    setSolvedRequest(null);
  });

  const handleRefresh = () => {
    void refetch();
    queryClient.invalidateQueries({ queryKey: ['criminal-cases-side-statistics'] });
  };

  const handleClearAllFilters = () => {
    setSearch('');
    setDistrictId('');
    setCrimeId('');
    setCrimePart('');
    setCrimeBand('');
    setCrimeMethodId('');
    setProceduralStage('');
    setPlatform('');
    setDqWarning('');
    setLinkState('all');
    setIsSolved('');
    setDateFrom('');
    setDateTo('');
    setCommittedFrom('');
    setCommittedTo('');
    setMinAmount('');
    setMaxAmount('');
    setSortState(null);
    setPage(1);
    if (typeof window !== 'undefined' && window.location.search) {
      navigate('/criminal-cases', { replace: true });
    }
  };

  useAgentPageController(
    {
      page_id: 'criminal_cases',
      title: 'Jinoyat ishlari',
      available_actions: [
        'refresh',
        'clear_filters',
        'filter_table',
        'toggle_stats',
        'open_create',
        'open_edit',
        'select_row',
      ],
    },
    {
      onRefresh: () => {
        handleRefresh();
        return true;
      },
      onClearFilters: () => {
        handleClearAllFilters();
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
        if (typeof filters.crime_id === 'string') {
          setCrimeId(filters.crime_id);
          applied = true;
        }
        if (applied) setPage(1);
        return applied;
      },
      onToggleStats: () => {
        statsSheet.toggle();
        return true;
      },
      onOpenCreate: () => {
        navigate('/criminal-cases/create');
        return true;
      },
      onOpenEdit: (id) => {
        navigate(`/criminal-cases/${id}/edit`);
        return true;
      },
      onSelectRow: (id) => {
        navigate(`/criminal-cases/${id}`);
        return true;
      },
    },
  );

  const handleToggleFilterField = (id: string) => {
    if (tableFilters.visibleSet.has(id)) {
      if (id === 'search') setSearch('');
      else if (id === 'district') setDistrictId('');
      else if (id === 'crime') setCrimeId('');
      else if (id === 'crime_method') setCrimeMethodId('');
      else if (id === 'procedural_stage') setProceduralStage('');
      else if (id === 'platform') setPlatform('');
      else if (id === 'dq_warning') setDqWarning('');
      else if (id === 'link_state') setLinkState('all');
      else if (id === 'is_solved') setIsSolved('');
      else if (id === 'date_from') setDateFrom('');
      else if (id === 'date_to') setDateTo('');
      else if (id === 'committed_from') setCommittedFrom('');
      else if (id === 'committed_to') setCommittedTo('');
      else if (id === 'min_amount') setMinAmount('');
      else if (id === 'max_amount') setMaxAmount('');
      setPage(1);
    }
    tableFilters.toggleFilter(id);
  };

  const renderFilterField = (filterId: string) => {
    switch (filterId) {
      case 'search':
        return (
          <FilterInput
            key={filterId}
            label="Qidiruv (ЖИ, ID, F.I.O, karta)"
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="ЖИ raqami, eski ID, Kirill/Lotin..."
            icon={<Search className="h-3.5 w-3.5" />}
          />
        );
      case 'district': {
        const selectedDistrictIds = splitCsvValues(districtId);
        if (selectedDistrictIds.length > 1) {
          return (
            <FilterMultiSelect
              key={filterId}
              label="Tuman / Shahar"
              placeholder="Barcha tumanlar"
              options={districtColumnOptions}
              selectedValues={selectedDistrictIds}
              onChange={(nextIds) => {
                setDistrictId(nextIds.join(','));
                setPage(1);
              }}
            />
          );
        }
        return (
          <FilterSelect
            key={filterId}
            label="Tuman / Shahar"
            value={districtId}
            onChange={(val) => {
              setDistrictId(val);
              setPage(1);
            }}
          >
            <option value="">Barcha tumanlar</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </FilterSelect>
        );
      }
      case 'crime': {
        const selectedCrimeIds = crimeId
          ? crimeId
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
        const selectedCrimeSet = new Set(selectedCrimeIds);
        const crimeGuideItems =
          selectedCrimeIds.length > 0
            ? crimes
                .filter((c) => selectedCrimeSet.has(c.id) && Boolean(c.description?.trim()))
                .map((c) => ({
                  title: c.article || c.title || 'JK Moddasi',
                  text: c.description!.trim(),
                }))
            : crimes
                .filter((c) => Boolean(c.description?.trim()))
                .map((c) => ({
                  title: c.article || c.title || 'JK Moddasi',
                  text: c.description!.trim(),
                }));

        const art168 = crimes.find((c) => (c.article || '').toLowerCase().startsWith('168'));
        const art169 = crimes.find((c) => (c.article || '').toLowerCase().startsWith('169'));
        const crimePresets: FilterMultiSelectPreset[] =
          art168 && art169
            ? [
                {
                  label: '168 + 169-modda (Firibgarlik + O‘g‘rilik)',
                  values: [art168.id, art169.id],
                },
              ]
            : [];

        return (
          <FilterMultiSelect
            key={filterId}
            label="JK Moddasi"
            labelRight={
              crimeGuideItems.length > 0 ? (
                <InfoTooltip items={crimeGuideItems} ariaLabel="JK moddalari haqida ma’lumot" />
              ) : null
            }
            placeholder="Barcha moddalar"
            options={crimes.map((c) => ({
              value: c.id,
              label:
                `${c.article || ''}${c.title && c.title !== c.article ? ` — ${c.title}` : ''}`.trim() ||
                '—',
              info: c.description,
            }))}
            selectedValues={selectedCrimeIds}
            presets={crimePresets}
            onChange={(nextIds) => {
              setCrimeId(nextIds.join(','));
              setPage(1);
            }}
          />
        );
      }
      case 'procedural_stage': {
        const selectedStages = splitCsvValues(proceduralStage);
        if (selectedStages.length > 1) {
          return (
            <FilterMultiSelect
              key={filterId}
              label="Protsessual holat"
              placeholder="Barcha holatlar"
              options={PROCEDURAL_STAGE_OPTIONS}
              selectedValues={selectedStages}
              onChange={(next) => {
                setProceduralStage(next.join(','));
                setPage(1);
              }}
            />
          );
        }
        return (
          <FilterSelect
            key={filterId}
            label="Protsessual holat"
            value={proceduralStage}
            onChange={(val) => {
              setProceduralStage(val);
              setPage(1);
            }}
          >
            <option value="">Barcha holatlar</option>
            <option value="SENT_TO_COURT">Sudga yuborildi</option>
            <option value="TERMINATED">Tugatilgan / Yarashuv</option>
            <option value="WANTED">Qidiruvda</option>
            <option value="IN_INVESTIGATION">Faol tergovda</option>
            <option value="SUSPENDED_UNKNOWN">To‘xtatilgan (noma’lum)</option>
          </FilterSelect>
        );
      }
      case 'crime_method': {
        const selectedMethods = splitCsvValues(crimeMethodId);
        if (selectedMethods.length > 1) {
          return (
            <FilterMultiSelect
              key={filterId}
              label="Kiber-jinoyat usuli"
              placeholder="Barcha usullar"
              options={crimeMethodColumnOptions}
              selectedValues={selectedMethods}
              onChange={(next) => {
                setCrimeMethodId(next.join(','));
                setPage(1);
              }}
            />
          );
        }
        const selectedMethod = crimeMethodId
          ? crimeMethods.find((m) => m.id === crimeMethodId)
          : null;
        const methodGuideItems = selectedMethod
          ? selectedMethod.description
            ? [{ title: selectedMethod.name, text: selectedMethod.description }]
            : []
          : crimeMethods
              .filter((m) => Boolean(m.description?.trim()))
              .map((m) => ({ title: m.name, text: m.description!.trim() }));

        return (
          <FilterSelect
            key={filterId}
            label="Kiber-jinoyat usuli"
            labelRight={
              methodGuideItems.length > 0 ? (
                <InfoTooltip
                  items={methodGuideItems}
                  ariaLabel="Kiber-jinoyat usullari haqida ma’lumot"
                />
              ) : null
            }
            value={crimeMethodId}
            onChange={(val) => {
              setCrimeMethodId(val);
              setPage(1);
            }}
          >
            <option value="">Barcha usullar</option>
            {crimeMethods.map((m) => (
              <option key={m.id} value={m.id} title={m.description || undefined}>
                {m.name}
              </option>
            ))}
          </FilterSelect>
        );
      }
      case 'platform': {
        const selectedPlatforms = splitCsvValues(platform);
        if (selectedPlatforms.length > 1) {
          return (
            <FilterMultiSelect
              key={filterId}
              label="Platforma"
              placeholder="Barcha platformalar"
              options={PLATFORM_COLUMN_OPTIONS}
              selectedValues={selectedPlatforms}
              onChange={(next) => {
                setPlatform(next.join(','));
                setPage(1);
              }}
            />
          );
        }
        return (
          <FilterSelect
            key={filterId}
            label="Platforma"
            value={platform}
            onChange={(val) => {
              setPlatform(val);
              setPage(1);
            }}
          >
            <option value="">Barcha platformalar</option>
            <option value="TELEGRAM">Telegram</option>
            <option value="BANK_APP">Bank / To‘lov</option>
            <option value="INSTAGRAM">Instagram</option>
            <option value="SMS_CALL">SMS / Qo‘ng‘iroq</option>
            <option value="GAME">O‘yin (PUBG)</option>
            <option value="OLX">OLX / Savdo</option>
            <option value="WEBSITE">Veb / Havola</option>
          </FilterSelect>
        );
      }
      case 'dq_warning':
        return (
          <FilterSelect
            key={filterId}
            label="Ma’lumot sifati"
            value={dqWarning}
            onChange={(val) => {
              setDqWarning(val as '' | 'true' | 'false');
              setPage(1);
            }}
          >
            <option value="">Barchasi</option>
            <option value="true">Ogohlantirishli (Copy-paste tekshiruvi)</option>
            <option value="false">Ogohlantirishsiz</option>
          </FilterSelect>
        );
      case 'link_state':
        return (
          <FilterSelect
            key={filterId}
            label="Ariza bog‘lanishi"
            value={linkState === 'all' ? '' : linkState}
            onChange={(val) => {
              setLinkState((val || 'all') as 'all' | 'linked' | 'unlinked');
              setPage(1);
            }}
          >
            <option value="">Barchasi</option>
            <option value="linked">Ariza biriktirilgan</option>
            <option value="unlinked">Biriktirilmagan</option>
          </FilterSelect>
        );
      case 'is_solved':
        return (
          <FilterSelect
            key={filterId}
            label="Aniqlangan (fosh etilgan)"
            value={isSolved}
            onChange={(val) => {
              setIsSolved(val as '' | 'true' | 'false');
              setPage(1);
            }}
          >
            <option value="">Barchasi</option>
            <option value="true">Aniqlangan</option>
            <option value="false">Aniqlanmagan</option>
          </FilterSelect>
        );
      case 'date_from':
        return (
          <FilterInput
            key={filterId}
            label="Qo‘zg‘atilgan (dan)"
            type="date"
            mono
            value={dateFrom}
            onChange={(val) => {
              setDateFrom(val);
              setPage(1);
            }}
          />
        );
      case 'date_to':
        return (
          <FilterInput
            key={filterId}
            label="Qo‘zg‘atilgan (gacha)"
            type="date"
            mono
            value={dateTo}
            onChange={(val) => {
              setDateTo(val);
              setPage(1);
            }}
          />
        );
      case 'committed_from':
        return (
          <FilterInput
            key={filterId}
            label="Sodir bo‘lgan (dan)"
            type="date"
            mono
            value={committedFrom}
            onChange={(val) => {
              setCommittedFrom(val);
              setPage(1);
            }}
          />
        );
      case 'committed_to':
        return (
          <FilterInput
            key={filterId}
            label="Sodir bo‘lgan (gacha)"
            type="date"
            mono
            value={committedTo}
            onChange={(val) => {
              setCommittedTo(val);
              setPage(1);
            }}
          />
        );
      case 'min_amount':
        return (
          <FilterInput
            key={filterId}
            label="Zarar (dan, so‘m)"
            type="number"
            mono
            placeholder="Masalan: 1000000"
            value={minAmount}
            onChange={(val) => {
              setMinAmount(val);
              setPage(1);
            }}
          />
        );
      case 'max_amount':
        return (
          <FilterInput
            key={filterId}
            label="Zarar (gacha, so‘m)"
            type="number"
            mono
            placeholder="Masalan: 12000000"
            value={maxAmount}
            onChange={(val) => {
              setMaxAmount(val);
              setPage(1);
            }}
          />
        );
      default:
        return null;
    }
  };

  const renderCell = (colId: string, item: CriminalCase) => {
    const appsCount = item.linked_applications_count ?? 0;
    const prevNumbers = item.previous_case_numbers || [];
    const article = formatCrimeArticle({
      article: item.crime?.article || item.crime_article_raw,
      part: item.crime_part,
      band: item.crime_band,
    });

    switch (colId) {
      case 'case_number':
        return (
          <TableCell key={colId} className="px-3 py-2.5 align-top whitespace-nowrap">
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-bold text-primary text-xs">
                {item.case_number || 'Raqamsiz'}
              </span>
              {item.has_data_quality_warning && (
                <span
                  title={item.data_quality_notes || 'Takroriy karta / ma’lumot sifati tekshiruvi'}
                  className="inline-flex items-center text-warning"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
            {item.external_stat_id && (
              <div className="font-mono text-[10px] text-muted-foreground">
                ID: {item.external_stat_id}
              </div>
            )}
            {prevNumbers.length > 0 && (
              <div
                className="mt-1 inline-flex items-center gap-1 rounded bg-warning/10 px-1.5 py-0.5 text-[10px] font-mono text-warning"
                title={`Avvalgi raqamlar: ${prevNumbers.map((p) => p.number).join(', ')}`}
              >
                <History className="h-2.5 w-2.5" />
                <span>eski: {prevNumbers[prevNumbers.length - 1].number}</span>
              </div>
            )}
          </TableCell>
        );

      case 'damage': {
        const dmg = formatCriminalCaseDamage(item.damage_amount, item.damage_currency);
        return (
          <TableCell key={colId} className="px-3 py-2.5 align-top whitespace-nowrap">
            {dmg ? (
              <span className="font-mono text-xs font-semibold text-foreground">{dmg}</span>
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            )}
          </TableCell>
        );
      }

      case 'method_platform': {
        const pLabel = item.platform ? PLATFORM_LABELS[item.platform] || item.platform : null;
        return (
          <TableCell key={colId} className="px-3 py-2.5 align-top max-w-[210px]">
            <div
              className="text-xs font-medium text-foreground truncate"
              title={item.crime_method?.name || ''}
            >
              {item.crime_method?.name || '—'}
            </div>
            {pLabel && (
              <Badge variant="outline" className="mt-0.5 text-[10px] px-1.5 py-0">
                {pLabel}
              </Badge>
            )}
          </TableCell>
        );
      }

      case 'victim':
        return (
          <TableCell key={colId} className="px-3 py-2.5 align-top max-w-[190px]">
            <div className="text-xs font-medium text-foreground truncate">
              {item.victim_full_name || '—'}
            </div>
            {item.victim_birth_date && (
              <div className="text-[10px] text-muted-foreground font-mono">
                {formatDate(item.victim_birth_date)}
              </div>
            )}
          </TableCell>
        );

      case 'crime': {
        const crimeInfo =
          item.crime?.description ||
          (item.crime?.id ? crimes.find((c) => c.id === item.crime?.id)?.description : null) ||
          null;
        return (
          <TableCell key={colId} className="px-3 py-2.5 align-top whitespace-nowrap">
            <div className="inline-flex items-center gap-1 font-semibold text-foreground text-xs">
              <span title={article.full || undefined}>{article.short || '—'}</span>
              {crimeInfo && (
                <InfoTooltip
                  size="xs"
                  title={article.full || item.crime?.article || ''}
                  text={crimeInfo}
                />
              )}
            </div>
            {item.crime_gravity && (
              <div className="text-[11px] text-muted-foreground">{item.crime_gravity}</div>
            )}
          </TableCell>
        );
      }

      case 'location':
        return (
          <TableCell key={colId} className="px-3 py-2.5 align-top">
            <div className="font-medium text-foreground text-xs whitespace-nowrap">
              {item.district?.name || '—'}
            </div>
            {item.neighborhood?.name && (
              <div className="text-[11px] text-muted-foreground truncate max-w-[190px]">
                {item.neighborhood.name}
              </div>
            )}
          </TableCell>
        );

      case 'initiated_at':
        return (
          <TableCell
            key={colId}
            className="px-3 py-2.5 align-top font-mono text-[11px] whitespace-nowrap"
          >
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
          <TableCell key={colId} className="px-3 py-2.5 align-top max-w-[240px]">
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
          <TableCell key={colId} className="px-3 py-2.5 align-top whitespace-nowrap">
            {appsCount > 0 ? (
              <Badge className="bg-success/15 text-success border-success/30 gap-1 font-semibold text-[11px]">
                <Link2 className="h-3 w-3" />
                <span>{appsCount} ta ariza</span>
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-warning/40 text-warning bg-warning/5 gap-1 text-[11px]"
              >
                <AlertCircle className="h-3 w-3" />
                <span>Biriktirilmagan</span>
              </Badge>
            )}
          </TableCell>
        );

      case 'status': {
        const stMeta = item.procedural_stage ? PROCEDURAL_STAGE_META[item.procedural_stage] : null;
        return (
          <TableCell key={colId} className="px-3 py-2.5 align-top whitespace-nowrap">
            <div className="flex flex-col gap-1">
              {stMeta ? (
                <Badge variant="outline" className={`w-fit gap-1 text-[10px] ${stMeta.badgeClass}`}>
                  {item.is_solved && <CheckCircle2 className="h-3 w-3" />}
                  <span>{stMeta.label}</span>
                </Badge>
              ) : item.is_solved ? (
                <Badge className="w-fit bg-info/15 text-info border-info/30 gap-1 text-[10px]">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Aniqlangan</span>
                </Badge>
              ) : (
                <Badge variant="secondary" className="w-fit text-[10px]">
                  Aniqlanmagan
                </Badge>
              )}
              {item.card_approval_status && (
                <span className="text-[10px] text-muted-foreground truncate max-w-[145px]">
                  {item.card_approval_status}
                </span>
              )}
            </div>
          </TableCell>
        );
      }

      case 'cyber_district':
        return (
          <TableCell
            key={colId}
            className="px-3 py-2.5 align-top text-xs text-muted-foreground whitespace-nowrap"
          >
            {item.cyber_district?.name || '—'}
          </TableCell>
        );

      case 'cards': {
        const cards = item.extracted_card_numbers || [];
        return (
          <TableCell
            key={colId}
            className="px-3 py-2.5 align-top font-mono text-[11px] whitespace-nowrap"
          >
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
          <TableCell key={colId} className="px-3 py-2.5 align-top max-w-[280px]">
            <p className="line-clamp-2 text-[11px] text-muted-foreground whitespace-normal">
              {item.fabula_preview ?? item.fabula ?? '—'}
            </p>
          </TableCell>
        );

      default:
        return <TableCell key={colId} />;
    }
  };

  return (
    <div className="w-full space-y-3">
      {/* 1. YAGONA YUQORI FILTR, USTUNLAR VA AMALLAR PANELI (Arizalar sahifasi bilan 1:1) */}
      <TableFilterPanel
        title="Qo‘zg‘atilgan jinoyatlarni aniq filtrlash"
        activeFiltersCount={activeFiltersCount}
        onClearAll={handleClearAllFilters}
        onRefresh={handleRefresh}
        isRefreshing={isFetching}
        gridClassName="grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
        rightExtraSlot={
          <div className="flex items-center gap-1.5">
            <TableFiltersManager
              orderedFilters={tableFilters.orderedFilters}
              visibleSet={tableFilters.visibleSet}
              isCustomized={tableFilters.isCustomized}
              onToggle={handleToggleFilterField}
              onMove={tableFilters.moveFilter}
              onReorder={tableFilters.reorderFilter}
              onShowAll={tableFilters.showAll}
              onReset={() => {
                tableFilters.resetDefaults();
                handleClearAllFilters();
              }}
            />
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
          </div>
        }
        rightAfterSlot={
          canWrite ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openImportDialogFor('CRIMINAL_CASES')}
                className="h-8 px-2.5 text-xs gap-1.5 border-success/40 text-success hover:bg-success/10 cursor-pointer font-medium"
                title="Qo‘zg‘atilgan jinoyatlar Excel (.xlsx) faylini navbat orqali bazaga yuklash"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Import</span>
              </Button>
              <Button
                type="button"
                size="sm"
                data-nav-to="/criminal-cases/create"
                onClick={() => navigate('/criminal-cases/create')}
                className="h-8 px-3 text-xs gap-1.5 shadow-sm shadow-primary/25 cursor-pointer font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Jinoyat Qo‘shish</span>
              </Button>
            </>
          ) : null
        }
        selectionSlot={
          <>
            <MineFilterToggle mine={mine} onChange={setMine} />
            <TableActionSelect
              selectedCount={selection.effectiveSelectedCount}
              singleLabel={
                selection.singleSelected
                  ? `ЖИ № ${selection.singleSelected.case_number || selection.singleSelected.external_stat_id || 'Raqamsiz'}`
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
                      action: () => navigate(`/criminal-cases/${single.id}`),
                    },
                    {
                      code: 'KeyB',
                      enabled: canWrite,
                      action: () => setLinkTargetCase(single),
                    },
                    {
                      code: 'F2',
                      enabled: canWrite,
                      action: () => navigate(`/criminal-cases/${single.id}/edit`),
                    },
                    {
                      code: 'KeyF',
                      enabled: canWrite && !bulkSolvedMutation.isPending,
                      action: () => {
                        const payload = { mode: 'ids' as const, ids: [single.id] };
                        if (single.is_solved) setSolvedRequest({ payload, solved: false });
                        else bulkSolvedMutation.mutate({ payload, solved: true });
                      },
                    },
                    {
                      code: 'Delete',
                      enabled: canWrite,
                      action: () => setIsBulkDeleteOpen(true),
                    },
                  );
                } else if (selection.effectiveSelectedCount > 0 && canWrite) {
                  list.push(
                    {
                      code: 'KeyF',
                      enabled: !bulkSolvedMutation.isPending,
                      action: () =>
                        setSolvedRequest({
                          payload: selection.getBulkPayload(currentFilters),
                          solved: true,
                        }),
                    },
                    {
                      code: 'KeyU',
                      enabled: !bulkSolvedMutation.isPending,
                      action: () =>
                        setSolvedRequest({
                          payload: selection.getBulkPayload(currentFilters),
                          solved: false,
                        }),
                    },
                    {
                      code: 'Delete',
                      action: () => setIsBulkDeleteOpen(true),
                    },
                  );
                }
                return list;
              })()}
            >
              {selection.singleSelected ? (
                <>
                  <DropdownMenuItem
                    data-nav-to={`/criminal-cases/${selection.singleSelected!.id}`}
                    onClick={() => navigate(`/criminal-cases/${selection.singleSelected!.id}`)}
                    className="gap-2 cursor-pointer text-xs py-2"
                  >
                    <Eye className="h-3.5 w-3.5 text-primary" />
                    <span>Kartochkani ko‘rish</span>
                    <TableShortcutKbd>Enter</TableShortcutKbd>
                  </DropdownMenuItem>

                  {canWrite && (
                    <>
                      <DropdownMenuItem
                        onClick={() => setLinkTargetCase(selection.singleSelected)}
                        className="gap-2 cursor-pointer text-xs py-2 font-semibold text-success"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>Ariza biriktirish...</span>
                        <TableShortcutKbd>B</TableShortcutKbd>
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        data-nav-to={`/criminal-cases/${selection.singleSelected!.id}/edit`}
                        onClick={() =>
                          navigate(`/criminal-cases/${selection.singleSelected!.id}/edit`)
                        }
                        className="gap-2 cursor-pointer text-xs py-2"
                      >
                        <Edit2 className="h-3.5 w-3.5 text-info" />
                        <span>Tahrirlash</span>
                        <TableShortcutKbd>F2</TableShortcutKbd>
                      </DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        disabled={bulkSolvedMutation.isPending}
                        onClick={() => {
                          const single = selection.singleSelected!;
                          const payload = { mode: 'ids' as const, ids: [single.id] };
                          if (single.is_solved) setSolvedRequest({ payload, solved: false });
                          else bulkSolvedMutation.mutate({ payload, solved: true });
                        }}
                        className="gap-2 cursor-pointer text-xs py-2"
                      >
                        {selection.singleSelected.is_solved ? (
                          <>
                            <ShieldOff className="h-3.5 w-3.5 text-warning" />
                            <span>Aniqlangandan qaytarish</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-3.5 w-3.5 text-info" />
                            <span>Aniqlangan qilish</span>
                          </>
                        )}
                        <TableShortcutKbd>F</TableShortcutKbd>
                      </DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        onClick={() => setIsBulkDeleteOpen(true)}
                        className="gap-2 cursor-pointer text-xs py-2 text-destructive focus:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Jinoyat ishini o‘chirish</span>
                        <TableShortcutKbd>Del</TableShortcutKbd>
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              ) : canWrite ? (
                <>
                  <DropdownMenuItem
                    disabled={bulkSolvedMutation.isPending}
                    onClick={() =>
                      setSolvedRequest({
                        payload: selection.getBulkPayload(currentFilters),
                        solved: true,
                      })
                    }
                    className="gap-2 cursor-pointer text-xs py-2 font-medium text-info"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      Aniqlangan qilish ({selection.effectiveSelectedCount.toLocaleString()} ta)
                    </span>
                    <TableShortcutKbd>F</TableShortcutKbd>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    disabled={bulkSolvedMutation.isPending}
                    onClick={() =>
                      setSolvedRequest({
                        payload: selection.getBulkPayload(currentFilters),
                        solved: false,
                      })
                    }
                    className="gap-2 cursor-pointer text-xs py-2"
                  >
                    <ShieldOff className="h-3.5 w-3.5 text-warning" />
                    <span>
                      Aniqlangandan qaytarish ({selection.effectiveSelectedCount.toLocaleString()}{' '}
                      ta)
                    </span>
                    <TableShortcutKbd>U</TableShortcutKbd>
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem
                    onClick={() => setIsBulkDeleteOpen(true)}
                    className="gap-2 cursor-pointer text-xs py-2 text-destructive focus:text-destructive font-semibold"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      Tanlanganlarni o‘chirish ({selection.effectiveSelectedCount.toLocaleString()}{' '}
                      ta)
                    </span>
                    <TableShortcutKbd>Del</TableShortcutKbd>
                  </DropdownMenuItem>
                </>
              ) : (
                <div className="px-2 py-2 text-[11px] text-muted-foreground">
                  Sizda faqat ko‘rish huquqi mavjud.
                </div>
              )}
            </TableActionSelect>
          </>
        }
      >
        {[
          ...tableFilters.visibleFilters,
          ...(minAmount && !tableFilters.visibleSet.has('min_amount')
            ? CRIMINAL_CASE_FILTERS.filter((f) => f.id === 'min_amount')
            : []),
          ...(maxAmount && !tableFilters.visibleSet.has('max_amount')
            ? CRIMINAL_CASE_FILTERS.filter((f) => f.id === 'max_amount')
            : []),
        ].map((f) => renderFilterField(f.id))}
      </TableFilterPanel>

      <MineFilterHint mine={mine} entity="CRIMINAL_CASE" />

      {/* 2. ALOHIDA AJRATILGAN JINOYATLAR JADVALI */}
      <Card className="py-0 gap-0 border-border/80 bg-card/60 backdrop-blur-sm overflow-hidden shadow-2xs">
        <TableSelectAllBanner
          pageCount={items.length}
          selectedCount={selection.effectiveSelectedCount}
          excludedCount={selection.excludedIds.length}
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
            <TableRow className="border-b border-border bg-muted/40">
              <TableHead className="w-[52px] h-10 px-2.5 text-center sticky left-0 z-10 bg-muted/95 backdrop-blur-xs">
                <div className="flex items-center justify-center">
                  <TableCheckbox
                    checked={selection.allSelected}
                    indeterminate={selection.someSelected}
                    onChange={selection.toggleAll}
                    ariaLabel="Barcha jinoyat ishlarini tanlash"
                  />
                </div>
              </TableHead>
              {tableColumns.visibleColumns.map((col) => {
                const renderColHeader = () => {
                  switch (col.id) {
                    case 'case_number': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'text',
                          id: 'search',
                          label: 'ЖИ raqami / Hisob ID',
                          value: search,
                          placeholder: 'ЖИ raqami, eski ID...',
                          mono: true,
                          onChange: (v) => {
                            setSearch(v);
                            setPage(1);
                          },
                        },
                        {
                          kind: 'select',
                          id: 'dq_warning',
                          label: 'Ma’lumot sifati',
                          value: dqWarning,
                          options: DQ_WARNING_OPTIONS,
                          allLabel: 'Barchasi',
                          onChange: (v) => {
                            setDqWarning(v as '' | 'true' | 'false');
                            setPage(1);
                          },
                        },
                      ];
                      return <TableColumnFilter label={col.label} controls={controls} />;
                    }
                    case 'crime': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'multi-select',
                          id: 'crime',
                          label: 'JK Moddasi',
                          values: splitCsvValues(crimeId),
                          options: crimeColumnOptions,
                          presets: crimeColumnPresets,
                          searchPlaceholder: 'Moddani qidirish...',
                          onChange: (vals) => {
                            setCrimeId(vals.join(','));
                            setPage(1);
                          },
                        },
                        {
                          kind: 'multi-select',
                          id: 'crime_part',
                          label: 'Qism',
                          values: splitCsvValues(crimePart),
                          options: CRIME_PART_OPTIONS,
                          searchPlaceholder: 'Qismni qidirish...',
                          onChange: (vals) => {
                            setCrimePart(vals.join(','));
                            setPage(1);
                          },
                        },
                        {
                          kind: 'multi-select',
                          id: 'crime_band',
                          label: 'Band',
                          values: splitCsvValues(crimeBand),
                          options: CRIME_BAND_OPTIONS,
                          searchPlaceholder: 'Bandni qidirish...',
                          onChange: (vals) => {
                            setCrimeBand(vals.join(','));
                            setPage(1);
                          },
                        },
                      ];
                      return <TableColumnFilter label={col.label} controls={controls} />;
                    }
                    case 'damage': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'number-range',
                          id: 'damage',
                          label: 'Zarar summasi',
                          min: minAmount,
                          max: maxAmount,
                          unit: 'UZS',
                          presets: DAMAGE_AMOUNT_PRESETS,
                          onMinChange: (v) => {
                            setMinAmount(v);
                            setPage(1);
                          },
                          onMaxChange: (v) => {
                            setMaxAmount(v);
                            setPage(1);
                          },
                        },
                      ];
                      return (
                        <TableColumnFilter
                          label={col.label}
                          controls={controls}
                          sort={{
                            field: 'damage',
                            kind: 'number',
                            current: sortState,
                            onChange: handleSortChange,
                          }}
                        />
                      );
                    }
                    case 'method_platform': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'multi-select',
                          id: 'crime_method',
                          label: 'Usul',
                          values: splitCsvValues(crimeMethodId),
                          options: crimeMethodColumnOptions,
                          searchPlaceholder: 'Usulni qidirish...',
                          onChange: (vals) => {
                            setCrimeMethodId(vals.join(','));
                            setPage(1);
                          },
                        },
                        {
                          kind: 'multi-select',
                          id: 'platform',
                          label: 'Platforma',
                          values: splitCsvValues(platform),
                          options: PLATFORM_COLUMN_OPTIONS,
                          onChange: (vals) => {
                            setPlatform(vals.join(','));
                            setPage(1);
                          },
                        },
                      ];
                      return <TableColumnFilter label={col.label} controls={controls} />;
                    }
                    case 'location':
                    case 'cyber_district': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'multi-select',
                          id: 'district',
                          label: 'Tuman / Shahar',
                          values: splitCsvValues(districtId),
                          options: districtColumnOptions,
                          searchPlaceholder: 'Tumanni qidirish...',
                          onChange: (vals) => {
                            setDistrictId(vals.join(','));
                            setPage(1);
                          },
                        },
                      ];
                      return <TableColumnFilter label={col.label} controls={controls} />;
                    }
                    case 'initiated_at': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'date-range',
                          id: 'initiated_at',
                          label: 'Qo‘zg‘atilgan sana',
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
                          kind: 'date-range',
                          id: 'committed_at',
                          label: 'Sodir bo‘lgan sana',
                          from: committedFrom,
                          to: committedTo,
                          onFromChange: (v) => {
                            setCommittedFrom(v);
                            setPage(1);
                          },
                          onToChange: (v) => {
                            setCommittedTo(v);
                            setPage(1);
                          },
                        },
                      ];
                      return (
                        <TableColumnFilter
                          label={col.label}
                          controls={controls}
                          sort={{
                            field: 'initiated_at',
                            kind: 'date',
                            current: sortState,
                            onChange: handleSortChange,
                          }}
                        />
                      );
                    }
                    case 'investigator':
                    case 'victim':
                    case 'cards':
                    case 'fabula': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'text',
                          id: 'search',
                          label: col.label,
                          value: search,
                          placeholder: 'Qidirish...',
                          mono: col.id === 'cards',
                          onChange: (v) => {
                            setSearch(v);
                            setPage(1);
                          },
                        },
                      ];
                      return <TableColumnFilter label={col.label} controls={controls} />;
                    }
                    case 'applications': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'select',
                          id: 'link_state',
                          label: 'Ariza bog‘lanishi',
                          value: linkState === 'all' ? '' : linkState,
                          options: LINK_STATE_OPTIONS,
                          allLabel: 'Barchasi',
                          onChange: (v) => {
                            setLinkState((v || 'all') as 'all' | 'linked' | 'unlinked');
                            setPage(1);
                          },
                        },
                      ];
                      return (
                        <TableColumnFilter label={col.label} controls={controls} align="end" />
                      );
                    }
                    case 'status': {
                      const controls: ColumnFilterControl[] = [
                        {
                          kind: 'multi-select',
                          id: 'procedural_stage',
                          label: 'Protsessual holat',
                          values: splitCsvValues(proceduralStage),
                          options: PROCEDURAL_STAGE_OPTIONS,
                          onChange: (vals) => {
                            setProceduralStage(vals.join(','));
                            setPage(1);
                          },
                        },
                        {
                          kind: 'select',
                          id: 'is_solved',
                          label: 'Aniqlangan (fosh etilgan)',
                          value: isSolved,
                          options: SOLVED_COLUMN_OPTIONS,
                          allLabel: 'Barchasi',
                          onChange: (v) => {
                            setIsSolved(v as '' | 'true' | 'false');
                            setPage(1);
                          },
                        },
                      ];
                      return (
                        <TableColumnFilter label={col.label} controls={controls} align="end" />
                      );
                    }
                    default:
                      return col.label;
                  }
                };
                return (
                  <TableHead key={col.id} className="h-10 px-3 text-[11px] whitespace-nowrap">
                    {renderColHeader()}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>

          <TableBody className="divide-y divide-border">
            {isLoading ? (
              <TableRowsSkeleton rows={8} columns={tableColumns.visibleColumns.length + 1} />
            ) : items.length > 0 ? (
              items.map((item) => {
                const selected = selection.isSelected(item.id);
                return (
                  <TableRow
                    key={item.id}
                    data-nav-to={`/criminal-cases/${item.id}`}
                    className={cn(
                      'group cursor-pointer transition-colors border-b border-border',
                      selected ? 'bg-primary/[0.08] hover:bg-primary/[0.12]' : 'hover:bg-muted/40',
                    )}
                    title="Bosish — tanlash/bekor qilish, tez ikki marta — ochish"
                    onClick={() => selection.toggleOne(item.id)}
                    onDoubleClick={(e) => {
                      if ((e.target as HTMLElement).closest('[data-nav-stop="true"]')) return;
                      window.getSelection()?.removeAllRanges();
                      navigate(`/criminal-cases/${item.id}`);
                    }}
                  >
                    <TableCell
                      data-nav-stop="true"
                      className={cn(
                        'w-[52px] px-2.5 text-center sticky left-0 z-10 transition-colors',
                        selected ? 'bg-primary/[0.08]' : 'bg-card group-hover:bg-muted',
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        selection.toggleOne(item.id);
                      }}
                    >
                      <div className="flex items-center justify-center">
                        <TableCheckbox
                          checked={selected}
                          onChange={() => selection.toggleOne(item.id)}
                          ariaLabel={`ЖИ № ${item.case_number || item.external_stat_id || item.id} ni tanlash`}
                        />
                      </div>
                    </TableCell>
                    {tableColumns.visibleColumns.map((col) => renderCell(col.id, item))}
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={tableColumns.visibleColumns.length + 1}
                  className="text-center py-10 text-muted-foreground"
                >
                  Hech qanday qo‘zg‘atilgan jinoyat ishi topilmadi
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        <PaginationBar
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          limit={limit}
          hasNextPage={hasNextPage}
          hasPreviousPage={meta.hasPreviousPage ?? meta.page > 1}
          onPageChange={(p) => setPage(p)}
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
      </Card>

      {/* O'NG TOMONDAN SLIDE-OVER OCHILADIGAN STATISTIKA SHEET (Arizalar kabi) */}
      <CriminalCasesStatsPanel
        isOpen={statsSheet.isOpen}
        onOpen={statsSheet.open}
        onClose={statsSheet.close}
        dateFromFilter={dateFrom}
        dateToFilter={dateTo}
        filteredTotal={meta.total}
        hasActiveTableFilters={activeFiltersCount > 0}
        activeDistrictId={districtId}
        onSelectDistrict={(dId) => {
          setDistrictId(dId);
          setPage(1);
        }}
        activeCrimeId={crimeId}
        onSelectCrime={(cId) => {
          setCrimeId(cId);
          setPage(1);
        }}
        activeLinkState={linkState}
        onSelectLinkState={(st) => {
          setLinkState(st);
          setPage(1);
        }}
        activeSolvedFilter={isSolved}
        onSelectSolved={(val) => {
          setIsSolved(val);
          setPage(1);
        }}
        activeStageFilter={proceduralStage}
        onSelectStage={(st) => {
          setProceduralStage(st);
          setPage(1);
        }}
        activeCrimeMethodId={crimeMethodId}
        onSelectCrimeMethod={(mId) => {
          setCrimeMethodId(mId);
          setPage(1);
        }}
        activePlatform={platform}
        onSelectPlatform={(p) => {
          setPlatform(p);
          setPage(1);
        }}
        activeDqWarning={dqWarning}
        onSelectDqWarning={(val) => {
          setDqWarning(val);
          setPage(1);
        }}
      />

      {/* JADVALDAN TO'G'RIDAN-TO'G'RI ARIZA BIRIKTIRISH DIALOGI */}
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

      <CaseSolvedDialog
        open={solvedRequest !== null}
        solved={solvedRequest?.solved}
        onOpenChange={(open) => {
          if (!open) setSolvedRequest(null);
        }}
        count={
          solvedRequest?.payload.mode === 'ids'
            ? solvedRequest.payload.ids.length
            : selection.effectiveSelectedCount
        }
        isLoading={bulkSolvedMutation.isPending}
        onConfirm={() => {
          if (solvedRequest) bulkSolvedMutation.mutate(solvedRequest);
        }}
      />

      {/* O'CHIRISHNI TASDIQLASH (Arizalar bilan bir xil ConfirmDialog) */}
      <ConfirmDialog
        open={isBulkDeleteOpen}
        onOpenChange={setIsBulkDeleteOpen}
        title={
          selection.effectiveSelectedCount === 1
            ? 'Jinoyat ishini o‘chirish'
            : `${selection.effectiveSelectedCount.toLocaleString()} ta jinoyat ishini o‘chirish`
        }
        description={
          selection.singleSelected ? (
            <>
              <strong>
                ЖИ №{' '}
                {selection.singleSelected.case_number || selection.singleSelected.external_stat_id}
              </strong>{' '}
              yozuvini o‘chirmoqchimisiz? Unga bog‘langan arizalar o‘chmaydi, faqat bog‘lanish
              uziladi.
            </>
          ) : (
            <>
              Tanlangan <strong>{selection.effectiveSelectedCount.toLocaleString()} ta</strong>{' '}
              jinoyat ishini o‘chirmoqchimisiz? Ularga bog‘langan arizalar o‘chmaydi, faqat
              bog‘lanish uziladi.
            </>
          )
        }
        confirmText="Ha, o‘chirish"
        variant="destructive"
        isLoading={bulkDeleteMutation.isPending}
        requireConfirmText={
          selection.selectionScope === 'all_filtered' || selection.effectiveSelectedCount >= 50
            ? String(selection.effectiveSelectedCount)
            : undefined
        }
        onConfirm={() => bulkDeleteMutation.mutate(selection.getBulkPayload(currentFilters))}
      />
    </div>
  );
}
