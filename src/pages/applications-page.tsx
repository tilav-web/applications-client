import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreditCard,
  Download,
  Edit2,
  Eye,
  FileSpreadsheet,
  FileText,
  Hash,
  Layers,
  Link2,
  Loader2,
  Palette,
  Phone,
  Plus,
  RefreshCcw,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { ApplicationsStatsPanel } from '@/components/applications/applications-stats-panel';
import {
  buildRowColorOptions,
  formatRowColorTooltip,
  getRowColorMeta,
} from '@/components/applications/row-color-config';
import {
  RowColorFloatingMenu,
  RowColorSwatchRow,
} from '@/components/applications/row-color-picker';
import { SlaBadge } from '@/components/applications/sla-components';
import { MineFilterHint, MineFilterToggle } from '@/components/responsibilities/mine-filter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DistrictSearchSelect } from '@/components/ui/district-search-select';
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { InfoTooltip } from '@/components/ui/info-tooltip';
import { TableRowsSkeleton } from '@/components/ui/page-skeletons';
import { useStatsSheetState } from '@/components/ui/page-stats-sheet';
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
import {
  patchApplicationsCacheItems,
  useApplicationsRealtime,
} from '@/hooks/use-applications-realtime';
import { useDebounce } from '@/hooks/use-debounce';
import { useInfiniteTableData } from '@/hooks/use-infinite-table';
import { useMineFilter } from '@/hooks/use-mine-filter';
import { usePermissions } from '@/hooks/use-permissions';
import { useAgentPageController } from '@/lib/agent/page-registry';
import {
  applicationsApi,
  awarenessStatusesApi,
  crimesApi,
  documentsApi,
  externalSystemsApi,
  rowColorsApi,
} from '@/lib/api';
import { invalidateApplicationAggregateQueries } from '@/lib/application-cache';
import { formatDateDMY } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { formatCardNumberDisplay, formatPhoneDisplay } from '@/lib/formatters';
import { parseQualityIssue, QUALITY_ISSUE_OPTIONS } from '@/lib/quality-issue';
import { queryKeys } from '@/lib/query-keys';
import {
  applicationStatusesSelectQueryOptions,
  crimeMethodsActiveQueryOptions,
  districtsSelectQueryOptions,
} from '@/lib/reference-queries';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store';
import { useImportJobsStore } from '@/store/use-import-jobs-store';
import type {
  Application,
  ApplicationRowColor,
  ApplicationStatus,
  ApplicationStatusItem,
  Crime,
} from '@/types/models';

const EMPTY_CRIMES: Crime[] = [];

const BulkStatusDialog = lazy(() =>
  import('@/components/applications/bulk-status-dialog').then((m) => ({
    default: m.BulkStatusDialog,
  })),
);
const BulkTemplateGeneratorModal = lazy(() =>
  import('@/components/documents/bulk-template-generator-modal').then((m) => ({
    default: m.BulkTemplateGeneratorModal,
  })),
);
const CreateWordDialog = lazy(() =>
  import('@/components/documents/create-word-dialog').then((m) => ({
    default: m.CreateWordDialog,
  })),
);
const DocumentEditorModal = lazy(() =>
  import('@/components/documents/document-editor-modal').then((m) => ({
    default: m.DocumentEditorModal,
  })),
);
const TemplateGeneratorModal = lazy(() =>
  import('@/components/documents/template-generator-modal').then((m) => ({
    default: m.TemplateGeneratorModal,
  })),
);

const APPLICATION_TABLE_COLUMNS: readonly TableColumnDef[] = [
  { id: 'district_crime', label: 'Hudud & Jinoyat Turi', defaultVisible: true },
  { id: 'application_number', label: 'Ariza Raqami', defaultVisible: true },
  { id: 'loss_amount', label: 'Zarar Summasi', defaultVisible: true },
  { id: 'status', label: 'Holati', defaultVisible: true },
  { id: 'citizen', label: 'Asosiy Arizachi', defaultVisible: true },
  { id: 'relations', label: 'Bog‘liqliklar', defaultVisible: true },
  { id: 'date', label: 'Sana', defaultVisible: true },
  { id: 'description', label: 'Fabula', defaultVisible: false },
  { id: 'citizen_phone', label: 'Telefon Raqami', defaultVisible: false },
  { id: 'citizen_address', label: 'Yashash Manzili / Mahalla', defaultVisible: false },
  { id: 'cards', label: 'Plastik Kartalar', defaultVisible: false },
  { id: 'crime_method', label: 'Jinoyat Usuli', defaultVisible: false },
  { id: 'source', label: 'Murojaat Manbasi', defaultVisible: false },
  { id: 'decision', label: 'Qaror Raqami', defaultVisible: false },
  { id: 'awareness', label: 'Targ‘ibot Holati', defaultVisible: false },
  { id: 'officer_notes', label: 'Xodim Qaydi', defaultVisible: false },
  { id: 'created_by', label: 'Kiritgan Hodim', defaultVisible: false },
] as const;

const APPLICATION_TABLE_FILTERS: readonly TableFilterDef[] = [
  { id: 'application_number', label: 'Ariza raqami (№)', defaultVisible: true },
  { id: 'district', label: 'Hudud (Tuman)', defaultVisible: true },
  { id: 'citizen_name', label: 'Arizachi F.I.SH', defaultVisible: true },
  { id: 'card_number', label: 'Karta raqami (aniq karta)', defaultVisible: true },
  { id: 'phone_number', label: 'Telefon raqami (aniq raqam)', defaultVisible: true },
  { id: 'crime', label: 'Jinoyat turi', defaultVisible: true },
  { id: 'crime_method', label: 'Jinoyat usuli', defaultVisible: true },
  { id: 'status', label: 'Holati (Status)', defaultVisible: false },
  { id: 'description', label: 'Tafsilot / Xodim qaydi', defaultVisible: false },
  { id: 'relations', label: 'Bog‘liqliklar (Firibgar)', defaultVisible: false },
  { id: 'repeat_type', label: 'Takroriylik', defaultVisible: false },
  { id: 'awareness_status', label: 'Targ‘ibot holati', defaultVisible: false },
  {
    id: 'external_system',
    label: 'Tashqi tizim',
    hint: 'Juft: Tashqi tizim + Kiritilganligi',
    defaultVisible: false,
  },
  { id: 'row_color', label: 'Qator rangi', defaultVisible: false },
  {
    id: 'date_range',
    label: 'Sana oralig‘i',
    hint: 'Juft: Sanadan + Sanagacha',
    defaultVisible: false,
  },
  { id: 'sla', label: 'Protsessual muddat (SLA)', defaultVisible: false },
  {
    id: 'amount_range',
    label: 'Zarar summasi oralig‘i',
    hint: 'Juft: Zarar (dan) + Zarar (gacha)',
    defaultVisible: false,
  },
  { id: 'informed', label: 'Targ‘ibot holati', defaultVisible: false },
  { id: 'quality_issue', label: 'Kamchiligi bor', defaultVisible: false },
] as const;

const LOSS_AMOUNT_PRESETS: NumberRangePreset[] = [
  { label: '1 mln+', min: '1000000' },
  { label: '5 mln+', min: '5000000' },
  { label: '10 mln+', min: '10000000' },
  { label: '50 mln+', min: '50000000' },
  { label: '100 mln+', min: '100000000' },
];

const RELATIONS_COLUMN_OPTIONS: ColumnFilterOption[] = [
  { value: 'with_relations', label: 'Firibgar bog‘liqligi borlar' },
  { value: 'fraud_card', label: 'Dropper / Firibgar kartasi takrorlangan' },
  { value: 'fraud_clue', label: 'Telefon / Telegram / Kripto izi takrorlangan' },
  { value: 'cross_role', label: 'Rol to‘qnashuvi (Jabrlanuvchi ↔ Firibgar)' },
];

const REPEAT_TYPE_COLUMN_OPTIONS: ColumnFilterOption[] = [
  { value: 'PRIMARY', label: 'Birlamchi' },
  { value: 'REPEAT', label: 'Takroriy' },
  { value: 'DUPLICATE', label: 'Dublikat' },
  { value: 'SUPPLEMENTAL', label: 'Qo‘shimcha' },
];

const SLA_COLUMN_OPTIONS: ColumnFilterOption[] = [
  { value: 'overdue', label: 'Muddati o‘tganlar' },
  { value: 'due_24h', label: '24 soat qolganlar' },
  { value: 'due_72h', label: '3 kun qolganlar' },
  { value: 'active', label: 'Tekshiruvda (10 kun)' },
  { value: 'extended', label: 'Uzaytirilgan (1 oy)' },
];

const INFORMED_COLUMN_OPTIONS: ColumnFilterOption[] = [
  { value: 'true', label: 'Targ‘ibot qilingan' },
  { value: 'false', label: 'Targ‘ibot qilinmagan' },
];

const EXTERNAL_SYSTEM_STATUS_OPTIONS: ColumnFilterOption[] = [
  { value: 'not_entered', label: 'Kiritilmagan' },
  { value: 'entered', label: 'Kiritilgan' },
];

function splitCsvFilter(raw: string): string[] {
  return raw
    ? raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
}

const APPLICATION_FILTER_LEGACY_ID_MAP: Record<string, string> = {
  date_from: 'date_range',
  date_to: 'date_range',
  min_amount: 'amount_range',
  max_amount: 'amount_range',
};

export function ApplicationsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { canWrite } = usePermissions();
  const tableColumns = useTableColumns('applications', APPLICATION_TABLE_COLUMNS);
  const tableFilters = useTableFilters('applications', APPLICATION_TABLE_FILTERS, {
    legacyIdMap: APPLICATION_FILTER_LEGACY_ID_MAP,
  });
  const statsSheet = useStatsSheetState('uvd_applications_stats_panel_open', false);
  const currentUser = useAuthStore((s) => s.user);
  const currentActorName =
    [currentUser?.profile?.last_name, currentUser?.profile?.first_name]
      .filter(Boolean)
      .join(' ')
      .trim() ||
    currentUser?.username ||
    null;

  const [slaFilter, setSlaFilter] = useState<string>(() => searchParams.get('sla_filter') || '');
  const [qualityIssueFilter, setQualityIssueFilter] = useState<string>(() =>
    parseQualityIssue(searchParams.get('quality_issue')),
  );

  // Alohida aniq maydonlar bo'yicha filtrlar (AND mantiqida birgalikda ishlaydi)
  const [districtFilter, setDistrictFilter] = useState<string>(
    () => searchParams.get('district_id') || '',
  );
  // Default: jinoyat turi filtri bo'sh (barcha turlar); "Firibgarlik + O'g'rilik" faqat tezkor preset
  const [crimeFilter, setCrimeFilterOverride] = useState<string>(
    () => searchParams.get('crime_id') || '',
  );

  // Crimes Query (Jinoyat turlari filtri va "Firibgarlik + O'g'rilik" preseti uchun)
  const { data: crimesData } = useQuery({
    queryKey: ['crimes-autocomplete'],
    queryFn: () => crimesApi.getAll({ limit: 100 }),
    staleTime: 5 * 60_000,
  });
  const allCrimes = crimesData?.items ?? EMPTY_CRIMES;

  const crimePresets = useMemo(() => {
    const normCrimeLabel = (s?: string | null) =>
      (s || '')
        .toLowerCase()
        .replace(/[‘’'`ʻʼ]/g, "'")
        .trim();
    const firibgarlikCrime = allCrimes.find((c) =>
      normCrimeLabel(c.article || c.title).includes('firibgar'),
    );
    const ogrilikCrime = allCrimes.find((c) => {
      const n = normCrimeLabel(c.article || c.title);
      return n.includes("o'g'rilik") || n.includes("o'g'irlik");
    });
    if (firibgarlikCrime && ogrilikCrime) {
      return [
        {
          label: 'Firibgarlik + O‘g‘rilik',
          values: [firibgarlikCrime.id, ogrilikCrime.id],
        },
      ] as FilterMultiSelectPreset[];
    }
    return [] as FilterMultiSelectPreset[];
  }, [allCrimes]);
  const [crimeMethodFilter, setCrimeMethodFilter] = useState<string>(
    () => searchParams.get('crime_method_id') || '',
  );
  const [appNumberFilter, setAppNumberFilter] = useState<string>('');
  const debouncedAppNumber = useDebounce(appNumberFilter, 300);
  const [citizenNameFilter, setCitizenNameFilter] = useState<string>('');
  const debouncedCitizenName = useDebounce(citizenNameFilter, 300);
  const [cardNumberFilter, setCardNumberFilter] = useState<string>('');
  const debouncedCardNumber = useDebounce(cardNumberFilter, 300);
  const [phoneNumberFilter, setPhoneNumberFilter] = useState<string>('');
  const debouncedPhoneNumber = useDebounce(phoneNumberFilter, 300);
  const [descFilter, setDescFilter] = useState<string>('');
  const debouncedDesc = useDebounce(descFilter, 300);
  const [statusFilter, setStatusFilter] = useState<string>(
    () => searchParams.get('status_id') || searchParams.get('status') || '',
  );
  const [relationsFilter, setRelationsFilter] = useState<string>(
    () => searchParams.get('relations_filter') || '',
  );
  const [repeatTypeFilter, setRepeatTypeFilter] = useState<string>(
    () => searchParams.get('repeat_type') || '',
  );
  const [awarenessStatusFilter, setAwarenessStatusFilter] = useState<string>('');
  const [externalSystemFilter, setExternalSystemFilter] = useState<string>('');
  const [externalSystemStatusFilter, setExternalSystemStatusFilter] = useState<
    'not_entered' | 'entered'
  >('not_entered');
  const [rowColorFilter, setRowColorFilter] = useState<string>('');
  const [hasCriminalCaseFilter, setHasCriminalCaseFilter] = useState<string>(
    () => searchParams.get('has_criminal_case') || '',
  );
  const [informedFilter, setInformedFilter] = useState<string>(
    () => searchParams.get('informed') || '',
  );
  const [dateFromFilter, setDateFromFilter] = useState<string>(
    () => searchParams.get('date_from') || '',
  );
  const [dateToFilter, setDateToFilter] = useState<string>(() => searchParams.get('date_to') || '');
  const [minAmountFilter, setMinAmountFilter] = useState<string>(
    () => searchParams.get('min_amount') || '',
  );
  const debouncedMinAmount = useDebounce(minAmountFilter, 350);
  const [maxAmountFilter, setMaxAmountFilter] = useState<string>(
    () => searchParams.get('max_amount') || '',
  );
  const debouncedMaxAmount = useDebounce(maxAmountFilter, 350);
  const [sortState, setSortState] = useState<ColumnSortState | null>(null);

  const changeQualityIssue = (v: string) => {
    setQualityIssueFilter(v);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (v) next.set('quality_issue', v);
    else next.delete('quality_issue');
    setSearchParams(next, { replace: true });
  };

  const parseAmountParam = (val: string): number | undefined => {
    const clean = val.replace(/\D/g, '');
    if (!clean) return undefined;
    const num = Number(clean);
    return Number.isFinite(num) ? num : undefined;
  };

  const getApplicationTotalLoss = (
    app: Application,
  ): { total: number; currency: string; nonCardCount: number; nonCardTotal: number } => {
    const seen = new Set<string>();
    let total = 0;
    let currency = 'UZS';
    let nonCardCount = 0;
    let nonCardTotal = 0;
    if (app.transfer) {
      if (app.transfer.id) seen.add(app.transfer.id);
      total += Number(app.transfer.amount || 0);
      if (app.transfer.currency) currency = app.transfer.currency;
    }
    if (Array.isArray(app.custom_fields)) {
      for (const cf of app.custom_fields) {
        if (cf.transfer && (!cf.transfer.id || !seen.has(cf.transfer.id))) {
          if (cf.transfer.id) seen.add(cf.transfer.id);
          total += Number(cf.transfer.amount || 0);
          if (cf.transfer.currency) currency = cf.transfer.currency;
        }
      }
    }
    if (Array.isArray(app.damages)) {
      for (const dmg of app.damages) {
        const amt = Number(dmg.amount || 0);
        if (amt > 0) {
          nonCardCount++;
          nonCardTotal += amt;
          total += amt;
          if (dmg.currency && currency === 'UZS') currency = dmg.currency;
        }
      }
    }
    return { total, currency, nonCardCount, nonCardTotal };
  };

  const [page, setPage] = useState(1);
  const { mine, setMine, mineParam } = useMineFilter(setPage);
  const [limit, setLimit] = useState(25);
  const [isExporting, setIsExporting] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const openImportDialogFor = useImportJobsStore((s) => s.openDialogFor);

  const handleDownloadImportTemplate = async () => {
    try {
      setIsDownloadingTemplate(true);
      const blob = await applicationsApi.downloadImportTemplate();
      const url = window.URL.createObjectURL(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      const today = new Date().toISOString().slice(0, 10);
      a.download = `Arizalar_Import_Shabloni_${today}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Excel import shabloni yuklab olindi');
    } catch (err) {
      toast.error('Shablonni yuklab olishda xatolik', {
        description: getErrorMessage(err),
      });
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      toast.info('Excel hisoboti shakllantirilmoqda, iltimos kuting...');
      const blob = await applicationsApi.exportExcel({
        district_id: districtFilter || undefined,
        crime_id: crimeFilter || undefined,
        crime_method_id: crimeMethodFilter || undefined,
        application_number: debouncedAppNumber.trim() || undefined,
        citizen_name: debouncedCitizenName.trim() || undefined,
        card_number: debouncedCardNumber.trim() || undefined,
        phone_number: debouncedPhoneNumber.trim() || undefined,
        description: debouncedDesc.trim() || undefined,
        status_id: statusFilter || undefined,
        relations_filter: relationsFilter || undefined,
        repeat_type: repeatTypeFilter || undefined,
        awareness_status_id: awarenessStatusFilter || undefined,
        external_system_id: externalSystemFilter || undefined,
        external_system_status: externalSystemFilter ? externalSystemStatusFilter : undefined,
        row_color: rowColorFilter || undefined,
        informed: informedFilter || undefined,
        quality_issue: qualityIssueFilter || undefined,
        sla_filter: slaFilter || undefined,
        has_criminal_case: hasCriminalCaseFilter || undefined,
        mine: mineParam,
        date_from: dateFromFilter || undefined,
        date_to: dateToFilter || undefined,
        min_amount: parseAmountParam(debouncedMinAmount),
        max_amount: parseAmountParam(debouncedMaxAmount),
        sort_by: sortState?.by || undefined,
        sort_order: sortState?.order || undefined,
      });

      const url = window.URL.createObjectURL(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      const today = new Date().toISOString().slice(0, 10);
      a.download = `Arizalar_Hisoboti_${today}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Excel hisoboti muvaffaqiyatli yuklab olindi');
    } catch (err) {
      toast.error(`Excel faylini yuklab olishda xatolik: ${getErrorMessage(err)}`);
    } finally {
      setIsExporting(false);
    }
  };

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [isBulkStatusOpen, setIsBulkStatusOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [colorMenu, setColorMenu] = useState<{
    app: Application;
    x: number;
    y: number;
  } | null>(null);

  const { recentlyUpdatedIds } = useApplicationsRealtime({
    activeRowColorFilter: rowColorFilter,
  });

  // ONLYOFFICE modal boshqaruvi
  const [selectedAppForWord, setSelectedAppForWord] = useState<Application | null>(null);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);

  // Word hujjatini yangi yaratishda nomini so'rash modal holati
  const [createWordForApp, setCreateWordForApp] = useState<Application | null>(null);
  const [isCreatingWord, setIsCreatingWord] = useState(false);
  const [templateGenForApp, setTemplateGenForApp] = useState<Application | null>(null);
  const [bulkDocxModal, setBulkDocxModal] = useState<{
    isOpen: boolean;
    mode: 'ids' | 'filter';
  }>({ isOpen: false, mode: 'ids' });

  const handleConfirmCreateWord = async (title: string) => {
    if (!createWordForApp) return;
    try {
      setIsCreatingWord(true);
      const newDoc = await documentsApi.createBlank(createWordForApp.id, title);
      toast.success('Yangi Word hujjati biriktirildi');
      await queryClient.invalidateQueries({ queryKey: ['applications'] });
      const targetApp = createWordForApp;
      setCreateWordForApp(null);
      setSelectedAppForWord(targetApp);
      setActiveDocId(newDoc.id);
    } catch (err) {
      toast.error(`Word hujjatini yaratishda xatolik: ${getErrorMessage(err)}`);
    } finally {
      setIsCreatingWord(false);
    }
  };

  // Statuses Query
  const { data: statusesData } = useQuery(applicationStatusesSelectQueryOptions());
  const allApplicationStatuses = statusesData?.items || [];

  // Districts Query (Tumanlar filtri uchun)
  const { data: districtsData } = useQuery(districtsSelectQueryOptions());
  const allDistricts = districtsData?.items || [];

  // Crime Methods Query (Jinoyat usullari filtri uchun)
  const { data: crimeMethodsData } = useQuery({
    ...crimeMethodsActiveQueryOptions(crimeFilter || null),
  });
  const allCrimeMethods = crimeMethodsData || [];

  // Awareness Statuses Query (Targ'ibot holati filtri uchun)
  const { data: awarenessStatusesData } = useQuery({
    queryKey: ['awareness-statuses-active'],
    queryFn: () => awarenessStatusesApi.getAll(),
    staleTime: 5 * 60_000,
  });
  const allAwarenessStatuses = awarenessStatusesData || [];

  // External Systems Query (Tashqi tizimlar filtri uchun: CardBlock, E-Elektron, ...)
  const { data: externalSystemsData } = useQuery({
    queryKey: ['external-systems-active'],
    queryFn: () => externalSystemsApi.getAll(),
    staleTime: 5 * 60_000,
  });
  const allExternalSystems = externalSystemsData || [];

  // Ariza qator ranglari (barcha ranglar: eski belgilangan qatorlar nofaol rangni ham saqlab qoladi)
  const { data: rowColorsData } = useQuery({
    queryKey: queryKeys.references.rowColorsAll,
    queryFn: () => rowColorsApi.getAll(true),
    staleTime: 5 * 60_000,
  });
  const allRowColorOptions = useMemo(() => buildRowColorOptions(rowColorsData), [rowColorsData]);
  const activeRowColorOptions = useMemo(() => {
    if (!rowColorsData) return allRowColorOptions;
    return buildRowColorOptions(rowColorsData.filter((c) => c.is_active !== false));
  }, [rowColorsData, allRowColorOptions]);
  const inactiveRowColorCodeSet = useMemo(
    () =>
      new Set(
        (rowColorsData || [])
          .filter((c) => c.is_active === false)
          .map((c) => c.code.trim().toLowerCase()),
      ),
    [rowColorsData],
  );

  const districtColumnOptions = useMemo<ColumnFilterOption[]>(() => {
    const items = districtsData?.items ?? [];
    const qashqadaryo = items.filter((d) => d.region?.code?.toUpperCase() === 'QASHQADARYO');
    const source = qashqadaryo.length > 0 ? qashqadaryo : items;
    return source.map((d) => ({ value: d.id, label: d.name || '—' }));
  }, [districtsData?.items]);

  const crimeColumnOptions = useMemo<ColumnFilterOption[]>(
    () =>
      (crimesData?.items ?? []).map((c) => ({
        value: c.id,
        label: c.article || c.title || '—',
        hint: c.description || undefined,
      })),
    [crimesData?.items],
  );

  const statusColumnOptions = useMemo<ColumnFilterOption[]>(
    () =>
      (statusesData?.items ?? []).map((st) => ({
        value: st.id,
        label: st.name,
      })),
    [statusesData?.items],
  );

  const crimeMethodColumnOptions = useMemo<ColumnFilterOption[]>(
    () =>
      (crimeMethodsData ?? []).map((m) => ({
        value: m.id,
        label: m.group_name ? `${m.name} (${m.group_name})` : m.name,
        hint: m.description || undefined,
      })),
    [crimeMethodsData],
  );

  const awarenessColumnOptions = useMemo<ColumnFilterOption[]>(
    () =>
      (awarenessStatusesData ?? []).map((st) => ({
        value: st.id,
        label: st.name,
      })),
    [awarenessStatusesData],
  );

  const externalSystemColumnOptions = useMemo<ColumnFilterOption[]>(
    () =>
      (externalSystemsData ?? []).map((sys) => ({
        value: sys.id,
        label: sys.name,
      })),
    [externalSystemsData],
  );

  const rowColorColumnOptions = useMemo<ColumnFilterOption[]>(
    () => [
      { value: 'any', label: 'Ranglanganlar (barcha ranglar)' },
      { value: 'none', label: 'Ranglanmaganlar (oddiy)' },
      ...activeRowColorOptions.map((c) => ({
        value: c.key,
        label: c.meaning ? `${c.label} — ${c.meaning}` : c.label,
        dotColor: c.hexColor,
      })),
    ],
    [activeRowColorOptions],
  );

  const handleSortChange = (next: ColumnSortState | null) => {
    setSortState(next);
    setPage(1);
  };

  const renderColumnHeader = (col: TableColumnDef) => {
    const selectedDistrictIds = splitCsvFilter(districtFilter);
    const selectedCrimeIds = splitCsvFilter(crimeFilter);
    const selectedStatusIds = splitCsvFilter(statusFilter);
    const selectedMethodIds = splitCsvFilter(crimeMethodFilter);
    const selectedAwarenessIds = splitCsvFilter(awarenessStatusFilter);

    switch (col.id) {
      case 'district_crime': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'multi-select',
            id: 'district',
            label: 'Hudud',
            values: selectedDistrictIds,
            options: districtColumnOptions,
            searchPlaceholder: 'Tumanni qidirish...',
            onChange: (vals) => {
              setDistrictFilter(vals.join(','));
              setPage(1);
            },
          },
          {
            kind: 'multi-select',
            id: 'crime',
            label: 'Jinoyat turi',
            values: selectedCrimeIds,
            options: crimeColumnOptions,
            presets: crimePresets,
            searchPlaceholder: 'Jinoyat turini qidirish...',
            onChange: (vals) => {
              setCrimeFilterOverride(vals.join(','));
              setCrimeMethodFilter('');
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      case 'application_number': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'text',
            id: 'application_number',
            label: 'Ariza raqami',
            value: appNumberFilter,
            placeholder: 'Masalan: M0110...',
            mono: true,
            onChange: (v) => {
              setAppNumberFilter(v);
              setPage(1);
            },
          },
          {
            kind: 'select',
            id: 'repeat_type',
            label: 'Takroriylik',
            value: repeatTypeFilter,
            options: REPEAT_TYPE_COLUMN_OPTIONS,
            allLabel: 'Barchasi',
            onChange: (v) => {
              setRepeatTypeFilter(v);
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      case 'loss_amount': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'number-range',
            id: 'amount_range',
            label: 'Zarar summasi',
            min: minAmountFilter,
            max: maxAmountFilter,
            unit: 'UZS',
            presets: LOSS_AMOUNT_PRESETS,
            onMinChange: (v) => {
              setMinAmountFilter(v);
              setPage(1);
            },
            onMaxChange: (v) => {
              setMaxAmountFilter(v);
              setPage(1);
            },
          },
        ];
        return (
          <TableColumnFilter
            label={col.label}
            controls={controls}
            sort={{
              field: 'loss_amount',
              kind: 'number',
              current: sortState,
              onChange: handleSortChange,
            }}
          />
        );
      }

      case 'status': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'multi-select',
            id: 'status',
            label: 'Holati',
            values: selectedStatusIds,
            options: statusColumnOptions,
            searchPlaceholder: 'Holatni qidirish...',
            onChange: (vals) => {
              setStatusFilter(vals.join(','));
              setPage(1);
            },
          },
          {
            kind: 'select',
            id: 'sla',
            label: 'SLA muddat',
            value: slaFilter,
            options: SLA_COLUMN_OPTIONS,
            allLabel: 'Barchasi',
            onChange: (v) => {
              setSlaFilter(v);
              setPage(1);
              const next = new URLSearchParams(searchParams);
              if (v) next.set('sla_filter', v);
              else next.delete('sla_filter');
              setSearchParams(next, { replace: true });
            },
          },
          {
            kind: 'select',
            id: 'quality_issue',
            label: 'Kamchiligi bor',
            value: qualityIssueFilter,
            options: QUALITY_ISSUE_OPTIONS,
            allLabel: 'Barchasi',
            onChange: changeQualityIssue,
          },
          ...(externalSystemColumnOptions.length > 0
            ? ([
                {
                  kind: 'select',
                  id: 'external_system',
                  label: 'Tashqi tizim',
                  value: externalSystemFilter,
                  options: externalSystemColumnOptions,
                  allLabel: 'Barcha tizimlar',
                  onChange: (v: string) => {
                    setExternalSystemFilter(v);
                    setPage(1);
                  },
                },
                ...(externalSystemFilter
                  ? ([
                      {
                        kind: 'select',
                        id: 'external_system_status',
                        label: 'Kiritilganligi',
                        value: externalSystemStatusFilter,
                        options: EXTERNAL_SYSTEM_STATUS_OPTIONS,
                        allLabel: 'Kiritilmagan',
                        onChange: (v: string) => {
                          setExternalSystemStatusFilter(
                            v === 'entered' ? 'entered' : 'not_entered',
                          );
                          setPage(1);
                        },
                      },
                    ] satisfies ColumnFilterControl[])
                  : []),
              ] satisfies ColumnFilterControl[])
            : []),
          {
            kind: 'select',
            id: 'row_color',
            label: 'Rang',
            value: rowColorFilter,
            options: rowColorColumnOptions,
            allLabel: 'Barchasi',
            onChange: (v) => {
              setRowColorFilter(v);
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      case 'citizen': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'text',
            id: 'citizen_name',
            label: 'Arizachi F.I.SH',
            value: citizenNameFilter,
            placeholder: 'F.I.SH bo‘yicha qidirish...',
            onChange: (v) => {
              setCitizenNameFilter(v);
              setPage(1);
            },
          },
          {
            kind: 'text',
            id: 'phone_number',
            label: 'Telefon',
            value: phoneNumberFilter,
            placeholder: '90 123 45 67...',
            mono: true,
            onChange: (v) => {
              setPhoneNumberFilter(v);
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      case 'relations': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'select',
            id: 'relations',
            label: 'Bog‘liqliklar',
            value: relationsFilter,
            options: RELATIONS_COLUMN_OPTIONS,
            allLabel: 'Barchasi',
            onChange: (v) => {
              setRelationsFilter(v);
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} align="end" />;
      }

      case 'date': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'date-range',
            id: 'date_range',
            label: 'Sana oralig‘i',
            from: dateFromFilter,
            to: dateToFilter,
            onFromChange: (v) => {
              setDateFromFilter(v);
              setPage(1);
            },
            onToChange: (v) => {
              setDateToFilter(v);
              setPage(1);
            },
          },
        ];
        return (
          <TableColumnFilter
            label={col.label}
            controls={controls}
            align="end"
            sort={{
              field: 'date',
              kind: 'date',
              current: sortState,
              onChange: handleSortChange,
            }}
          />
        );
      }

      case 'description':
      case 'officer_notes': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'text',
            id: 'description',
            label: 'Tafsilot / Xodim qaydi',
            value: descFilter,
            placeholder: 'Matn bo‘yicha qidirish...',
            onChange: (v) => {
              setDescFilter(v);
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      case 'citizen_phone': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'text',
            id: 'phone_number',
            label: 'Telefon raqami',
            value: phoneNumberFilter,
            placeholder: '90 123 45 67...',
            mono: true,
            onChange: (v) => {
              setPhoneNumberFilter(v);
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      case 'cards': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'text',
            id: 'card_number',
            label: 'Karta raqami',
            value: cardNumberFilter,
            placeholder: '8600 / 9860 / oxirgi 4...',
            mono: true,
            onChange: (v) => {
              setCardNumberFilter(v);
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      case 'crime_method': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'multi-select',
            id: 'crime_method',
            label: 'Jinoyat usuli',
            values: selectedMethodIds,
            options: crimeMethodColumnOptions,
            searchPlaceholder: 'Usulni qidirish...',
            onChange: (vals) => {
              setCrimeMethodFilter(vals.join(','));
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      case 'awareness': {
        const controls: ColumnFilterControl[] = [
          {
            kind: 'multi-select',
            id: 'awareness_status',
            label: 'Targ‘ibot turi',
            values: selectedAwarenessIds,
            options: awarenessColumnOptions,
            searchPlaceholder: 'Qidirish...',
            onChange: (vals) => {
              setAwarenessStatusFilter(vals.join(','));
              setPage(1);
            },
          },
          {
            kind: 'select',
            id: 'informed',
            label: 'Umumiy holat',
            value: informedFilter,
            options: INFORMED_COLUMN_OPTIONS,
            allLabel: 'Barchasi',
            onChange: (v) => {
              setInformedFilter(v);
              setPage(1);
            },
          },
        ];
        return <TableColumnFilter label={col.label} controls={controls} />;
      }

      default:
        return col.label;
    }
  };

  // Faol filtrlar soni va mavjudligi
  const activeFiltersCount = [
    mine,
    Boolean(districtFilter),
    Boolean(crimeFilter),
    Boolean(crimeMethodFilter),
    Boolean(appNumberFilter.trim()),
    Boolean(citizenNameFilter.trim()),
    Boolean(cardNumberFilter.trim()),
    Boolean(phoneNumberFilter.trim()),
    Boolean(descFilter.trim()),
    Boolean(statusFilter),
    Boolean(slaFilter),
    Boolean(qualityIssueFilter),
    Boolean(relationsFilter),
    Boolean(repeatTypeFilter),
    Boolean(awarenessStatusFilter),
    Boolean(externalSystemFilter),
    Boolean(rowColorFilter),
    Boolean(hasCriminalCaseFilter),
    Boolean(informedFilter),
    Boolean(dateFromFilter),
    Boolean(dateToFilter),
    Boolean(minAmountFilter.trim()),
    Boolean(maxAmountFilter.trim()),
  ].filter(Boolean).length;

  const handleClearAllFilters = () => {
    setDistrictFilter('');
    setCrimeFilterOverride('');
    setCrimeMethodFilter('');
    setAppNumberFilter('');
    setCitizenNameFilter('');
    setCardNumberFilter('');
    setPhoneNumberFilter('');
    setDescFilter('');
    setStatusFilter('');
    setSlaFilter('');
    setQualityIssueFilter('');
    setRelationsFilter('');
    setRepeatTypeFilter('');
    setAwarenessStatusFilter('');
    setExternalSystemFilter('');
    setExternalSystemStatusFilter('not_entered');
    setRowColorFilter('');
    setHasCriminalCaseFilter('');
    setInformedFilter('');
    setDateFromFilter('');
    setDateToFilter('');
    setMinAmountFilter('');
    setMaxAmountFilter('');
    setSortState(null);
    const urlKeysToClear = [
      'mine',
      'sla_filter',
      'quality_issue',
      'crime_id',
      'crime_method_id',
      'has_criminal_case',
      'district_id',
      'date_from',
      'date_to',
      'status',
      'status_id',
      'repeat_type',
      'min_amount',
      'max_amount',
      'informed',
    ];
    if (urlKeysToClear.some((k) => searchParams.has(k))) {
      const next = new URLSearchParams(searchParams);
      urlKeysToClear.forEach((k) => next.delete(k));
      setSearchParams(next, { replace: true });
    }
    setPage(1);
  };

  const clearSingleFilter = (filterId: string) => {
    switch (filterId) {
      case 'application_number':
        setAppNumberFilter('');
        break;
      case 'citizen_name':
        setCitizenNameFilter('');
        break;
      case 'card_number':
        setCardNumberFilter('');
        break;
      case 'phone_number':
        setPhoneNumberFilter('');
        break;
      case 'description':
        setDescFilter('');
        break;
      case 'district':
        setDistrictFilter('');
        break;
      case 'crime':
        setCrimeFilterOverride('');
        break;
      case 'crime_method':
        setCrimeMethodFilter('');
        break;
      case 'status':
        setStatusFilter('');
        break;
      case 'relations':
        setRelationsFilter('');
        break;
      case 'repeat_type':
        setRepeatTypeFilter('');
        break;
      case 'awareness_status':
        setAwarenessStatusFilter('');
        break;
      case 'external_system':
        setExternalSystemFilter('');
        setExternalSystemStatusFilter('not_entered');
        break;
      case 'row_color':
        setRowColorFilter('');
        break;
      case 'date_range':
        setDateFromFilter('');
        setDateToFilter('');
        break;
      case 'sla':
        setSlaFilter('');
        if (searchParams.has('sla_filter')) {
          const next = new URLSearchParams(searchParams);
          next.delete('sla_filter');
          setSearchParams(next, { replace: true });
        }
        break;
      case 'quality_issue':
        changeQualityIssue('');
        break;
      case 'amount_range':
        setMinAmountFilter('');
        setMaxAmountFilter('');
        break;
      case 'informed':
        setInformedFilter('');
        break;
      default:
        return;
    }
    setPage(1);
  };

  const handleToggleFilterField = (filterId: string) => {
    const wasVisible = tableFilters.visibleSet.has(filterId);
    if (wasVisible && tableFilters.visibleSet.size > 1) {
      clearSingleFilter(filterId);
    }
    tableFilters.toggleFilter(filterId);
  };

  const handleResetFilterFields = () => {
    for (const def of APPLICATION_TABLE_FILTERS) {
      if (def.defaultVisible === false) {
        clearSingleFilter(def.id);
      }
    }
    tableFilters.resetDefaults();
  };

  const visibleFilterDefs = [
    ...tableFilters.visibleFilters,
    ...(slaFilter && !tableFilters.visibleSet.has('sla')
      ? APPLICATION_TABLE_FILTERS.filter((f) => f.id === 'sla')
      : []),
    ...(qualityIssueFilter && !tableFilters.visibleSet.has('quality_issue')
      ? APPLICATION_TABLE_FILTERS.filter((f) => f.id === 'quality_issue')
      : []),
    ...(informedFilter && !tableFilters.visibleSet.has('informed')
      ? APPLICATION_TABLE_FILTERS.filter((f) => f.id === 'informed')
      : []),
    ...((minAmountFilter || maxAmountFilter) && !tableFilters.visibleSet.has('amount_range')
      ? APPLICATION_TABLE_FILTERS.filter((f) => f.id === 'amount_range')
      : []),
  ];

  const renderApplicationFilter = (filterId: string) => {
    switch (filterId) {
      case 'application_number':
        return (
          <FilterInput
            key="application_number"
            label="Ariza raqami (№)"
            value={appNumberFilter}
            onChange={(v) => {
              setAppNumberFilter(v);
              setPage(1);
            }}
            placeholder="Masalan: M0110224..."
            icon={<Hash className="h-3.5 w-3.5" />}
            mono
          />
        );
      case 'citizen_name':
        return (
          <FilterInput
            key="citizen_name"
            label="Arizachi F.I.SH"
            value={citizenNameFilter}
            onChange={(v) => {
              setCitizenNameFilter(v);
              setPage(1);
            }}
            placeholder="Familiya yoki ism..."
            icon={<User className="h-3.5 w-3.5" />}
          />
        );
      case 'card_number':
        return (
          <FilterInput
            key="card_number"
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
        );
      case 'phone_number':
        return (
          <FilterInput
            key="phone_number"
            label="Telefon raqami (aniq raqam)"
            value={phoneNumberFilter}
            onChange={(v) => {
              setPhoneNumberFilter(v);
              setPage(1);
            }}
            placeholder="90 123 45 67..."
            icon={<Phone className="h-3.5 w-3.5" />}
            mono
          />
        );
      case 'description':
        return (
          <FilterInput
            key="description"
            label="Tafsilot / Xodim qaydi"
            value={descFilter}
            onChange={(v) => {
              setDescFilter(v);
              setPage(1);
            }}
            placeholder="Murojaat matni bo'yicha..."
            icon={<FileText className="h-3.5 w-3.5" />}
          />
        );
      case 'district': {
        const selectedDistrictIds = splitCsvFilter(districtFilter);
        if (selectedDistrictIds.length > 1) {
          return (
            <FilterMultiSelect
              key="district"
              label="Hudud (Tuman)"
              placeholder="Barcha tumanlar"
              options={districtColumnOptions}
              selectedValues={selectedDistrictIds}
              onChange={(nextIds) => {
                setDistrictFilter(nextIds.join(','));
                setPage(1);
              }}
            />
          );
        }
        return (
          <div key="district" className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground block">
              Hudud (Tuman)
            </label>
            <DistrictSearchSelect
              districts={allDistricts}
              value={districtFilter}
              onChange={(v) => {
                setDistrictFilter(v || '');
                setPage(1);
              }}
              onlyRegionCode="QASHQADARYO"
              placeholder="Barcha tumanlar"
              size="sm"
            />
          </div>
        );
      }
      case 'crime': {
        const selectedCrimeIds = crimeFilter
          ? crimeFilter
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
        const selectedCrimeSet = new Set(selectedCrimeIds);
        const crimeGuideItems =
          selectedCrimeIds.length > 0
            ? allCrimes
                .filter((c) => selectedCrimeSet.has(c.id) && Boolean(c.description?.trim()))
                .map((c) => ({
                  title: c.article || c.title || 'Jinoyat turi',
                  text: c.description!.trim(),
                }))
            : allCrimes
                .filter((c) => Boolean(c.description?.trim()))
                .map((c) => ({
                  title: c.article || c.title || 'Jinoyat turi',
                  text: c.description!.trim(),
                }));

        return (
          <FilterMultiSelect
            key="crime"
            label="Jinoyat turi"
            labelRight={
              crimeGuideItems.length > 0 ? (
                <InfoTooltip items={crimeGuideItems} ariaLabel="Jinoyat turlari haqida ma’lumot" />
              ) : null
            }
            placeholder="Barcha jinoyat turlari"
            options={allCrimes.map((c) => ({
              value: c.id,
              label: c.article || c.title || '—',
              info: c.description,
            }))}
            selectedValues={selectedCrimeIds}
            presets={crimePresets}
            onChange={(nextIds) => {
              setCrimeFilterOverride(nextIds.join(','));
              setCrimeMethodFilter('');
              setPage(1);
            }}
          />
        );
      }
      case 'crime_method': {
        const selectedMethodIds = splitCsvFilter(crimeMethodFilter);
        if (selectedMethodIds.length > 1) {
          return (
            <FilterMultiSelect
              key="crime_method"
              label="Jinoyat usuli"
              placeholder="Barcha jinoyat usullari"
              options={crimeMethodColumnOptions}
              selectedValues={selectedMethodIds}
              onChange={(nextIds) => {
                setCrimeMethodFilter(nextIds.join(','));
                setPage(1);
              }}
            />
          );
        }
        const selectedMethod = crimeMethodFilter
          ? allCrimeMethods.find((m) => m.id === crimeMethodFilter)
          : null;
        const methodGuideItems = selectedMethod
          ? selectedMethod.description
            ? [{ title: selectedMethod.name, text: selectedMethod.description }]
            : []
          : allCrimeMethods
              .filter((m) => Boolean(m.description?.trim()))
              .map((m) => ({ title: m.name, text: m.description!.trim() }));

        return (
          <FilterSelect
            key="crime_method"
            label="Jinoyat usuli"
            labelRight={
              methodGuideItems.length > 0 ? (
                <InfoTooltip
                  items={methodGuideItems}
                  ariaLabel="Jinoyat usullari haqida ma’lumot"
                />
              ) : null
            }
            value={crimeMethodFilter}
            onChange={(v) => {
              setCrimeMethodFilter(v);
              setPage(1);
            }}
          >
            <option value="">Barcha jinoyat usullari</option>
            {allCrimeMethods.map((m) => (
              <option key={m.id} value={m.id} title={m.description || undefined}>
                {m.group_name ? `${m.name} (${m.group_name})` : m.name}
              </option>
            ))}
          </FilterSelect>
        );
      }
      case 'status': {
        const selectedStatusIds = splitCsvFilter(statusFilter);
        if (selectedStatusIds.length > 1 && statusColumnOptions.length > 0) {
          return (
            <FilterMultiSelect
              key="status"
              label="Holati (Status)"
              placeholder="Barcha holatlar"
              options={statusColumnOptions}
              selectedValues={selectedStatusIds}
              onChange={(nextIds) => {
                setStatusFilter(nextIds.join(','));
                setPage(1);
              }}
            />
          );
        }
        return (
          <FilterSelect
            key="status"
            label="Holati (Status)"
            value={statusFilter}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          >
            <option value="">Barcha holatlar</option>
            {allApplicationStatuses.length > 0 ? (
              <>
                {allApplicationStatuses.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
                {(statusFilter === 'NEW' ||
                  statusFilter === 'IN_PROGRESS' ||
                  statusFilter === 'RESOLVED' ||
                  statusFilter === 'REJECTED') && (
                  <optgroup label="Hisobot guruhi">
                    <option value="NEW">Yangi (guruh)</option>
                    <option value="IN_PROGRESS">Jarayonda (guruh)</option>
                    <option value="RESOLVED">Hal qilindi (guruh)</option>
                    <option value="REJECTED">Rad etildi (guruh)</option>
                  </optgroup>
                )}
              </>
            ) : (
              <>
                <option value="YANGI">Yangi</option>
                <option value="JARAYONDA">Jarayonda</option>
                <option value="HAL_QILINDI">Hal qilindi</option>
                <option value="RAD_ETILDI">Rad etildi</option>
              </>
            )}
          </FilterSelect>
        );
      }
      case 'relations':
        return (
          <FilterSelect
            key="relations"
            label="Bog‘liqliklar (Firibgar)"
            value={relationsFilter}
            onChange={(v) => {
              setRelationsFilter(v);
              setPage(1);
            }}
          >
            <option value="">Barchasi</option>
            <option value="with_relations">Firibgar bog‘liqligi borlar</option>
            <option value="fraud_card">Dropper / Firibgar kartasi takrorlangan</option>
            <option value="fraud_clue">Telefon / Telegram / Kripto izi takrorlangan</option>
            <option value="cross_role">Rol to‘qnashuvi (Jabrlanuvchi ↔ Firibgar)</option>
          </FilterSelect>
        );
      case 'repeat_type':
        return (
          <FilterSelect
            key="repeat_type"
            label="Takroriylik"
            value={repeatTypeFilter}
            onChange={(v) => {
              setRepeatTypeFilter(v);
              setPage(1);
            }}
          >
            <option value="">Barchasi</option>
            <option value="PRIMARY">Birlamchi</option>
            <option value="REPEAT">Takroriy</option>
            <option value="DUPLICATE">Dublikat</option>
            <option value="SUPPLEMENTAL">Qo‘shimcha</option>
          </FilterSelect>
        );
      case 'awareness_status': {
        const selectedAwIds = splitCsvFilter(awarenessStatusFilter);
        if (selectedAwIds.length > 1) {
          return (
            <FilterMultiSelect
              key="awareness_status"
              label="Targ‘ibot holati"
              placeholder="Barchasi"
              options={awarenessColumnOptions}
              selectedValues={selectedAwIds}
              onChange={(nextIds) => {
                setAwarenessStatusFilter(nextIds.join(','));
                setPage(1);
              }}
            />
          );
        }
        return (
          <FilterSelect
            key="awareness_status"
            label="Targ‘ibot holati"
            value={awarenessStatusFilter}
            onChange={(v) => {
              setAwarenessStatusFilter(v);
              setPage(1);
            }}
          >
            <option value="">Barchasi</option>
            {allAwarenessStatuses.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </FilterSelect>
        );
      }
      case 'informed':
        return (
          <FilterSelect
            key="informed"
            label="Targ‘ibot holati"
            value={informedFilter}
            onChange={(v) => {
              setInformedFilter(v);
              setPage(1);
            }}
          >
            <option value="">Barchasi</option>
            <option value="true">Targ‘ibot qilingan</option>
            <option value="false">Targ‘ibot qilinmagan</option>
          </FilterSelect>
        );
      case 'external_system':
        return (
          <div key="external_system" className="contents">
            <FilterSelect
              label="Tashqi tizim"
              value={externalSystemFilter}
              onChange={(v) => {
                setExternalSystemFilter(v);
                setPage(1);
              }}
            >
              <option value="">Barcha tizimlar</option>
              {allExternalSystems.map((sys) => (
                <option key={sys.id} value={sys.id}>
                  {sys.name}
                </option>
              ))}
            </FilterSelect>
            {externalSystemFilter && (
              <FilterSelect
                label="Tizimga kiritilganligi"
                value={externalSystemStatusFilter}
                onChange={(v) => {
                  setExternalSystemStatusFilter(v === 'entered' ? 'entered' : 'not_entered');
                  setPage(1);
                }}
              >
                <option value="not_entered">Kiritilmagan</option>
                <option value="entered">Kiritilgan</option>
              </FilterSelect>
            )}
          </div>
        );
      case 'row_color':
        return (
          <FilterSelect
            key="row_color"
            label="Qator rangi"
            value={rowColorFilter}
            onChange={(v) => {
              setRowColorFilter(v);
              setPage(1);
            }}
          >
            <option value="">Barchasi</option>
            <option value="any">Ranglanganlar (barcha ranglar)</option>
            <option value="none">Rangsizlar</option>
            {allRowColorOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.meaning ? `${opt.meaning} (${opt.label})` : opt.label}
                {inactiveRowColorCodeSet.has(opt.key) ? ' (nofaol)' : ''}
              </option>
            ))}
          </FilterSelect>
        );
      case 'date_range':
        return (
          <div key="date_range" className="contents">
            <FilterInput
              label="Sanadan"
              type="date"
              value={dateFromFilter}
              onChange={(v) => {
                setDateFromFilter(v);
                setPage(1);
              }}
              mono
            />
            <FilterInput
              label="Sanagacha"
              type="date"
              value={dateToFilter}
              onChange={(v) => {
                setDateToFilter(v);
                setPage(1);
              }}
              mono
            />
          </div>
        );
      case 'sla':
        return (
          <FilterSelect
            key="sla"
            label="Protsessual muddat (SLA)"
            value={slaFilter}
            onChange={(v) => {
              setSlaFilter(v);
              setPage(1);
              const next = new URLSearchParams(searchParams);
              if (v) next.set('sla_filter', v);
              else next.delete('sla_filter');
              setSearchParams(next, { replace: true });
            }}
          >
            <option value="">Barchasi</option>
            <option value="overdue">Muddati o‘tganlar</option>
            <option value="due_24h">24 soat qolganlar</option>
            <option value="due_72h">3 kun qolganlar</option>
            <option value="active">Tekshiruvda (10 kun)</option>
            <option value="extended">Uzaytirilgan (1 oy)</option>
          </FilterSelect>
        );
      case 'quality_issue':
        return (
          <FilterSelect
            key="quality_issue"
            label="Kamchiligi bor"
            value={qualityIssueFilter}
            onChange={changeQualityIssue}
          >
            <option value="">Barchasi</option>
            {QUALITY_ISSUE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </FilterSelect>
        );
      case 'amount_range':
        return (
          <div key="amount_range" className="contents">
            <FilterInput
              label="Zarar (dan, UZS)"
              type="number"
              value={minAmountFilter}
              onChange={(v) => {
                setMinAmountFilter(v);
                setPage(1);
              }}
              placeholder="Masalan: 500000"
              mono
            />
            <FilterInput
              label="Zarar (gacha, UZS)"
              type="number"
              value={maxAmountFilter}
              onChange={(v) => {
                setMaxAmountFilter(v);
                setPage(1);
              }}
              placeholder="Masalan: 5000000"
              mono
            />
          </div>
        );
      default:
        return null;
    }
  };

  const currentFiltersPayload = {
    status: statusFilter || undefined,
    district_id: districtFilter || undefined,
    crime_id: crimeFilter || undefined,
    crime_method_id: crimeMethodFilter || undefined,
    application_number: debouncedAppNumber.trim() || undefined,
    citizen_name: debouncedCitizenName.trim() || undefined,
    card_number: debouncedCardNumber.trim() || undefined,
    phone_number: debouncedPhoneNumber.trim() || undefined,
    description: debouncedDesc.trim() || undefined,
    date_from: dateFromFilter || undefined,
    date_to: dateToFilter || undefined,
    min_amount: parseAmountParam(debouncedMinAmount),
    max_amount: parseAmountParam(debouncedMaxAmount),
    relations_filter: relationsFilter || undefined,
    sla_filter: slaFilter || undefined,
    quality_issue: qualityIssueFilter || undefined,
    repeat_type: repeatTypeFilter || undefined,
    awareness_status_id: awarenessStatusFilter || undefined,
    external_system_id: externalSystemFilter || undefined,
    external_system_status: externalSystemFilter ? externalSystemStatusFilter : undefined,
    row_color: rowColorFilter || undefined,
    has_criminal_case: hasCriminalCaseFilter || undefined,
    informed: informedFilter || undefined,
    mine: mineParam,
    sort_by: sortState?.by || undefined,
    sort_order: sortState?.order || undefined,
  };

  // 1. Fetch Applications Query (Pagination + Infinite Scroll 100 tadan)
  const {
    items: applicationsItems,
    meta: applicationsMeta,
    isLoading: isApplicationsLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    sentinelRef,
  } = useInfiniteTableData<Application>({
    queryKey: [
      'applications',
      {
        status: statusFilter,
        district_id: districtFilter,
        crime_id: crimeFilter,
        crime_method_id: crimeMethodFilter,
        application_number: debouncedAppNumber,
        citizen_name: debouncedCitizenName,
        card_number: debouncedCardNumber,
        phone_number: debouncedPhoneNumber,
        description: debouncedDesc,
        date_from: dateFromFilter,
        date_to: dateToFilter,
        min_amount: debouncedMinAmount,
        max_amount: debouncedMaxAmount,
        relations_filter: relationsFilter,
        sla_filter: slaFilter,
        quality_issue: qualityIssueFilter,
        repeat_type: repeatTypeFilter,
        awareness_status_id: awarenessStatusFilter,
        external_system_id: externalSystemFilter,
        external_system_status: externalSystemFilter ? externalSystemStatusFilter : '',
        row_color: rowColorFilter,
        has_criminal_case: hasCriminalCaseFilter,
        informed: informedFilter,
        mine: mineParam || '',
        sort_by: sortState?.by || '',
        sort_order: sortState?.order || '',
      },
    ],
    page,
    limit,
    staleTime: 0,
    queryFn: async ({ page: p, limit: l }) => {
      const res = await applicationsApi.getAll({
        page: p,
        limit: l,
        ...currentFiltersPayload,
      });
      return { data: res.items || [], meta: res.meta };
    },
  });
  const isLoading = isApplicationsLoading;

  // 2. Ariza tanlash UX Mantiqi (Gmail-style excludedIds + all_filtered)
  const filterResetKey = JSON.stringify(currentFiltersPayload);
  const selection = useTableSelection(applicationsItems, {
    persistAcrossPages: true,
    totalFilteredCount: applicationsMeta.total,
    maxBulkLimit: 500,
    resetKey: filterResetKey,
  });

  const [isExportingCyberControl, setIsExportingCyberControl] = useState(false);

  const handleExportCyberControl = async (ids: string[]) => {
    if (isExportingCyberControl) return;
    if (!ids.length) {
      toast.info('Avval jadvaldan kerakli arizalarni belgilang (checkbox)', {
        description: 'Faqat belgilangan arizalar CyberControl shablonida (.xlsx) yuklab olinadi.',
      });
      return;
    }
    const toastId = toast.loading(
      `CyberControl shabloni tayyorlanmoqda (${ids.length} ta murojaat)...`,
    );
    try {
      setIsExportingCyberControl(true);
      const blob = await applicationsApi.exportCyberControlExcel(ids);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.download = `murojaat_shablon_${dateStr}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`${ids.length} ta murojaat CyberControl shablonida (.xlsx) yuklab olindi`, {
        id: toastId,
      });
    } catch (err) {
      toast.error('CyberControl shablonini yuklab olishda xatolik', {
        id: toastId,
        description: getErrorMessage(err),
      });
    } finally {
      setIsExportingCyberControl(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selection.effectiveSelectedCount === 0) return;
    try {
      setIsBulkDeleting(true);
      const res = await applicationsApi.bulkDelete(selection.getBulkPayload(currentFiltersPayload));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['applications'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-statistics'], refetchType: 'all' }),
        ...invalidateApplicationAggregateQueries(queryClient),
      ]);
      toast.success(`${res.affected.toLocaleString()} ta ariza o‘chirildi`);
      selection.clearSelection();
      setIsBulkDeleteOpen(false);
    } catch (err) {
      toast.error('O‘chirishda xatolik', { description: getErrorMessage(err) });
    } finally {
      setIsBulkDeleting(false);
    }
  };
  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return applicationsApi.delete(id);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['applications'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-statistics'], refetchType: 'all' }),
        ...invalidateApplicationAggregateQueries(queryClient),
      ]);
      setDeleteTargetId(null);
      selection.clearSelection();
      toast.success('Ariza muvaffaqiyatli o‘chirildi');
    },
    onError: (err: unknown) => {
      toast.error('Arizani o‘chirishda xatolik yuz berdi', {
        description: getErrorMessage(err),
      });
    },
  });

  // Qator fon rangini tezkor o'zgartirish (optimistik + SSE sinxronlash)
  const rowColorMutation = useMutation({
    mutationFn: ({ id, row_color }: { id: string; row_color: ApplicationRowColor | null }) =>
      applicationsApi.updateRowColor(id, row_color),
    onMutate: async ({ id, row_color }) => {
      await queryClient.cancelQueries({ queryKey: ['applications'] });
      const previous = queryClient.getQueriesData({
        queryKey: ['applications'],
      });
      const optimisticTime = row_color ? new Date().toISOString() : null;
      const optimisticBy = row_color ? currentActorName : null;
      queryClient.setQueriesData({ queryKey: ['applications'] }, (old) =>
        patchApplicationsCacheItems(old, (app) =>
          app.id === id
            ? {
                ...app,
                row_color,
                row_color_by: optimisticBy,
                row_color_updated_at: optimisticTime,
              }
            : app,
        ),
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        for (const [key, value] of context.previous) {
          queryClient.setQueryData(key, value);
        }
      }
      toast.error('Qator rangini saqlashda xatolik', {
        description: getErrorMessage(err),
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueriesData({ queryKey: ['applications'] }, (old) =>
        patchApplicationsCacheItems(old, (app) =>
          app.id === updated.id
            ? {
                ...app,
                row_color: updated.row_color,
                row_color_by: updated.row_color_by,
                row_color_updated_at: updated.row_color_updated_at,
              }
            : app,
        ),
      );
      if (rowColorFilter) {
        void queryClient.invalidateQueries({ queryKey: ['applications'] });
      }
    },
  });

  // Bir nechta tanlangan (yoki barcha filtrlangan) arizalarning rangini birdan o'zgartirish
  const bulkRowColorMutation = useMutation({
    mutationFn: ({
      payload,
      row_color,
    }: {
      payload: BulkSelectionPayload<Record<string, string | number | undefined>>;
      row_color: ApplicationRowColor | null;
    }) => applicationsApi.bulkUpdateRowColor(payload, row_color),
    onMutate: async ({ payload, row_color }) => {
      await queryClient.cancelQueries({ queryKey: ['applications'] });
      const previous = queryClient.getQueriesData({
        queryKey: ['applications'],
      });
      const optimisticTime = row_color ? new Date().toISOString() : null;
      const optimisticBy = row_color ? currentActorName : null;
      const idSet = payload.mode === 'ids' ? new Set(payload.ids) : null;
      const excludedSet = payload.mode === 'filter' ? new Set(payload.excluded_ids) : null;

      queryClient.setQueriesData({ queryKey: ['applications'] }, (old) =>
        patchApplicationsCacheItems(old, (app) => {
          const matches = idSet ? idSet.has(app.id) : !excludedSet?.has(app.id);
          return matches
            ? {
                ...app,
                row_color,
                row_color_by: optimisticBy,
                row_color_updated_at: optimisticTime,
              }
            : app;
        }),
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        for (const [key, value] of context.previous) {
          queryClient.setQueryData(key, value);
        }
      }
      toast.error('Tanlangan arizalar rangini saqlashda xatolik', {
        description: getErrorMessage(err),
      });
    },
    onSuccess: (res, vars) => {
      if (res.items.length > 0 && vars.payload.mode === 'ids') {
        const map = new Map(res.items.map((i) => [i.id, i]));
        queryClient.setQueriesData({ queryKey: ['applications'] }, (old) =>
          patchApplicationsCacheItems(old, (app) => {
            const patch = map.get(app.id);
            return patch
              ? {
                  ...app,
                  row_color: patch.row_color,
                  row_color_by: patch.row_color_by,
                  row_color_updated_at: patch.row_color_updated_at,
                }
              : app;
          }),
        );
      } else {
        void queryClient.invalidateQueries({ queryKey: ['applications'] });
      }
      selection.clearSelection();
      if (rowColorFilter) {
        void queryClient.invalidateQueries({ queryKey: ['applications'] });
      }
      const meta = getRowColorMeta(vars.row_color, allRowColorOptions);
      toast.success(
        meta
          ? `${res.updatedCount.toLocaleString()} ta ariza "${meta.meaning || meta.label}" rangga belgilandi`
          : `${res.updatedCount.toLocaleString()} ta arizadan rang olib tashlandi`,
      );
    },
  });

  const getStatusBadge = (
    status: ApplicationStatus | null,
    statusItem?: ApplicationStatusItem | null,
  ) => {
    const item =
      statusItem || allApplicationStatuses.find((s) => s.code === status || s.name === status);
    const label = item?.name || status || '—';
    const color = (item?.color || '').toLowerCase();

    if (color.includes('amber') || color.includes('yellow') || status === 'JARAYONDA') {
      return <Badge className="bg-warning/10 text-warning border-warning/30">{label}</Badge>;
    }
    if (color.includes('emerald') || color.includes('green') || status === 'HAL_QILINDI') {
      return <Badge className="bg-success/10 text-success border-success/30">{label}</Badge>;
    }
    if (color.includes('red') || color.includes('rose') || status === 'RAD_ETILDI') {
      return <Badge className="bg-danger/10 text-danger border-danger/30">{label}</Badge>;
    }
    if (color.includes('purple')) {
      return (
        <Badge className="bg-purple-500/10 text-purple-400 border-purple-500/30">{label}</Badge>
      );
    }

    return <Badge className="bg-info/10 text-info border-info/30">{label}</Badge>;
  };

  useAgentPageController(
    {
      page_id: 'applications',
      title: 'Arizalar va Murojaatlar',
      available_actions: [
        'scroll',
        'refresh',
        'clear_filters',
        'export_excel',
        'toggle_stats',
        'open_create',
        'open_edit',
        'select_row',
      ],
    },
    {
      onRefresh: () => {
        void refetch();
        return true;
      },
      onClearFilters: () => {
        handleClearAllFilters();
        return true;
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
        navigate('/applications/create');
        return true;
      },
      onOpenEdit: (id) => {
        navigate(`/applications/edit/${id}`);
        return true;
      },
      onSelectRow: (id) => {
        navigate(`/applications/${id}`);
        return true;
      },
    },
  );

  return (
    <div className="w-full space-y-3">
      {/* 1. YAGONA YUQORI FILTR, USTUNLAR VA AMALLAR PANELI */}
      <TableFilterPanel
        title="Arizalarni aniq filtrlash"
        defaultOpen
        activeFiltersCount={activeFiltersCount}
        onClearAll={handleClearAllFilters}
        onRefresh={() => refetch()}
        isRefreshing={isFetching}
        onExportExcel={handleExportExcel}
        isExporting={isExporting}
        exportLabel="Excel"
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
              onReset={handleResetFilterFields}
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
                disabled={isDownloadingTemplate}
                onClick={handleDownloadImportTemplate}
                className="h-8 px-2.5 text-xs gap-1.5 border-info/40 text-info hover:bg-info/10 cursor-pointer font-medium"
                title="Dropdownlar va enum yo'riqnomasi bilan tayyor Excel shablonini yuklab olish"
              >
                {isDownloadingTemplate ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span className="hidden md:inline">Shablon</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => openImportDialogFor('APPLICATIONS')}
                className="h-8 px-2.5 text-xs gap-1.5 border-success/40 text-success hover:bg-success/10 cursor-pointer font-medium"
                title="To'ldirilgan Excel (.xlsx) faylini navbat orqali bazaga yuklash"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Import</span>
              </Button>
              <Button
                type="button"
                size="sm"
                data-nav-to="/applications/create"
                onClick={() => navigate('/applications/create')}
                className="h-8 px-3 text-xs gap-1.5 shadow-sm shadow-primary/25 cursor-pointer font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Ariza Yaratish</span>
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
                  ? `№ ${selection.singleSelected.application_number || 'Raqamsiz'}`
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
                      action: () => navigate(`/applications/${single.id}`),
                    },
                    {
                      code: 'KeyB',
                      action: () => navigate(`/applications/${single.id}/relations`),
                    },
                    {
                      code: 'F2',
                      enabled: canWrite,
                      action: () => navigate(`/applications/edit/${single.id}`),
                    },
                    {
                      code: 'KeyW',
                      action: () => setBulkDocxModal({ isOpen: true, mode: 'ids' }),
                    },
                    {
                      code: 'KeyX',
                      enabled: !isExportingCyberControl,
                      action: () => handleExportCyberControl([single.id]),
                    },
                    {
                      code: 'KeyT',
                      enabled: canWrite,
                      action: () => setTemplateGenForApp(single),
                    },
                    {
                      code: 'KeyN',
                      enabled: canWrite,
                      action: () => setCreateWordForApp(single),
                    },
                    {
                      code: 'Delete',
                      enabled: canWrite,
                      action: () => setDeleteTargetId(single.id),
                    },
                  );
                  if (canWrite) {
                    activeRowColorOptions.slice(0, 9).forEach((opt, idx) => {
                      list.push({
                        code: `Digit${idx + 1}`,
                        enabled: !rowColorMutation.isPending,
                        action: () => {
                          rowColorMutation.mutate({
                            id: single.id,
                            row_color: single.row_color === opt.key ? null : opt.key,
                          });
                          selection.clearSelection();
                        },
                      });
                    });
                    list.push({
                      code: 'Digit0',
                      enabled: !rowColorMutation.isPending,
                      action: () => {
                        rowColorMutation.mutate({ id: single.id, row_color: null });
                        selection.clearSelection();
                      },
                    });
                  }
                } else if (selection.effectiveSelectedCount > 0) {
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
                      code: 'KeyX',
                      enabled: selection.selectionScope === 'ids' && !isExportingCyberControl,
                      action: () => handleExportCyberControl(selection.selectedIds),
                    },
                    {
                      code: 'Delete',
                      enabled: canWrite,
                      action: () => setIsBulkDeleteOpen(true),
                    },
                  );
                  if (canWrite) {
                    activeRowColorOptions.slice(0, 9).forEach((opt, idx) => {
                      list.push({
                        code: `Digit${idx + 1}`,
                        enabled: !bulkRowColorMutation.isPending,
                        action: () =>
                          bulkRowColorMutation.mutate({
                            payload: selection.getBulkPayload(currentFiltersPayload),
                            row_color: opt.key,
                          }),
                      });
                    });
                    list.push({
                      code: 'Digit0',
                      enabled: !bulkRowColorMutation.isPending,
                      action: () =>
                        bulkRowColorMutation.mutate({
                          payload: selection.getBulkPayload(currentFiltersPayload),
                          row_color: null,
                        }),
                    });
                  }
                }
                return list;
              })()}
            >
              {selection.singleSelected ? (
                <>
                  <DropdownMenuItem
                    data-nav-to={`/applications/${selection.singleSelected!.id}`}
                    onClick={() => navigate(`/applications/${selection.singleSelected!.id}`)}
                    className="gap-2 cursor-pointer text-xs py-2"
                  >
                    <Eye className="h-3.5 w-3.5 text-primary" />
                    <span>Arizani ko‘rish</span>
                    <TableShortcutKbd>Enter</TableShortcutKbd>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    data-nav-to={`/applications/${selection.singleSelected!.id}/relations`}
                    onClick={() =>
                      navigate(`/applications/${selection.singleSelected!.id}/relations`)
                    }
                    className="gap-2 cursor-pointer text-xs py-2"
                  >
                    <Link2 className="h-3.5 w-3.5 text-warning" />
                    <span>
                      Firibgar bog‘liqliklari
                      {(selection.singleSelected.relations_summary?.total || 0) +
                        (selection.singleSelected.relations_summary?.detected_crimes_count || 0) >
                      0
                        ? ` (${
                            (selection.singleSelected.relations_summary?.total || 0) +
                            (selection.singleSelected.relations_summary?.detected_crimes_count || 0)
                          })`
                        : ''}
                    </span>
                    <TableShortcutKbd>B</TableShortcutKbd>
                  </DropdownMenuItem>

                  {canWrite && (
                    <DropdownMenuItem
                      data-nav-to={`/applications/edit/${selection.singleSelected!.id}`}
                      onClick={() => navigate(`/applications/edit/${selection.singleSelected!.id}`)}
                      className="gap-2 cursor-pointer text-xs py-2"
                    >
                      <Edit2 className="h-3.5 w-3.5 text-info" />
                      <span>Tahrirlash</span>
                      <TableShortcutKbd>F2</TableShortcutKbd>
                    </DropdownMenuItem>
                  )}

                  <DropdownMenuItem
                    onClick={() =>
                      setBulkDocxModal({
                        isOpen: true,
                        mode: 'ids',
                      })
                    }
                    className="gap-2 cursor-pointer text-xs py-2 font-semibold text-indigo-600 dark:text-indigo-400"
                  >
                    <Layers className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>Word Hisobot (.docx) yuklash</span>
                    <TableShortcutKbd>W</TableShortcutKbd>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    disabled={isExportingCyberControl}
                    onClick={() => handleExportCyberControl([selection.singleSelected!.id])}
                    className="gap-2 cursor-pointer text-xs py-2 font-semibold text-success"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-success" />
                    <span>CyberControl shablonida yuklash (.xlsx)</span>
                    <TableShortcutKbd>X</TableShortcutKbd>
                  </DropdownMenuItem>

                  {(Boolean(selection.singleSelected.documents?.length) || canWrite) && (
                    <DropdownMenuSeparator />
                  )}

                  {selection.singleSelected.documents?.map((doc) => (
                    <DropdownMenuItem
                      key={doc.id}
                      onClick={() => {
                        setSelectedAppForWord(selection.singleSelected);
                        setActiveDocId(doc.id);
                      }}
                      className="gap-2 cursor-pointer text-xs py-1.5"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#185abd] shrink-0" />
                      <span className="truncate">Word: {doc.title || doc.file_name}</span>
                    </DropdownMenuItem>
                  ))}

                  {canWrite && (
                    <>
                      <DropdownMenuItem
                        onClick={() => setTemplateGenForApp(selection.singleSelected)}
                        className="gap-2 cursor-pointer text-xs py-2 font-semibold text-info"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Shablondan Word (.docx) yaratish...</span>
                        <TableShortcutKbd>T</TableShortcutKbd>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setCreateWordForApp(selection.singleSelected)}
                        className="gap-2 cursor-pointer text-xs py-2 font-medium text-[#185abd]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Bo‘sh Word hujjat yaratish...</span>
                        <TableShortcutKbd>N</TableShortcutKbd>
                      </DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        onClick={() => setIsBulkStatusOpen(true)}
                        className="gap-2 cursor-pointer text-xs py-2"
                      >
                        <RefreshCcw className="h-3.5 w-3.5 text-primary" />
                        <span>Holatini o‘zgartirish</span>
                      </DropdownMenuItem>

                      <div className="px-2 py-1.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <Palette className="h-3 w-3 text-primary" />
                            <span>Qator rangi</span>
                          </span>
                          <TableShortcutKbd className="text-[9px] h-4 px-1">
                            1–{Math.min(activeRowColorOptions.length, 9)}, 0
                          </TableShortcutKbd>
                        </div>
                        <RowColorSwatchRow
                          size="sm"
                          showShortcutNumbers
                          colors={activeRowColorOptions}
                          activeColor={selection.singleSelected.row_color}
                          disabled={rowColorMutation.isPending}
                          onSelect={(color) => {
                            rowColorMutation.mutate({
                              id: selection.singleSelected!.id,
                              row_color: color,
                            });
                            selection.clearSelection();
                          }}
                        />
                      </div>

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        onClick={() => setDeleteTargetId(selection.singleSelected!.id)}
                        className="gap-2 cursor-pointer text-xs py-2 text-destructive focus:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Arizani o‘chirish</span>
                        <TableShortcutKbd>Del</TableShortcutKbd>
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              ) : (
                <>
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
                      Shablon asosida Word (.docx) yuklash ({selection.effectiveSelectedCount} ta)
                    </span>
                    <TableShortcutKbd>W</TableShortcutKbd>
                  </DropdownMenuItem>

                  {selection.selectionScope === 'ids' && (
                    <DropdownMenuItem
                      disabled={isExportingCyberControl}
                      onClick={() => handleExportCyberControl(selection.selectedIds)}
                      className="gap-2 cursor-pointer text-xs py-2 font-semibold text-success"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-success" />
                      <span>
                        CyberControl shablonida yuklash ({selection.selectedIds.length} ta)
                      </span>
                      <TableShortcutKbd>X</TableShortcutKbd>
                    </DropdownMenuItem>
                  )}

                  {canWrite && (
                    <>
                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        onClick={() => setIsBulkStatusOpen(true)}
                        className="gap-2 cursor-pointer text-xs py-2"
                      >
                        <RefreshCcw className="h-3.5 w-3.5 text-primary" />
                        <span>Holatini o‘zgartirish</span>
                      </DropdownMenuItem>

                      <div className="px-2 py-1.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            <Palette className="h-3 w-3 text-primary" />
                            <span>
                              Rang berish ({selection.effectiveSelectedCount.toLocaleString()} ta)
                            </span>
                          </span>
                          <TableShortcutKbd className="text-[9px] h-4 px-1">
                            1–{Math.min(activeRowColorOptions.length, 9)}, 0
                          </TableShortcutKbd>
                        </div>
                        <RowColorSwatchRow
                          size="sm"
                          showShortcutNumbers
                          colors={activeRowColorOptions}
                          showClearWhenUnset
                          disabled={bulkRowColorMutation.isPending}
                          onSelect={(color) =>
                            bulkRowColorMutation.mutate({
                              payload: selection.getBulkPayload(currentFiltersPayload),
                              row_color: color,
                            })
                          }
                        />
                      </div>

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        onClick={() => setIsBulkDeleteOpen(true)}
                        className="gap-2 cursor-pointer text-xs py-2 text-destructive focus:text-destructive font-semibold"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>
                          Tanlanganlarni o‘chirish (
                          {selection.effectiveSelectedCount.toLocaleString()} ta)
                        </span>
                        <TableShortcutKbd>Del</TableShortcutKbd>
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}
            </TableActionSelect>
          </>
        }
      >
        {visibleFilterDefs.map((filterDef) => renderApplicationFilter(filterDef.id))}
      </TableFilterPanel>

      <MineFilterHint mine={mine} entity="APPLICATION" />

      {/* 2. ALOHIDA AJRATILGAN ARIZALAR JADVALI */}
      <Card className="py-0 gap-0 border-border/80 bg-card/60 backdrop-blur-sm overflow-hidden shadow-2xs">
        <TableSelectAllBanner
          pageCount={applicationsItems.length}
          selectedCount={selection.effectiveSelectedCount}
          excludedCount={selection.excludedIds.length}
          totalFilteredCount={applicationsMeta.total}
          maxBulkLimit={selection.maxBulkLimit}
          selectionScope={selection.selectionScope}
          allPageSelected={selection.allSelected}
          canSelectAllFiltered={selection.canSelectAllFiltered}
          entityPluralLabel="ariza"
          onSelectAllFiltered={selection.selectAllFiltered}
          onClear={selection.clearSelection}
        />
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border bg-muted/40">
              <TableHead className="w-[68px] h-10 px-2.5 text-center sticky left-0 z-10 bg-muted/95 backdrop-blur-xs">
                <div className="flex items-center justify-center">
                  <TableCheckbox
                    checked={selection.allSelected}
                    indeterminate={selection.someSelected}
                    onChange={selection.toggleAll}
                    ariaLabel="Barcha arizalarni tanlash"
                  />
                </div>
              </TableHead>
              {tableColumns.visibleColumns.map((col) => {
                const headWidthCls =
                  col.id === 'district_crime'
                    ? 'min-w-[145px]'
                    : col.id === 'application_number'
                      ? 'min-w-[145px]'
                      : col.id === 'loss_amount'
                        ? 'min-w-[150px]'
                        : col.id === 'status'
                          ? 'min-w-[145px]'
                          : col.id === 'citizen'
                            ? 'min-w-[220px]'
                            : col.id === 'relations'
                              ? 'min-w-[135px]'
                              : col.id === 'date'
                                ? 'w-[115px]'
                                : col.id === 'description'
                                  ? 'min-w-[280px]'
                                  : col.id === 'officer_notes'
                                    ? 'min-w-[220px]'
                                    : col.id === 'citizen_address'
                                      ? 'min-w-[200px]'
                                      : col.id === 'cards'
                                        ? 'min-w-[200px]'
                                        : 'min-w-[140px]';
                return (
                  <TableHead
                    key={col.id}
                    className={cn('h-10 px-3 text-[11px] whitespace-nowrap', headWidthCls)}
                  >
                    {renderColumnHeader(col)}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-border">
            {isLoading ? (
              <TableRowsSkeleton rows={8} columns={tableColumns.visibleColumns.length + 1} />
            ) : applicationsItems.length ? (
              applicationsItems.map((app: Application) => {
                const selected = selection.isSelected(app.id);
                const colorMeta = getRowColorMeta(app.row_color, allRowColorOptions);
                const isRemoteUpdated = recentlyUpdatedIds.has(app.id);
                const colorTooltip = formatRowColorTooltip(app, canWrite, allRowColorOptions);
                return (
                  <TableRow
                    key={app.id}
                    data-nav-to={`/applications/${app.id}`}
                    style={!selected ? colorMeta?.rowStyle : undefined}
                    className={cn(
                      'group cursor-pointer transition-colors border-b border-border',
                      selected
                        ? 'bg-primary/[0.08] hover:bg-primary/[0.12]'
                        : colorMeta
                          ? colorMeta.rowClass
                          : 'hover:bg-muted/40',
                      isRemoteUpdated && 'ring-2 ring-inset ring-primary/50',
                    )}
                    title="Bosish — tanlash/bekor qilish, tez ikki marta — ochish"
                    onClick={() => selection.toggleOne(app.id)}
                    onDoubleClick={(e) => {
                      if ((e.target as HTMLElement).closest('[data-nav-stop="true"]')) return;
                      window.getSelection()?.removeAllRanges();
                      navigate(`/applications/${app.id}`);
                    }}
                    onContextMenu={(e) => {
                      if (!canWrite) return;
                      e.preventDefault();
                      setColorMenu({ app, x: e.clientX, y: e.clientY });
                    }}
                  >
                    <TableCell
                      data-nav-stop="true"
                      style={!selected ? colorMeta?.stickyCellStyle : undefined}
                      className={cn(
                        'w-[68px] px-2.5 text-center sticky left-0 z-10 backdrop-blur-xs transition-colors',
                        selected
                          ? 'bg-primary/[0.08]'
                          : colorMeta
                            ? colorMeta.stickyCellClass
                            : 'bg-card/95 group-hover:bg-muted/40',
                      )}
                      onClick={(e) => {
                        e.stopPropagation();
                        selection.toggleOne(app.id);
                      }}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <TableCheckbox
                          checked={selected}
                          onChange={() => selection.toggleOne(app.id)}
                          ariaLabel={`Ariza ${app.application_number || ''} ni tanlash`}
                        />
                        {canWrite ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setColorMenu({
                                app,
                                x: rect.right + 8,
                                y: rect.top - 4,
                              });
                            }}
                            title={colorTooltip}
                            aria-label={colorTooltip}
                            style={colorMeta?.dotStyle}
                            className={cn(
                              'h-3.5 w-3.5 rounded-full flex items-center justify-center transition-all cursor-pointer shrink-0',
                              'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                              colorMeta
                                ? cn(
                                    colorMeta.dotClass,
                                    'ring-2 ring-offset-1 ring-offset-background shadow-2xs hover:scale-125',
                                  )
                                : 'border border-dashed border-muted-foreground/45 bg-transparent opacity-35 group-hover:opacity-100 hover:border-primary hover:bg-primary/10 hover:scale-110',
                            )}
                          />
                        ) : colorMeta ? (
                          <span
                            title={colorTooltip}
                            style={colorMeta.dotStyle}
                            className={cn(
                              'h-3 w-3 rounded-full ring-2 ring-offset-1 ring-offset-background shrink-0',
                              colorMeta.dotClass,
                            )}
                          />
                        ) : null}
                      </div>
                    </TableCell>

                    {tableColumns.visibleColumns.map((col) => {
                      switch (col.id) {
                        case 'district_crime':
                          return (
                            <TableCell key={col.id}>
                              <div className="space-y-0.5 text-xs">
                                {app.district && (
                                  <div className="font-medium text-foreground">
                                    {app.district.name}
                                  </div>
                                )}
                                {app.crime &&
                                  (() => {
                                    const crimeLabel = app.crime.article || app.crime.title || '';
                                    const crimeInfo =
                                      app.crime.description ||
                                      allCrimes.find((c) => c.id === app.crime?.id)?.description ||
                                      null;
                                    return (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary leading-snug">
                                        <span>{crimeLabel}</span>
                                        {crimeInfo && (
                                          <InfoTooltip
                                            size="xs"
                                            title={crimeLabel}
                                            text={crimeInfo}
                                          />
                                        )}
                                      </span>
                                    );
                                  })()}
                                {!app.district && !app.crime && (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </div>
                            </TableCell>
                          );

                        case 'application_number':
                          return (
                            <TableCell key={col.id}>
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-primary whitespace-nowrap">
                                    {app.application_number || '—'}
                                  </span>
                                  {app.documents && app.documents.length > 0 && (
                                    <span
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#185abd]/10 text-[#185abd] text-[10px] font-bold"
                                      title={`${app.documents.length} ta Word hujjati biriktirilgan`}
                                    >
                                      W·{app.documents.length}
                                    </span>
                                  )}
                                </div>
                                {(app.repeat_type && app.repeat_type !== 'PRIMARY') ||
                                (app.chain_count && app.chain_count > 1) ? (
                                  <div className="flex flex-wrap items-center gap-1">
                                    {app.repeat_type === 'REPEAT' && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-warning/15 text-warning border border-warning/30">
                                        Takroriy #{app.repeat_sequence || 2}
                                      </span>
                                    )}
                                    {app.repeat_type === 'DUPLICATE' && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
                                        Dublikat
                                      </span>
                                    )}
                                    {app.repeat_type === 'SUPPLEMENTAL' && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-info/15 text-info border border-info/30">
                                        Qo‘shimcha
                                      </span>
                                    )}
                                    {(!app.repeat_type || app.repeat_type === 'PRIMARY') &&
                                      app.chain_count &&
                                      app.chain_count > 1 && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-success/15 text-success border border-success/30">
                                          Zanjir: {app.chain_count} ta
                                        </span>
                                      )}
                                  </div>
                                ) : null}
                              </div>
                            </TableCell>
                          );

                        case 'loss_amount':
                          return (
                            <TableCell key={col.id} className="whitespace-nowrap">
                              {(() => {
                                const { total, currency, nonCardCount } =
                                  getApplicationTotalLoss(app);
                                if (total <= 0) {
                                  return <span className="text-muted-foreground text-xs">—</span>;
                                }
                                return (
                                  <div className="flex flex-col items-start gap-1">
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-xs font-bold ${
                                        total >= 50_000_000
                                          ? 'bg-danger/12 text-danger border border-danger/25'
                                          : 'bg-danger/8 text-danger '
                                      }`}
                                    >
                                      {new Intl.NumberFormat('uz-UZ').format(Math.round(total))}{' '}
                                      {currency}
                                    </span>
                                    {nonCardCount > 0 && (
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-warning/12 text-warning border border-warning/25">
                                        Kredit/Nasiya: {nonCardCount} ta
                                      </span>
                                    )}
                                  </div>
                                );
                              })()}
                            </TableCell>
                          );

                        case 'status':
                          return (
                            <TableCell key={col.id}>
                              <div className="flex flex-col items-start gap-1">
                                {getStatusBadge(app.status, app.application_status)}
                                <SlaBadge app={app} />
                                {app.external_systems && app.external_systems.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5 max-w-[190px]">
                                    {app.external_systems.map((es) => {
                                      const sysName = es.external_system?.name;
                                      if (!sysName) return null;
                                      const dotColor = es.external_system?.color || '#2563EB';
                                      return (
                                        <span
                                          key={es.id || es.external_system_id}
                                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-muted/70 text-foreground border border-border/70"
                                          title={`${sysName} tizimiga kiritilgan`}
                                        >
                                          <span
                                            className="h-1.5 w-1.5 rounded-full shrink-0"
                                            style={{ backgroundColor: dotColor }}
                                          />
                                          {sysName}
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </TableCell>
                          );

                        case 'citizen':
                          return (
                            <TableCell key={col.id}>
                              {app.citizen ? (
                                <div className="flex items-start gap-1.5 text-xs">
                                  <User className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                                  <span className="font-medium leading-snug text-foreground">
                                    {app.citizen.full_name?.trim() || '—'}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                          );

                        case 'relations':
                          return (
                            <TableCell key={col.id} onClick={(e) => e.stopPropagation()}>
                              {(() => {
                                const rs = app.relations_summary;
                                const appLinks = rs?.total || 0;
                                const crimeLinks = rs?.detected_crimes_count || 0;
                                const totalAlerts = appLinks + crimeLinks;
                                if (!rs || totalAlerts <= 0) {
                                  return (
                                    <span className="text-muted-foreground text-xs pl-2">—</span>
                                  );
                                }
                                const isCritical =
                                  rs.has_fraud_card_link ||
                                  rs.has_cross_role_collision ||
                                  crimeLinks > 0;
                                const tooltipParts = [
                                  rs.cards > 0 ? `${rs.cards} ta karta` : null,
                                  (rs.suspects || 0) > 0
                                    ? `${rs.suspects} ta raqamli/tel iz`
                                    : null,
                                  rs.citizens > 0 ? `${rs.citizens} ta gumonlanuvchi shaxs` : null,
                                  rs.has_cross_role_collision ? 'Rol to‘qnashuvi!' : null,
                                  crimeLinks > 0 ? `${crimeLinks} ta aniqlangan jinoyat` : null,
                                ].filter(Boolean);
                                return (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    data-nav-to={`/applications/${app.id}/relations`}
                                    onClick={() => navigate(`/applications/${app.id}/relations`)}
                                    className={`h-7 px-2.5 text-[11px] font-semibold gap-1.5 rounded-full cursor-pointer transition-all ${
                                      isCritical
                                        ? 'bg-danger/10 text-danger border border-danger/30 hover:bg-danger/20 shadow-2xs animate-pulse'
                                        : 'bg-warning/10 text-warning border border-warning/30 hover:bg-warning/20 shadow-2xs'
                                    }`}
                                    title={`Firibgar bog‘liqliklari: ${tooltipParts.join(', ')}`}
                                  >
                                    <Link2 className="h-3 w-3 shrink-0" />
                                    <span>
                                      {rs.has_cross_role_collision
                                        ? `Rol to‘qnashuvi (${totalAlerts})`
                                        : crimeLinks > 0 && appLinks === 0
                                          ? `${crimeLinks} ta jinoyat`
                                          : `${totalAlerts} ta bog‘liqlik`}
                                    </span>
                                  </Button>
                                );
                              })()}
                            </TableCell>
                          );

                        case 'date':
                          return (
                            <TableCell
                              key={col.id}
                              className="font-mono text-xs text-muted-foreground whitespace-nowrap"
                            >
                              {app.date ? formatDateDMY(app.date) : '—'}
                            </TableCell>
                          );

                        case 'description':
                          return (
                            <TableCell key={col.id} className="max-w-[420px]">
                              {app.description?.trim() ? (
                                <p
                                  className="text-xs text-foreground/90 leading-relaxed line-clamp-3 whitespace-normal"
                                  title={app.description}
                                >
                                  {app.description}
                                </p>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                          );

                        case 'citizen_phone':
                          return (
                            <TableCell key={col.id} className="font-mono text-xs whitespace-nowrap">
                              {app.citizen?.phone_number ? (
                                <span className="text-foreground">
                                  +998 {formatPhoneDisplay(app.citizen.phone_number)}
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          );

                        case 'citizen_address': {
                          const addrParts = [
                            app.citizen?.district?.name,
                            app.citizen?.neighborhood?.name,
                            app.citizen?.address,
                          ].filter(Boolean);
                          return (
                            <TableCell key={col.id} className="max-w-[280px]">
                              {addrParts.length > 0 ? (
                                <span className="text-xs text-foreground/90 leading-snug block">
                                  {addrParts.join(', ')}
                                </span>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                          );
                        }

                        case 'cards': {
                          const senderCard =
                            app.transfer?.sender_card?.card_number ||
                            app.card?.card_number ||
                            app.transfer?.sender_card?.masked_number ||
                            app.card?.masked_number;
                          const receiverCard =
                            app.transfer?.receiver_card?.card_number ||
                            app.transfer?.receiver_card?.masked_number;
                          const destLabel =
                            app.transfer?.destination_type &&
                            app.transfer.destination_type !== 'CARD'
                              ? app.transfer.destination_label
                              : null;
                          return (
                            <TableCell key={col.id} className="font-mono text-[11px]">
                              {senderCard || receiverCard || destLabel ? (
                                <div className="space-y-1">
                                  {senderCard && (
                                    <div className="text-foreground whitespace-nowrap">
                                      <span className="text-muted-foreground mr-1">Chiqdi:</span>
                                      {formatCardNumberDisplay(senderCard)}
                                    </div>
                                  )}
                                  {receiverCard && (
                                    <div className="text-danger font-semibold whitespace-nowrap">
                                      <span className="text-muted-foreground font-normal mr-1">
                                        Tushdi:
                                      </span>
                                      {formatCardNumberDisplay(receiverCard)}
                                    </div>
                                  )}
                                  {!receiverCard && destLabel && (
                                    <div className="text-purple-600 dark:text-purple-400 font-semibold break-all">
                                      {destLabel}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-xs font-sans">—</span>
                              )}
                            </TableCell>
                          );
                        }

                        case 'crime_method':
                          return (
                            <TableCell key={col.id}>
                              <span className="text-xs text-foreground">
                                {app.crime_method
                                  ? (() => {
                                      const methodInfo =
                                        app.crime_method.description ||
                                        allCrimeMethods.find((m) => m.id === app.crime_method?.id)
                                          ?.description ||
                                        null;
                                      return (
                                        <span className="inline-flex items-center gap-1">
                                          <span>{app.crime_method.name}</span>
                                          {methodInfo && (
                                            <InfoTooltip
                                              size="xs"
                                              title={app.crime_method.name}
                                              text={methodInfo}
                                            />
                                          )}
                                        </span>
                                      );
                                    })()
                                  : '—'}
                              </span>
                            </TableCell>
                          );

                        case 'source':
                          return (
                            <TableCell key={col.id} className="whitespace-nowrap">
                              {app.source?.name ? (
                                <Badge variant="outline" className="text-[10px] font-semibold">
                                  {app.source.name}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                          );

                        case 'decision':
                          return (
                            <TableCell key={col.id}>
                              {app.decision_number ? (
                                <div className="font-mono text-xs text-foreground">
                                  {app.decision_number}
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                          );

                        case 'awareness':
                          return (
                            <TableCell key={col.id}>
                              {app.awareness_status ? (
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    'text-[10px] font-semibold',
                                    app.awareness_status.is_informed
                                      ? 'border-success/35 text-success bg-success/10'
                                      : 'border-warning/35 text-warning bg-warning/10',
                                  )}
                                >
                                  {app.awareness_status.name}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                          );

                        case 'officer_notes':
                          return (
                            <TableCell key={col.id} className="max-w-[340px]">
                              {app.officer_notes?.trim() ? (
                                <p
                                  className="text-xs text-foreground/90 leading-relaxed line-clamp-3 whitespace-normal"
                                  title={app.officer_notes}
                                >
                                  {app.officer_notes}
                                </p>
                              ) : (
                                <span className="text-muted-foreground text-xs">—</span>
                              )}
                            </TableCell>
                          );

                        case 'created_by': {
                          const author = [app.created_by?.last_name, app.created_by?.first_name]
                            .filter(Boolean)
                            .join(' ')
                            .trim();
                          return (
                            <TableCell key={col.id} className="whitespace-nowrap">
                              <span className="text-xs text-foreground">
                                {author || app.created_by?.username || '—'}
                              </span>
                            </TableCell>
                          );
                        }

                        default:
                          return null;
                      }
                    })}
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={tableColumns.visibleColumns.length + 1}
                  className="text-center py-10 text-muted-foreground"
                >
                  Hech qanday ariza topilmadi
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        {applicationsMeta.total > 0 && (
          <PaginationBar
            page={applicationsMeta.page}
            totalPages={applicationsMeta.totalPages}
            total={applicationsMeta.total}
            limit={limit}
            hasNextPage={hasNextPage}
            hasPreviousPage={applicationsMeta.hasPreviousPage}
            onPageChange={(p) => setPage(p)}
            onLimitChange={(newLimit) => {
              setLimit(newLimit);
              setPage(1);
            }}
            isLoading={isLoading}
            supportsInfiniteScroll
            loadedCount={applicationsItems.length}
            isFetchingNextPage={isFetchingNextPage}
            onLoadMore={fetchNextPage}
            sentinelRef={sentinelRef}
          />
        )}
      </Card>

      {/* O'NG TOMONDAN SLIDE-OVER OCHILADIGAN STATISTIKA SHEET */}
      <ApplicationsStatsPanel
        isOpen={statsSheet.isOpen}
        onOpen={statsSheet.open}
        onClose={statsSheet.close}
        dateFromFilter={dateFromFilter}
        dateToFilter={dateToFilter}
        filteredTotal={applicationsMeta.total}
        hasActiveTableFilters={activeFiltersCount > 0}
        activeDistrictId={districtFilter}
        onSelectDistrict={(dId) => {
          setDistrictFilter(dId);
          setPage(1);
        }}
        activeStatusFilter={
          allApplicationStatuses.find((st) => st.id === statusFilter)?.code || statusFilter
        }
        onSelectStatus={(stCode) => {
          if (!stCode) {
            setStatusFilter('');
            setPage(1);
            return;
          }
          const matchedStatus = allApplicationStatuses.find(
            (st) => st.code?.toUpperCase() === stCode.toUpperCase(),
          );
          setStatusFilter(matchedStatus?.id || stCode);
          setPage(1);
        }}
      />

      {/* BULK DELETE CONFIRMATION */}
      <ConfirmDialog
        open={isBulkDeleteOpen}
        onOpenChange={setIsBulkDeleteOpen}
        title={`${selection.effectiveSelectedCount.toLocaleString()} ta arizani o‘chirish`}
        description="Tanlangan barcha arizalarni o‘chirishni tasdiqlaysizmi?"
        confirmText="Ha, barchasini o‘chirish"
        cancelText="Bekor qilish"
        variant="destructive"
        isLoading={isBulkDeleting}
        requireConfirmText={
          selection.selectionScope === 'all_filtered' || selection.effectiveSelectedCount >= 50
            ? String(selection.effectiveSelectedCount)
            : undefined
        }
        onConfirm={handleBulkDelete}
      />

      {isBulkStatusOpen && (
        <Suspense fallback={null}>
          <BulkStatusDialog
            ids={selection.selectedIds}
            count={selection.effectiveSelectedCount}
            allByFilter={selection.selectionScope === 'all_filtered'}
            onClose={() => setIsBulkStatusOpen(false)}
            onSuccess={() => {
              selection.clearSelection();
              setIsBulkStatusOpen(false);
            }}
          />
        </Suspense>
      )}

      {/* DELETE CONFIRMATION DIALOG (SHADCN ALERT DIALOG) */}
      <ConfirmDialog
        open={deleteTargetId !== null}
        onOpenChange={(open) => !open && setDeleteTargetId(null)}
        title="Arizani o‘chirish"
        description="Ushbu arizani butunlay o‘chirib tashlamoqchimisiz? Ushbu amal qaytarilmaydi."
        confirmText="Ha, o‘chirilsin"
        cancelText="Bekor qilish"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTargetId) {
            deleteMutation.mutate(deleteTargetId, {
              onSettled: () => setDeleteTargetId(null),
            });
          }
        }}
      />

      {/* WORD HUJJATI NOMINI SO'RASH DIALOGI */}
      {createWordForApp && (
        <Suspense fallback={null}>
          <CreateWordDialog
            isOpen={!!createWordForApp}
            applicationNumber={createWordForApp?.application_number}
            isLoading={isCreatingWord}
            onClose={() => setCreateWordForApp(null)}
            onSubmit={(title) => handleConfirmCreateWord(title)}
          />
        </Suspense>
      )}

      {/* SHABLONDAN YAKKA WORD YARATISH MODALI */}
      {templateGenForApp && (
        <Suspense fallback={null}>
          <TemplateGeneratorModal
            isOpen={!!templateGenForApp}
            onClose={() => setTemplateGenForApp(null)}
            applicationId={templateGenForApp?.id}
            applicationNumber={templateGenForApp?.application_number}
            onSuccess={(newDocId) => {
              const appRef = templateGenForApp;
              setTemplateGenForApp(null);
              void queryClient.invalidateQueries({ queryKey: ['applications'] });
              if (appRef) {
                setSelectedAppForWord(appRef);
                setActiveDocId(newDocId);
              }
            }}
          />
        </Suspense>
      )}

      {/* YIG'MA SHABLONDAN WORD (.DOCX) HISOBOT YUKLAB OLISH MODALI */}
      {bulkDocxModal.isOpen && (
        <Suspense fallback={null}>
          <BulkTemplateGeneratorModal
            isOpen={bulkDocxModal.isOpen}
            onClose={() => setBulkDocxModal((prev) => ({ ...prev, isOpen: false }))}
            target="application"
            selectionMode={bulkDocxModal.mode}
            selectedIds={selection.selectedIds}
            filters={currentFiltersPayload}
            estimatedCount={
              bulkDocxModal.mode === 'ids'
                ? selection.selectedIds.length
                : selection.effectiveSelectedCount || applicationsMeta.total
            }
          />
        </Suspense>
      )}

      {/* QATOR RANGINI TANLASH UCHUN SUZUVCHI PALITRA */}
      {colorMenu && (
        <RowColorFloatingMenu
          app={colorMenu.app}
          x={colorMenu.x}
          y={colorMenu.y}
          colors={activeRowColorOptions}
          allColors={allRowColorOptions}
          isUpdating={rowColorMutation.isPending}
          onSelect={(color) =>
            rowColorMutation.mutate({
              id: colorMenu.app.id,
              row_color: color,
            })
          }
          onClose={() => setColorMenu(null)}
        />
      )}

      {/* ONLYOFFICE DOCUMENT EDITOR MODAL */}
      {selectedAppForWord && activeDocId && (
        <Suspense fallback={null}>
          <DocumentEditorModal
            documentId={activeDocId}
            application={selectedAppForWord}
            isOpen={!!activeDocId}
            onClose={() => {
              setActiveDocId(null);
              setSelectedAppForWord(null);
              queryClient.invalidateQueries({ queryKey: ['applications'] });
            }}
            onSaved={() => {
              queryClient.invalidateQueries({ queryKey: ['applications'] });
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
