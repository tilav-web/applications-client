import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  FileSpreadsheet,
  FileText,
  Gavel,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Table as TableIcon,
  X,
} from 'lucide-react';
import React, { lazy, Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import {
  DistrictReportFiltersBar,
  ReportFilterSelect,
} from '@/components/reports/district-report-filters';
import {
  type ActiveFilterChipItem,
  EMPTY_METHODS_LIST,
  formatAmountChipLabel,
  parseFilterAmountInput,
} from '@/components/reports/district-report-filters.util';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageSkeleton } from '@/components/ui/page-skeletons';
import { PaginationBar } from '@/components/ui/pagination-bar';
import { toast } from '@/components/ui/sonner';
import { useDebounce } from '@/hooks/use-debounce';
import { crimeMethodsApi, crimesApi, districtsApi, reportsApi } from '@/lib/api';
import { formatLocalDateISO } from '@/lib/date';
import { getErrorMessage } from '@/lib/error';
import { queryKeys } from '@/lib/query-keys';
import { cn } from '@/lib/utils';
import type { Crime, District } from '@/types/models';

const loadApplicationsStatistics = () => import('@/pages/applications-statistics-page');
const loadCriminalCasesStatistics = () => import('@/pages/criminal-cases-statistics-page');
const loadUnifiedDistrictReport = () => import('@/pages/unified-district-report-tab');

const ApplicationsStatisticsTab = lazy(() =>
  loadApplicationsStatistics().then((m) => ({ default: m.ApplicationsStatisticsPage })),
);
const CriminalCasesStatisticsTab = lazy(() =>
  loadCriminalCasesStatistics().then((m) => ({ default: m.CriminalCasesStatisticsPage })),
);
const UnifiedDistrictReportTab = lazy(() =>
  loadUnifiedDistrictReport().then((m) => ({ default: m.UnifiedDistrictReportTab })),
);

const EMPTY_DISTRICTS: District[] = [];
const EMPTY_CRIMES: Crime[] = [];

type ReportTab = 'matrix' | 'services' | 'registry' | 'applications' | 'criminal-cases' | 'unified';

function parseReportTab(raw: string | null): ReportTab {
  if (
    raw === 'services' ||
    raw === 'registry' ||
    raw === 'matrix' ||
    raw === 'applications' ||
    raw === 'criminal-cases' ||
    raw === 'unified'
  ) {
    return raw;
  }
  return 'matrix';
}

export function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const todayStr = formatLocalDateISO();

  const activeTab: ReportTab = parseReportTab(searchParams.get('tab'));
  const urlDateParam = searchParams.get('date');
  const [manualDate, setManualDate] = useState<string | null>(null);
  const date =
    manualDate ??
    (urlDateParam && /^\d{4}-\d{2}-\d{2}$/.test(urlDateParam) ? urlDateParam : todayStr);

  const setDate = (nextDate: string) => {
    setManualDate(nextDate);
  };

  const handleTabChange = (nextTab: ReportTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', nextTab);
        return next;
      },
      { replace: true },
    );
  };
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Batafsil Reestr alohida aniq filtrlari (AND mantiqida)
  const [regAppNum, setRegAppNum] = useState<string>('');
  const debouncedRegAppNum = useDebounce(regAppNum, 300);
  const [regCitizen, setRegCitizen] = useState<string>('');
  const debouncedRegCitizen = useDebounce(regCitizen, 300);
  const [regCard, setRegCard] = useState<string>('');
  const debouncedRegCard = useDebounce(regCard, 300);
  const [regPhone, setRegPhone] = useState<string>('');
  const debouncedRegPhone = useDebounce(regPhone, 300);
  const [regDesc, setRegDesc] = useState<string>('');
  const debouncedRegDesc = useDebounce(regDesc, 300);

  const [districtFilter, setDistrictFilter] = useState<string>('');
  const [crimeFilter, setCrimeFilter] = useState<string>('');
  const [crimeMethodFilter, setCrimeMethodFilter] = useState<string>('');
  const [minAmountFilter, setMinAmountFilter] = useState<string>('');
  const [maxAmountFilter, setMaxAmountFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [repeatTypeFilter, setRepeatTypeFilter] = useState<string>('');
  const [hasCriminalCaseFilter, setHasCriminalCaseFilter] = useState<string>('');
  const [searchDistrictText, setSearchDistrictText] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(50);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const parsedMinAmount = parseFilterAmountInput(minAmountFilter);
  const parsedMaxAmount = parseFilterAmountInput(maxAmountFilter);

  const clearSharedReportFilters = () => {
    setRegAppNum('');
    setRegCitizen('');
    setRegCard('');
    setRegPhone('');
    setRegDesc('');
    setDistrictFilter('');
    setCrimeFilter('');
    setCrimeMethodFilter('');
    setMinAmountFilter('');
    setMaxAmountFilter('');
    setStatusFilter('');
    setRepeatTypeFilter('');
    setHasCriminalCaseFilter('');
    setPage(1);
  };

  // Master references queries
  const { data: districtsData } = useQuery({
    queryKey: queryKeys.references.districtsSelect,
    queryFn: () => districtsApi.getAll({ limit: 500 }),
    staleTime: 10 * 60 * 1000,
    enabled: activeTab === 'matrix' || activeTab === 'services' || activeTab === 'registry',
  });
  const districts = useMemo(
    () =>
      (districtsData?.items ?? EMPTY_DISTRICTS).filter(
        (d) => !d.region || d.region.code === 'QASHQADARYO',
      ),
    [districtsData?.items],
  );

  const { data: crimesData } = useQuery({
    queryKey: queryKeys.references.crimesSelect,
    queryFn: () => crimesApi.getAll({ limit: 100 }),
    staleTime: 5 * 60 * 1000,
    enabled: activeTab === 'matrix' || activeTab === 'services' || activeTab === 'registry',
  });
  const crimes = useMemo(
    () => (crimesData?.items ?? EMPTY_CRIMES).filter((c) => !c.scope || c.scope === 'APPLICATION'),
    [crimesData?.items],
  );

  const { data: crimeMethodsData } = useQuery({
    queryKey: ['crime-methods-active', crimeFilter || null],
    queryFn: () => crimeMethodsApi.getAllActive(crimeFilter || undefined),
    staleTime: 5 * 60 * 1000,
    enabled: activeTab === 'registry',
  });
  const crimeMethods = crimeMethodsData ?? EMPTY_METHODS_LIST;

  const matrixFilterParams = useMemo(
    () => ({
      date: date || undefined,
      districtId: districtFilter || undefined,
      crimeId: crimeFilter || undefined,
      minAmount: parsedMinAmount,
      maxAmount: parsedMaxAmount,
      repeatType: repeatTypeFilter || undefined,
      hasCriminalCase: hasCriminalCaseFilter || undefined,
    }),
    [
      date,
      districtFilter,
      crimeFilter,
      parsedMinAmount,
      parsedMaxAmount,
      repeatTypeFilter,
      hasCriminalCaseFilter,
    ],
  );

  const servicesFilterParams = useMemo(
    () => ({
      date: date || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      districtId: districtFilter || undefined,
      crimeId: crimeFilter || undefined,
      minAmount: parsedMinAmount,
      maxAmount: parsedMaxAmount,
      hasCriminalCase: hasCriminalCaseFilter || undefined,
    }),
    [
      date,
      startDate,
      endDate,
      districtFilter,
      crimeFilter,
      parsedMinAmount,
      parsedMaxAmount,
      hasCriminalCaseFilter,
    ],
  );

  // 1. Matrix Report Query
  const matrixQuery = useQuery({
    queryKey: ['reports', 'matrix', matrixFilterParams],
    queryFn: () => reportsApi.getOperationalMatrix(matrixFilterParams),
    enabled: activeTab === 'matrix',
    staleTime: 45_000,
  });

  // 2. Department Services Query
  const servicesQuery = useQuery({
    queryKey: ['reports', 'services', servicesFilterParams],
    queryFn: () => reportsApi.getDepartmentServices(servicesFilterParams),
    enabled: activeTab === 'services',
    staleTime: 45_000,
  });

  // 3. Registry Report Query
  const registryQuery = useQuery({
    queryKey: [
      'reports',
      'registry',
      debouncedRegAppNum,
      debouncedRegCitizen,
      debouncedRegCard,
      debouncedRegPhone,
      debouncedRegDesc,
      districtFilter,
      crimeFilter,
      crimeMethodFilter,
      statusFilter,
      hasCriminalCaseFilter,
      parsedMinAmount,
      parsedMaxAmount,
      startDate,
      endDate,
      page,
      limit,
    ],
    queryFn: () =>
      reportsApi.getRegistryReport({
        applicationNumber: debouncedRegAppNum.trim() || undefined,
        citizenName: debouncedRegCitizen.trim() || undefined,
        cardNumber: debouncedRegCard.trim() || undefined,
        phoneNumber: debouncedRegPhone.trim() || undefined,
        description: debouncedRegDesc.trim() || undefined,
        districtId: districtFilter || undefined,
        crimeId: crimeFilter || undefined,
        crimeMethodId: crimeMethodFilter || undefined,
        status: statusFilter || undefined,
        hasCriminalCase: hasCriminalCaseFilter || undefined,
        minAmount: parsedMinAmount,
        maxAmount: parsedMaxAmount,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit,
      }),
    enabled: activeTab === 'registry',
    staleTime: 45_000,
  });

  const activeChipsForTab = useMemo<ActiveFilterChipItem[]>(() => {
    const chips: ActiveFilterChipItem[] = [];
    const amountChip = formatAmountChipLabel(minAmountFilter, maxAmountFilter);
    if (amountChip) {
      chips.push({
        key: 'amount',
        label: amountChip,
        onClear: () => {
          setMinAmountFilter('');
          setMaxAmountFilter('');
          setPage(1);
        },
      });
    }
    if (districtFilter) {
      const d = districts.find((item) => item.id === districtFilter);
      chips.push({
        key: 'district',
        label: `Hudud: ${d ? d.name : districtFilter}`,
        onClear: () => {
          setDistrictFilter('');
          setPage(1);
        },
      });
    }
    if (crimeFilter) {
      const c = crimes.find((item) => item.id === crimeFilter);
      chips.push({
        key: 'crime',
        label: `Jinoyat: ${c ? c.title || c.article : crimeFilter}`,
        onClear: () => {
          setCrimeFilter('');
          setCrimeMethodFilter('');
          setPage(1);
        },
      });
    }
    if (activeTab === 'registry' && crimeMethodFilter) {
      const m = crimeMethods.find((item) => item.id === crimeMethodFilter);
      chips.push({
        key: 'method',
        label: `Usul: ${m ? m.name : crimeMethodFilter}`,
        onClear: () => {
          setCrimeMethodFilter('');
          setPage(1);
        },
      });
    }
    if (activeTab === 'registry' && statusFilter) {
      const statusLabels: Record<string, string> = {
        NEW: 'Yangi',
        IN_PROGRESS: 'Jarayonda',
        RESOLVED: 'Hal qilindi',
        REJECTED: 'Rad etildi',
      };
      chips.push({
        key: 'status',
        label: `Holat: ${statusLabels[statusFilter] || statusFilter}`,
        onClear: () => {
          setStatusFilter('');
          setPage(1);
        },
      });
    }
    if (activeTab === 'matrix' && repeatTypeFilter) {
      chips.push({
        key: 'repeat',
        label: `Turi: ${repeatTypeFilter === 'PRIMARY' ? 'Birlamchi' : 'Takroriy'}`,
        onClear: () => setRepeatTypeFilter(''),
      });
    }
    if (hasCriminalCaseFilter) {
      chips.push({
        key: 'criminal_case',
        label: hasCriminalCaseFilter === 'true' ? 'J/I: Qo‘zg‘atilgan' : 'J/I: Qo‘zg‘atilmagan',
        onClear: () => {
          setHasCriminalCaseFilter('');
          setPage(1);
        },
      });
    }
    if (activeTab === 'registry') {
      if (regAppNum.trim()) {
        chips.push({
          key: 'app_num',
          label: `Ariza №: ${regAppNum.trim()}`,
          onClear: () => {
            setRegAppNum('');
            setPage(1);
          },
        });
      }
      if (regCitizen.trim()) {
        chips.push({
          key: 'citizen',
          label: `F.I.SH: ${regCitizen.trim()}`,
          onClear: () => {
            setRegCitizen('');
            setPage(1);
          },
        });
      }
      if (regCard.trim()) {
        chips.push({
          key: 'card',
          label: `Karta: ${regCard.trim()}`,
          onClear: () => {
            setRegCard('');
            setPage(1);
          },
        });
      }
      if (regPhone.trim()) {
        chips.push({
          key: 'phone',
          label: `Tel: ${regPhone.trim()}`,
          onClear: () => {
            setRegPhone('');
            setPage(1);
          },
        });
      }
      if (regDesc.trim()) {
        chips.push({
          key: 'desc',
          label: `Fabula: ${regDesc.trim()}`,
          onClear: () => {
            setRegDesc('');
            setPage(1);
          },
        });
      }
    }
    return chips;
  }, [
    activeTab,
    minAmountFilter,
    maxAmountFilter,
    districtFilter,
    crimeFilter,
    crimeMethodFilter,
    statusFilter,
    repeatTypeFilter,
    hasCriminalCaseFilter,
    regAppNum,
    regCitizen,
    regCard,
    regPhone,
    regDesc,
    districts,
    crimes,
    crimeMethods,
  ]);

  const isLoading =
    (activeTab === 'matrix' && matrixQuery.isLoading) ||
    (activeTab === 'services' && servicesQuery.isLoading) ||
    (activeTab === 'registry' && registryQuery.isLoading);

  const isFetching =
    (activeTab === 'matrix' && matrixQuery.isFetching) ||
    (activeTab === 'services' && servicesQuery.isFetching) ||
    (activeTab === 'registry' && registryQuery.isFetching);

  // Refresh handler
  const handleRefresh = async () => {
    const res =
      activeTab === 'matrix'
        ? await matrixQuery.refetch()
        : activeTab === 'services'
          ? await servicesQuery.refetch()
          : activeTab === 'registry'
            ? await registryQuery.refetch()
            : null;
    if (res?.isError) {
      toast.error('Hisobot ma’lumotlarini yangilashda xatolik yuz berdi');
    } else if (res) {
      toast.info('Hisobot ma’lumotlari yangilandi');
    }
  };

  // Quick Date setters (mahalliy vaqt mintaqasi bo'yicha)
  const setQuickDate = (type: 'today' | 'yesterday' | 'monthStart') => {
    const now = new Date();
    if (type === 'today') {
      setDate(formatLocalDateISO(now));
    } else if (type === 'yesterday') {
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      setDate(formatLocalDateISO(yesterday));
    } else if (type === 'monthStart') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setDate(formatLocalDateISO(start));
    }
  };

  // Excel Export Handler
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      toast.info('Excel hisoboti shakllantirilmoqda, iltimos kuting...');

      let blob: Blob;
      let filename = 'Hisobot.xlsx';

      if (activeTab === 'matrix') {
        blob = await reportsApi.exportOperationalMatrixExcel(matrixFilterParams);
        filename = `Viloyat_Tezkor_Svodkasi_${date || todayStr}.xlsx`;
      } else if (activeTab === 'services') {
        blob = await reportsApi.exportDepartmentServicesExcel(servicesFilterParams);
        filename = `Sohaviy_Xizmatlar_Tahlili_${date || todayStr}.xlsx`;
      } else {
        blob = await reportsApi.exportRegistryExcel({
          applicationNumber: debouncedRegAppNum.trim() || undefined,
          citizenName: debouncedRegCitizen.trim() || undefined,
          cardNumber: debouncedRegCard.trim() || undefined,
          phoneNumber: debouncedRegPhone.trim() || undefined,
          description: debouncedRegDesc.trim() || undefined,
          districtId: districtFilter || undefined,
          crimeId: crimeFilter || undefined,
          crimeMethodId: crimeMethodFilter || undefined,
          status: statusFilter || undefined,
          hasCriminalCase: hasCriminalCaseFilter || undefined,
          minAmount: parsedMinAmount,
          maxAmount: parsedMaxAmount,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        });
        filename = `Batafsil_Analitik_Reestr_${todayStr}.xlsx`;
      }

      const url = window.URL.createObjectURL(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      toast.success('Excel hisoboti muvaffaqiyatli yuklab olindi!');
    } catch (err) {
      toast.error(`Excel faylini yuklab olishda xatolik: ${getErrorMessage(err)}`);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className={cn(
        'space-y-3 transition-all duration-200',
        isFullscreen && 'fixed inset-0 z-50 overflow-auto bg-background p-4 sm:p-6',
      )}
    >
      {/* 1. Zamonaviy bir qatorli hisobot bo'limlari (Tabs) */}
      <div
        role="tablist"
        aria-label="Hisobot bo‘limlari"
        className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border/80 bg-muted/60 p-1"
      >
        {[
          {
            id: 'matrix' as const,
            label: 'Tezkor svodka',
            icon: FileText,
          },
          {
            id: 'services' as const,
            label: 'Sohaviy xizmatlar',
            icon: Layers,
          },
          {
            id: 'registry' as const,
            label: 'Tahliliy reestr',
            icon: TableIcon,
          },
          {
            id: 'applications' as const,
            label: 'Arizalar statistikasi',
            icon: FileText,
            preload: loadApplicationsStatistics,
          },
          {
            id: 'criminal-cases' as const,
            label: 'Qo‘zg‘atilgan J/I',
            icon: Gavel,
            preload: loadCriminalCasesStatistics,
          },
          {
            id: 'unified' as const,
            label: 'Umumiy svodka',
            icon: TableIcon,
            preload: loadUnifiedDistrictReport,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onMouseEnter={() => tab.preload && void tab.preload()}
              onFocus={() => tab.preload && void tab.preload()}
              onClick={() => handleTabChange(tab.id)}
              className={cn(
                'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer shrink-0',
                isActive
                  ? 'bg-card text-primary shadow-xs border border-border/80 font-semibold'
                  : 'text-muted-foreground hover:text-foreground hover:bg-background/50 border border-transparent',
              )}
            >
              <Icon
                className={cn('h-3.5 w-3.5 shrink-0', isActive ? 'text-primary' : 'opacity-70')}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 2. 1-3 Tablar uchun Yagona Boshqaruv va Filtr Paneli */}
      {(activeTab === 'matrix' || activeTab === 'services' || activeTab === 'registry') && (
        <Card className="p-3 gap-2.5 border-border/80 bg-card shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {activeTab !== 'registry' ? (
                <>
                  <div className="inline-flex items-center rounded-lg border border-border/70 bg-muted/50 p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setQuickDate('today')}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer',
                        date === todayStr
                          ? 'bg-card text-foreground shadow-2xs font-semibold'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      Bugun
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDate('yesterday')}
                      className="px-2.5 py-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                    >
                      Kecha
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDate('monthStart')}
                      className="px-2.5 py-1 rounded-md text-xs font-medium text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                    >
                      Oy boshi
                    </button>
                  </div>

                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="h-8 w-36 pl-8 text-xs font-mono"
                    />
                  </div>
                </>
              ) : null}

              {(activeTab === 'services' || activeTab === 'registry') && (
                <div className="flex items-center gap-1.5">
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Boshlanish sanasi"
                    className="h-8 w-34 text-xs font-mono"
                  />
                  <span className="text-xs text-muted-foreground">—</span>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Tugash sanasi"
                    className="h-8 w-34 text-xs font-mono"
                  />
                </div>
              )}

              {activeTab === 'registry' && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground pl-1">
                  <span>
                    Topildi:{' '}
                    <strong className="text-foreground font-mono">
                      {registryQuery.data?.total || 0} ta
                    </strong>
                  </span>
                  <span className="text-border">|</span>
                  <span>
                    {(registryQuery.data?.total || 0) > (registryQuery.data?.items?.length || 0)
                      ? 'Sahifadagi zarar:'
                      : 'Zarar:'}{' '}
                    <strong className="text-rose-600 dark:text-rose-400 font-mono">
                      {(
                        registryQuery.data?.items?.reduce(
                          (sum, it) => sum + (Number(it.loss_amount) || 0),
                          0,
                        ) || 0
                      ).toLocaleString()}{' '}
                      UZS
                    </strong>
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab !== 'registry' && (
                <div className="relative w-full sm:w-52">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={searchDistrictText}
                    onChange={(e) => setSearchDistrictText(e.target.value)}
                    placeholder="Tuman / shahar qidirish..."
                    aria-label="Tuman nomi bo‘yicha qidirish"
                    className="h-8 pl-8 pr-7 text-xs"
                  />
                  {searchDistrictText && (
                    <button
                      type="button"
                      onClick={() => setSearchDistrictText('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      aria-label="Qidiruvni tozalash"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={isLoading || isFetching}
                className="h-8 gap-1.5 text-xs cursor-pointer"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
                <span>Yangilash</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportExcel}
                disabled={isExporting || isLoading}
                className="h-8 gap-1.5 text-xs border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
              >
                {isExporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                <span>Excel (.xlsx)</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setIsFullscreen((v) => !v)}
                className="h-8 w-8 cursor-pointer"
                title={isFullscreen ? 'Oddiy ekran' : 'To‘liq ekran'}
                aria-label={isFullscreen ? 'Oddiy ekran' : 'To‘liq ekran'}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>

          <DistrictReportFiltersBar
            idPrefix={`reports-${activeTab}`}
            minAmount={minAmountFilter}
            maxAmount={maxAmountFilter}
            onAmountRangeCommit={(nextMin, nextMax) => {
              setMinAmountFilter(nextMin);
              setMaxAmountFilter(nextMax);
              setPage(1);
            }}
            crimeId={crimeFilter}
            onCrimeIdChange={(val) => {
              setCrimeFilter(val);
              setPage(1);
            }}
            crimeMethodId={crimeMethodFilter}
            onCrimeMethodIdChange={(val) => {
              setCrimeMethodFilter(val);
              setPage(1);
            }}
            crimes={crimes}
            crimeMethods={crimeMethods}
            showMethodFilter={activeTab === 'registry'}
            activeChips={activeChipsForTab}
            onClearAll={clearSharedReportFilters}
          >
            <ReportFilterSelect
              id={`reports-${activeTab}-district`}
              label="Shahar / Tuman"
              value={districtFilter}
              onChange={(val) => {
                setDistrictFilter(val);
                setPage(1);
              }}
            >
              <option value="">Barcha tumanlar</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </ReportFilterSelect>

            <ReportFilterSelect
              id={`reports-${activeTab}-has-cc`}
              label="Jinoyat ishi"
              value={hasCriminalCaseFilter}
              onChange={(val) => {
                setHasCriminalCaseFilter(val);
                setPage(1);
              }}
            >
              <option value="">Barchasi</option>
              <option value="true">J/I qo‘zg‘atilgan</option>
              <option value="false">J/I qo‘zg‘atilmagan</option>
            </ReportFilterSelect>

            {activeTab === 'matrix' && (
              <ReportFilterSelect
                id="reports-matrix-repeat"
                label="Murojaat turi"
                value={repeatTypeFilter}
                onChange={setRepeatTypeFilter}
              >
                <option value="">Barchasi</option>
                <option value="PRIMARY">Birlamchi</option>
                <option value="ALL_REPEAT">Barcha takroriy</option>
              </ReportFilterSelect>
            )}

            {activeTab === 'registry' && (
              <>
                <ReportFilterSelect
                  id="reports-registry-status"
                  label="Ariza holati"
                  value={statusFilter}
                  onChange={(val) => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                >
                  <option value="">Barchasi</option>
                  <option value="NEW">Yangi</option>
                  <option value="IN_PROGRESS">Jarayonda</option>
                  <option value="RESOLVED">Hal qilindi</option>
                  <option value="REJECTED">Rad etildi</option>
                </ReportFilterSelect>

                <div className="space-y-1">
                  <label
                    htmlFor="reports-registry-appnum"
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    Ariza raqami
                  </label>
                  <Input
                    id="reports-registry-appnum"
                    value={regAppNum}
                    onChange={(e) => {
                      setRegAppNum(e.target.value);
                      setPage(1);
                    }}
                    placeholder="M0110224..."
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reports-registry-citizen"
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    Arizachi F.I.SH
                  </label>
                  <Input
                    id="reports-registry-citizen"
                    value={regCitizen}
                    onChange={(e) => {
                      setRegCitizen(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Familiya / ism..."
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reports-registry-card"
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    Karta raqami
                  </label>
                  <Input
                    id="reports-registry-card"
                    value={regCard}
                    onChange={(e) => {
                      setRegCard(e.target.value);
                      setPage(1);
                    }}
                    placeholder="8600 / 9860..."
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reports-registry-phone"
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    Telefon raqami
                  </label>
                  <Input
                    id="reports-registry-phone"
                    value={regPhone}
                    onChange={(e) => {
                      setRegPhone(e.target.value);
                      setPage(1);
                    }}
                    placeholder="90 123 45 67..."
                    className="h-8 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="reports-registry-desc"
                    className="block text-[11px] font-medium text-muted-foreground"
                  >
                    Fabula / Mazmuni
                  </label>
                  <Input
                    id="reports-registry-desc"
                    value={regDesc}
                    onChange={(e) => {
                      setRegDesc(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Qisqacha mazmun..."
                    className="h-8 text-xs"
                  />
                </div>

                <ReportFilterSelect
                  id="reports-registry-limit"
                  label="Sahifada ko‘rsatish"
                  value={String(limit)}
                  onChange={(val) => {
                    setLimit(Number(val));
                    setPage(1);
                  }}
                >
                  <option value="25">25 tadan</option>
                  <option value="50">50 tadan</option>
                  <option value="100">100 tadan</option>
                </ReportFilterSelect>
              </>
            )}
          </DistrictReportFiltersBar>
        </Card>
      )}

      {/* 3. Main Report Content */}
      <div className="relative">
        {isLoading && (
          <div className="absolute inset-0 z-30 flex items-center justify-center rounded-xl bg-white/70 backdrop-blur-xs dark:bg-slate-900/70">
            <div className="flex flex-col items-center gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Hisobot hisoblanmoqda...
              </p>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 1: VILOYAT TEZKOR SVODKASI (Image 1 replica)          */}
        {/* ========================================================= */}
        {activeTab === 'matrix' && (
          <Card className="overflow-hidden border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {/* Table Information banner */}
            <div className="flex flex-wrap items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
              <div className="flex items-center gap-2 font-medium">
                <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
                <span>
                  Viloyat bo‘yicha hisobot sanasi:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {matrixQuery.data?.date || date}
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span>
                  Oylik davr:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {(matrixQuery.data?.date || date).substring(0, 7)}
                  </strong>
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Jadvalni gorizontal surish orqali barcha ko‘rsatkichlarni ko‘rishingiz mumkin
              </div>
            </div>

            {/* Scrollable multi-header operational table */}
            <div className="relative max-h-[75vh] overflow-x-auto overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full min-w-[2400px] border-collapse text-center text-xs">
                <thead className="sticky top-0 z-30 shadow-xs">
                  {/* Header Row 1 */}
                  <tr className="border-b border-slate-300 font-bold text-slate-800 dark:border-slate-700 dark:text-slate-200">
                    <th
                      rowSpan={2}
                      className="w-12 whitespace-nowrap border-r border-slate-300 bg-slate-100 px-2 py-2 text-center text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      №
                    </th>
                    <th
                      rowSpan={2}
                      className="w-44 whitespace-nowrap border-r border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      Shahar / tumanlar
                    </th>
                    <th
                      colSpan={7}
                      className="whitespace-nowrap border-r border-rose-300 bg-rose-100 py-2 text-rose-950 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200"
                    >
                      1 kunda, shundan
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-sky-300 bg-sky-100 py-2 text-sky-950 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200"
                    >
                      168-m
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-blue-300 bg-blue-100 py-2 text-blue-950 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200"
                    >
                      169-m
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-slate-300 bg-slate-200 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      boshqa
                    </th>
                    <th
                      colSpan={6}
                      className="whitespace-nowrap border-r border-amber-300 bg-amber-100 py-2 text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
                    >
                      Murojaatlar
                    </th>
                    <th
                      colSpan={3}
                      className="whitespace-nowrap border-r border-teal-300 bg-teal-100 py-2 text-teal-950 dark:border-teal-900 dark:bg-teal-950 dark:text-teal-200"
                    >
                      Jarayonda
                    </th>
                    <th
                      colSpan={7}
                      className="whitespace-nowrap border-r border-emerald-300 bg-emerald-100 py-2 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                    >
                      JI qo‘zg‘atish rad etilgan
                    </th>
                    <th
                      rowSpan={2}
                      className="w-28 whitespace-nowrap border-r border-amber-300 bg-amber-200 px-2 py-2 text-center font-bold text-amber-950 dark:border-amber-800 dark:bg-amber-900 dark:text-amber-100"
                    >
                      Jinoyat ishi qo‘zg‘atilgan (Х/Й)
                    </th>
                    <th
                      colSpan={3}
                      className="whitespace-nowrap border-slate-300 bg-orange-100 py-2 text-orange-950 dark:border-slate-700 dark:bg-orange-950 dark:text-orange-200"
                    >
                      Boshqa
                    </th>
                  </tr>

                  {/* Header Row 2 */}
                  <tr className="border-b border-slate-300 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300">
                    {/* 1 kunda */}
                    <th className="w-24 whitespace-nowrap border-b border-r border-rose-200 bg-rose-50 px-2 py-1.5 text-rose-900 dark:border-rose-900 dark:bg-rose-900/40 dark:text-rose-200">
                      {date ? `${date} кунидаги` : 'Кунидаги'}
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-rose-200 bg-rose-50 px-2 py-1.5 text-rose-900 dark:border-rose-900 dark:bg-rose-900/40 dark:text-rose-200">
                      Firibgarlik
                    </th>
                    <th className="w-18 whitespace-nowrap border-b border-r border-rose-200 bg-rose-50 px-2 py-1.5 text-rose-900 dark:border-rose-900 dark:bg-rose-900/40 dark:text-rose-200">
                      O‘g‘rilik
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-rose-200 bg-rose-50 px-2 py-1.5 text-rose-900 dark:border-rose-900 dark:bg-rose-900/40 dark:text-rose-200">
                      Haqorat qilish
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-rose-200 bg-rose-50 px-2 py-1.5 text-rose-900 dark:border-rose-900 dark:bg-rose-900/40 dark:text-rose-200">
                      Rasm tarqatish
                    </th>
                    <th className="w-24 whitespace-nowrap border-b border-r border-rose-200 bg-rose-50 px-2 py-1.5 text-rose-900 dark:border-rose-900 dark:bg-rose-900/40 dark:text-rose-200">
                      Adashib tashlagan
                    </th>
                    <th className="w-18 whitespace-nowrap border-b border-r border-rose-200 bg-rose-50 px-2 py-1.5 text-rose-900 dark:border-rose-900 dark:bg-rose-900/40 dark:text-rose-200">
                      Boshqa
                    </th>

                    {/* 168-m */}
                    <th className="w-20 whitespace-nowrap border-b border-r border-sky-200 bg-sky-50 px-2 py-1.5 text-sky-900 dark:border-sky-900 dark:bg-sky-900/40 dark:text-sky-200">
                      Oy boshidan
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-sky-200 bg-sky-50 px-2 py-1.5 text-sky-900 dark:border-sky-900 dark:bg-sky-900/40 dark:text-sky-200">
                      Yil boshidan
                    </th>

                    {/* 169-m */}
                    <th className="w-20 whitespace-nowrap border-b border-r border-blue-200 bg-blue-50 px-2 py-1.5 text-blue-900 dark:border-blue-900 dark:bg-blue-900/40 dark:text-blue-200">
                      Oy boshidan
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-blue-200 bg-blue-50 px-2 py-1.5 text-blue-900 dark:border-blue-900 dark:bg-blue-900/40 dark:text-blue-200">
                      Yil boshidan
                    </th>

                    {/* boshqa */}
                    <th className="w-20 whitespace-nowrap border-b border-r border-slate-300 bg-slate-100 px-2 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Oy boshidan
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-slate-300 bg-slate-100 px-2 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Yil boshidan
                    </th>

                    {/* Murojaatlar */}
                    <th className="w-20 whitespace-nowrap border-b border-r border-amber-200 bg-amber-50 px-2 py-1.5 text-amber-900 dark:border-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      Oy boshidan
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-amber-200 bg-amber-50 px-2 py-1.5 text-amber-900 dark:border-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      Yil boshidan
                    </th>
                    <th className="w-22 whitespace-nowrap border-b border-r border-amber-200 bg-amber-50 px-2 py-1.5 text-amber-900 dark:border-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      168/169-m
                    </th>
                    <th className="w-18 whitespace-nowrap border-b border-r border-amber-200 bg-amber-50 px-2 py-1.5 text-amber-900 dark:border-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      Takroriy
                    </th>
                    <th className="w-24 whitespace-nowrap border-b border-r border-amber-200 bg-amber-50 px-2 py-1.5 text-amber-900 dark:border-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      Card Block %
                    </th>
                    <th className="w-22 whitespace-nowrap border-b border-r border-amber-200 bg-amber-50 px-2 py-1.5 text-amber-900 dark:border-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
                      Sanksiya
                    </th>

                    {/* Jarayonda */}
                    <th className="w-18 whitespace-nowrap border-b border-r border-teal-200 bg-teal-50 px-2 py-1.5 font-bold text-teal-900 dark:border-teal-900 dark:bg-teal-900/40 dark:text-teal-200">
                      ЖАМИ
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-teal-200 bg-teal-50 px-2 py-1.5 text-teal-900 dark:border-teal-900 dark:bg-teal-900/40 dark:text-teal-200">
                      qo‘zg‘atiladi
                    </th>
                    <th className="w-18 whitespace-nowrap border-b border-r border-teal-200 bg-teal-50 px-2 py-1.5 text-teal-900 dark:border-teal-900 dark:bg-teal-900/40 dark:text-teal-200">
                      boshqa
                    </th>

                    {/* JI rad etilgan */}
                    <th className="w-18 whitespace-nowrap border-b border-r border-emerald-200 bg-emerald-50 px-2 py-1.5 font-bold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                      ЖАМИ
                    </th>
                    <th className="w-18 whitespace-nowrap border-b border-r border-emerald-200 bg-emerald-50 px-2 py-1.5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                      aldangan
                    </th>
                    <th className="w-18 whitespace-nowrap border-b border-r border-emerald-200 bg-emerald-50 px-2 py-1.5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                      kreditiga
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-emerald-200 bg-emerald-50 px-2 py-1.5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                      rasm tarqatish
                    </th>
                    <th className="w-18 whitespace-nowrap border-b border-r border-emerald-200 bg-emerald-50 px-2 py-1.5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                      haqorat
                    </th>
                    <th className="w-20 whitespace-nowrap border-b border-r border-emerald-200 bg-emerald-50 px-2 py-1.5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                      pul bilan
                    </th>
                    <th className="w-18 whitespace-nowrap border-b border-r border-emerald-200 bg-emerald-50 px-2 py-1.5 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200">
                      boshqa
                    </th>

                    {/* Boshqa */}
                    <th className="w-24 whitespace-nowrap border-b border-r border-slate-300 bg-orange-50 px-2 py-1.5 text-orange-900 dark:border-slate-700 dark:bg-orange-900/40 dark:text-orange-200">
                      ishlarga qo‘shilgan
                    </th>
                    <th className="w-24 whitespace-nowrap border-b border-r border-slate-300 bg-orange-50 px-2 py-1.5 text-orange-900 dark:border-slate-700 dark:bg-orange-900/40 dark:text-orange-200">
                      hududga yuborilgan
                    </th>
                    <th className="w-24 whitespace-nowrap border-b border-slate-300 bg-orange-50 px-2 py-1.5 text-orange-900 dark:border-slate-700 dark:bg-orange-900/40 dark:text-orange-200">
                      materiallarga birlash.
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 bg-white font-medium text-slate-700 dark:divide-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  {(matrixQuery.data?.rows ?? [])
                    .filter(
                      (r) =>
                        !searchDistrictText.trim() ||
                        r.district_name
                          .toLowerCase()
                          .includes(searchDistrictText.trim().toLowerCase()),
                    )
                    .map((r, idx) => {
                      const isEven = idx % 2 === 0;
                      return (
                        <tr
                          key={r.district_name}
                          className={`hover:bg-slate-100/80 dark:hover:bg-slate-800 ${
                            isEven
                              ? 'bg-white dark:bg-slate-900'
                              : 'bg-slate-50/60 dark:bg-slate-800/40'
                          }`}
                        >
                          {/* № & District */}
                          <td className="whitespace-nowrap border-b border-r border-slate-200 px-2 py-2 text-center text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            {r.index}
                          </td>
                          <td className="whitespace-nowrap border-b border-r border-slate-200 px-3 py-2 text-left font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                            {r.district_name}
                          </td>

                          {/* 1 kunda */}
                          <td className="border-r border-slate-200 px-2 py-2 font-bold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                            {r.daily_total || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 text-amber-700 dark:border-slate-800 dark:text-amber-400">
                            {r.daily_fraud || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.daily_theft || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.daily_insult || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.daily_photo_distribution || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.daily_mistake_transfer || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.daily_other || ''}
                          </td>

                          {/* 168-m */}
                          <td className="border-r border-slate-200 px-2 py-2 text-sky-800 dark:border-slate-800 dark:text-sky-300">
                            {r.m168_month || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 font-semibold text-sky-900 dark:border-slate-800 dark:text-sky-200">
                            {r.m168_year || ''}
                          </td>

                          {/* 169-m */}
                          <td className="border-r border-slate-200 px-2 py-2 text-blue-800 dark:border-slate-800 dark:text-blue-300">
                            {r.m169_month || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 font-semibold text-blue-900 dark:border-slate-800 dark:text-blue-200">
                            {r.m169_year || ''}
                          </td>

                          {/* Boshqa */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.other_month || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.other_year || ''}
                          </td>

                          {/* Murojaatlar */}
                          <td className="border-r border-slate-200 px-2 py-2 font-semibold dark:border-slate-800">
                            {r.month_total || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 font-bold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                            {r.year_total || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 text-amber-800 dark:border-slate-800 dark:text-amber-300">
                            {r.total_168_169 || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 text-rose-700 dark:border-slate-800 dark:text-rose-400">
                            {r.repeated_count || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 font-semibold text-emerald-700 dark:border-slate-800 dark:text-emerald-400">
                            {r.card_blocked || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.sanction_taken || ''}
                          </td>

                          {/* Jarayonda */}
                          <td className="border-r border-slate-200 bg-teal-50/20 px-2 py-2 font-bold text-teal-800 dark:border-slate-800 dark:bg-teal-950/10 dark:text-teal-300">
                            {r.in_progress_total || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.in_progress_initiate || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.in_progress_other || ''}
                          </td>

                          {/* Rad etilgan */}
                          <td className="border-r border-slate-200 bg-emerald-50/20 px-2 py-2 font-bold text-emerald-800 dark:border-slate-800 dark:bg-emerald-950/10 dark:text-emerald-300">
                            {r.rejected_total || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.rejected_deceived || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.rejected_credit || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.rejected_photo || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.rejected_insult || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.rejected_money || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.rejected_other || ''}
                          </td>

                          {/* JI qo‘zg‘atilgan */}
                          <td className="border-r border-amber-200 bg-amber-50/40 px-2 py-2 font-bold text-amber-900 dark:border-amber-900/30 dark:bg-amber-950/20 dark:text-amber-200">
                            {r.initiated_total || ''}
                          </td>

                          {/* Boshqa */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.other_crime_case || ''}
                          </td>
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.transferred_territory || ''}
                          </td>
                          <td className="px-2 py-2 dark:border-slate-800">
                            {r.combined_case || ''}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>

                {/* Footer ЖАМИ row */}
                {matrixQuery.data?.total && (
                  <tfoot className="sticky bottom-0 z-20 border-t-2 border-slate-400 bg-amber-100 font-bold text-slate-900 shadow-sm dark:border-slate-600 dark:bg-amber-950 dark:text-amber-100">
                    <tr>
                      <td
                        colSpan={2}
                        className="whitespace-nowrap border-r border-slate-300 bg-amber-100 px-3 py-2.5 text-center text-sm font-black tracking-wider text-amber-950 dark:border-slate-700 dark:bg-amber-950 dark:text-amber-200"
                      >
                        ЖАМИ
                      </td>

                      {/* 1 kunda */}
                      <td className="border-r border-slate-300 px-2 py-2.5 text-slate-950 dark:border-slate-700 dark:text-white">
                        {matrixQuery.data.total.daily_total}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 text-amber-950 dark:border-slate-700 dark:text-amber-200">
                        {matrixQuery.data.total.daily_fraud}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.daily_theft}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.daily_insult}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.daily_photo_distribution}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.daily_mistake_transfer}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.daily_other}
                      </td>

                      {/* 168-m */}
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.m168_month}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.m168_year}
                      </td>

                      {/* 169-m */}
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.m169_month}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.m169_year}
                      </td>

                      {/* boshqa */}
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.other_month}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.other_year}
                      </td>

                      {/* Murojaatlar */}
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.month_total}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 text-slate-950 dark:border-slate-700 dark:text-white">
                        {matrixQuery.data.total.year_total}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 text-amber-950 dark:border-slate-700 dark:text-amber-200">
                        {matrixQuery.data.total.total_168_169}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 text-rose-800 dark:border-slate-700 dark:text-rose-300">
                        {matrixQuery.data.total.repeated_count}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 text-emerald-800 dark:border-slate-700 dark:text-emerald-300">
                        {matrixQuery.data.total.card_blocked}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.sanction_taken}
                      </td>

                      {/* Jarayonda */}
                      <td className="border-r border-slate-300 px-2 py-2.5 text-teal-950 dark:border-slate-700 dark:text-teal-200">
                        {matrixQuery.data.total.in_progress_total}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.in_progress_initiate}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.in_progress_other}
                      </td>

                      {/* Rad etilgan */}
                      <td className="border-r border-slate-300 px-2 py-2.5 text-emerald-950 dark:border-slate-700 dark:text-emerald-200">
                        {matrixQuery.data.total.rejected_total}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.rejected_deceived}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.rejected_credit}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.rejected_photo}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.rejected_insult}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.rejected_money}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.rejected_other}
                      </td>

                      {/* JI qo‘zg‘atilgan */}
                      <td className="border-r border-amber-300 px-2 py-2.5 text-amber-950 dark:border-amber-800 dark:text-amber-200">
                        {matrixQuery.data.total.initiated_total}
                      </td>

                      {/* Boshqa */}
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.other_crime_case}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.transferred_territory}
                      </td>
                      <td className="px-2 py-2.5 dark:border-slate-700">
                        {matrixQuery.data.total.combined_case}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>
        )}

        {/* ========================================================= */}
        {/* TAB 2: SOHAVIY XIZMATLAR TAHLILI (Image 3 replica)        */}
        {/* ========================================================= */}
        {activeTab === 'services' && (
          <Card className="overflow-hidden border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
              <div className="flex items-center gap-2 font-medium">
                <span className="flex h-2 w-2 rounded-full bg-emerald-500" />
                <span>
                  Sana:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {servicesQuery.data?.date || date}
                  </strong>
                </span>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <span>
                  Davr:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {servicesQuery.data?.startDate} — {servicesQuery.data?.endDate}
                  </strong>
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                17 ta tuman va 8 ta sohaviy xizmatlar kesimidagi ko‘rsatkichlar
              </div>
            </div>

            <div className="relative max-h-[75vh] overflow-x-auto overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full min-w-[1800px] border-collapse text-center text-xs">
                <thead className="sticky top-0 z-30 shadow-xs">
                  {/* Row 1 */}
                  <tr className="border-b border-slate-300 font-bold text-slate-800 dark:border-slate-700 dark:text-slate-200">
                    <th
                      rowSpan={2}
                      className="w-12 whitespace-nowrap border-r border-slate-300 bg-slate-100 px-2 py-2 text-center text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      №
                    </th>
                    <th
                      rowSpan={2}
                      className="w-44 whitespace-nowrap border-r border-slate-300 bg-slate-100 px-3 py-2 text-left font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      Tuman (shahar)
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-slate-300 bg-sky-100 py-2 text-sky-950 dark:border-slate-700 dark:bg-sky-950 dark:text-sky-200"
                    >
                      Uyushgan jinoyatchilikka qarshi kurashish xizmati
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-slate-300 bg-emerald-100 py-2 text-emerald-950 dark:border-slate-700 dark:bg-emerald-950 dark:text-emerald-200"
                    >
                      Jinoyat qidiruv xizmati
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-slate-300 bg-purple-100 py-2 text-purple-950 dark:border-slate-700 dark:bg-purple-950 dark:text-purple-200"
                    >
                      Terrorizmga qarshi kurashish xizmati
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-slate-300 bg-amber-100 py-2 text-amber-950 dark:border-slate-700 dark:bg-amber-950 dark:text-amber-200"
                    >
                      Huquqbuzarliklar profilaktikasi xizmati
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-slate-300 bg-teal-100 py-2 text-teal-950 dark:border-slate-700 dark:bg-teal-950 dark:text-teal-200"
                    >
                      Yo‘l harakati xavfsizligi xizmati
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-slate-300 bg-indigo-100 py-2 text-indigo-950 dark:border-slate-700 dark:bg-indigo-950 dark:text-indigo-200"
                    >
                      Jamoat tartibini saqlash xizmati
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-r border-slate-300 bg-rose-100 py-2 text-rose-950 dark:border-slate-700 dark:bg-rose-950 dark:text-rose-200"
                    >
                      Probatsiya xizmati
                    </th>
                    <th
                      colSpan={2}
                      className="whitespace-nowrap border-slate-300 bg-slate-200 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Ma’naviy-ma’rifiy ishlar xizmati
                    </th>
                  </tr>

                  {/* Row 2 */}
                  <tr className="border-b border-slate-300 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <React.Fragment key={i}>
                        <th className="w-20 whitespace-nowrap border-b border-r border-slate-200 bg-slate-50 px-2 py-1.5 text-slate-800 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
                          bir kunda
                        </th>
                        <th
                          className={`w-24 whitespace-nowrap border-b px-2 py-1.5 text-slate-800 dark:bg-slate-800 dark:text-slate-300 ${
                            i === 7 ? '' : 'border-r border-slate-300 dark:border-slate-700'
                          } bg-slate-50`}
                        >
                          tadbir boshidan
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 bg-white font-medium text-slate-700 dark:divide-slate-800 dark:bg-slate-900 dark:text-slate-300">
                  {(servicesQuery.data?.rows ?? [])
                    .filter(
                      (r) =>
                        !searchDistrictText.trim() ||
                        r.district_name
                          .toLowerCase()
                          .includes(searchDistrictText.trim().toLowerCase()),
                    )
                    .map((r, idx) => {
                      const isEven = idx % 2 === 0;
                      return (
                        <tr
                          key={r.district_name}
                          className={`hover:bg-slate-100/80 dark:hover:bg-slate-800 ${
                            isEven
                              ? 'bg-white dark:bg-slate-900'
                              : 'bg-slate-50/60 dark:bg-slate-800/40'
                          }`}
                        >
                          <td className="whitespace-nowrap border-b border-r border-slate-200 px-2 py-2 text-center text-slate-500 dark:border-slate-800 dark:text-slate-400">
                            {r.index}
                          </td>
                          <td className="whitespace-nowrap border-b border-r border-slate-200 px-3 py-2 text-left font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                            {r.district_name}
                          </td>

                          {/* 1. UYOKK */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.organized_crime.daily || ''}
                          </td>
                          <td className="border-r border-slate-300 px-2 py-2 font-semibold text-sky-800 dark:border-slate-700 dark:text-sky-300">
                            {r.organized_crime.period
                              ? r.organized_crime.period.toLocaleString()
                              : ''}
                          </td>

                          {/* 2. JQK */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.criminal_investigation.daily || ''}
                          </td>
                          <td className="border-r border-slate-300 px-2 py-2 font-semibold text-emerald-800 dark:border-slate-700 dark:text-emerald-300">
                            {r.criminal_investigation.period
                              ? r.criminal_investigation.period.toLocaleString()
                              : ''}
                          </td>

                          {/* 3. TQK */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.cyber_security.daily || ''}
                          </td>
                          <td className="border-r border-slate-300 px-2 py-2 font-semibold text-purple-800 dark:border-slate-700 dark:text-purple-300">
                            {r.cyber_security.period
                              ? r.cyber_security.period.toLocaleString()
                              : ''}
                          </td>

                          {/* 4. HQPX */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.crime_prevention.daily || ''}
                          </td>
                          <td className="border-r border-slate-300 px-2 py-2 font-semibold text-amber-800 dark:border-slate-700 dark:text-amber-300">
                            {r.crime_prevention.period
                              ? r.crime_prevention.period.toLocaleString()
                              : ''}
                          </td>

                          {/* 5. YHX */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.traffic_safety.daily || ''}
                          </td>
                          <td className="border-r border-slate-300 px-2 py-2 font-semibold text-teal-800 dark:border-slate-700 dark:text-teal-300">
                            {r.traffic_safety.period
                              ? r.traffic_safety.period.toLocaleString()
                              : ''}
                          </td>

                          {/* 6. JTSX */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.public_order.daily || ''}
                          </td>
                          <td className="border-r border-slate-300 px-2 py-2 font-semibold text-indigo-800 dark:border-slate-700 dark:text-indigo-300">
                            {r.public_order.period ? r.public_order.period.toLocaleString() : ''}
                          </td>

                          {/* 7. Probatsiya */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.probation.daily || ''}
                          </td>
                          <td className="border-r border-slate-300 px-2 py-2 font-semibold text-rose-800 dark:border-slate-700 dark:text-rose-300">
                            {r.probation.period ? r.probation.period.toLocaleString() : ''}
                          </td>

                          {/* 8. Ma’naviy */}
                          <td className="border-r border-slate-200 px-2 py-2 dark:border-slate-800">
                            {r.spiritual_educational.daily || ''}
                          </td>
                          <td className="px-2 py-2 font-semibold text-slate-800 dark:text-slate-200">
                            {r.spiritual_educational.period
                              ? r.spiritual_educational.period.toLocaleString()
                              : ''}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>

                {/* Footer ЖАМИ */}
                {servicesQuery.data?.total && (
                  <tfoot className="sticky bottom-0 z-20 border-t-2 border-slate-400 bg-amber-100 font-bold text-slate-900 shadow-sm dark:border-slate-600 dark:bg-amber-950 dark:text-amber-100">
                    <tr>
                      <td
                        colSpan={2}
                        className="whitespace-nowrap border-r border-slate-300 bg-amber-100 px-3 py-2.5 text-center text-sm font-black tracking-wider text-amber-950 dark:border-slate-700 dark:bg-amber-950 dark:text-amber-200"
                      >
                        ЖАМИ
                      </td>

                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {servicesQuery.data.total.organized_crime.daily}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 font-bold dark:border-slate-700">
                        {servicesQuery.data.total.organized_crime.period.toLocaleString()}
                      </td>

                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {servicesQuery.data.total.criminal_investigation.daily}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 font-bold dark:border-slate-700">
                        {servicesQuery.data.total.criminal_investigation.period.toLocaleString()}
                      </td>

                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {servicesQuery.data.total.cyber_security.daily}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 font-bold dark:border-slate-700">
                        {servicesQuery.data.total.cyber_security.period.toLocaleString()}
                      </td>

                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {servicesQuery.data.total.crime_prevention.daily}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 font-bold dark:border-slate-700">
                        {servicesQuery.data.total.crime_prevention.period.toLocaleString()}
                      </td>

                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {servicesQuery.data.total.traffic_safety.daily}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 font-bold dark:border-slate-700">
                        {servicesQuery.data.total.traffic_safety.period.toLocaleString()}
                      </td>

                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {servicesQuery.data.total.public_order.daily}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 font-bold dark:border-slate-700">
                        {servicesQuery.data.total.public_order.period.toLocaleString()}
                      </td>

                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {servicesQuery.data.total.probation.daily}
                      </td>
                      <td className="border-r border-slate-300 px-2 py-2.5 font-bold dark:border-slate-700">
                        {servicesQuery.data.total.probation.period.toLocaleString()}
                      </td>

                      <td className="border-r border-slate-300 px-2 py-2.5 dark:border-slate-700">
                        {servicesQuery.data.total.spiritual_educational.daily}
                      </td>
                      <td className="px-2 py-2.5 font-bold dark:border-slate-700">
                        {servicesQuery.data.total.spiritual_educational.period.toLocaleString()}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>
        )}

        {/* ========================================================= */}
        {/* TAB 3: BATAFSIL ANALITIK REESTR (Image 2 replica)         */}
        {/* ========================================================= */}
        {activeTab === 'registry' && (
          <div className="space-y-4">
            {/* Registry Table */}
            <Card className="py-0 gap-0 overflow-hidden border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="relative max-h-[72vh] overflow-x-auto overflow-y-auto">
                <table className="w-full min-w-[2400px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-30 shadow-xs">
                    <tr className="border-b border-emerald-300 bg-emerald-100 font-bold text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                      <th className="w-12 whitespace-nowrap border-r border-emerald-300 bg-emerald-100 px-2 py-3 text-center dark:border-emerald-900 dark:bg-emerald-950">
                        Д
                      </th>
                      <th className="w-28 whitespace-nowrap border-r border-emerald-300 px-3 py-3 text-center dark:border-emerald-900">
                        МУРОЖААТ МАНБАСИ
                      </th>
                      <th className="w-40 whitespace-nowrap border-r border-emerald-300 px-3 py-3 dark:border-emerald-900">
                        Э-материалдаги ижрочи
                      </th>
                      <th className="w-24 whitespace-nowrap border-r border-emerald-300 px-3 py-3 text-center dark:border-emerald-900">
                        Сана
                      </th>
                      <th className="w-36 whitespace-nowrap border-r border-emerald-300 px-3 py-3 dark:border-emerald-900">
                        Хабар тушган ҳудуд
                      </th>
                      <th className="w-32 whitespace-nowrap border-r border-emerald-300 px-3 py-3 dark:border-emerald-900">
                        Э-материал рақами
                      </th>
                      <th className="w-48 whitespace-nowrap border-r border-emerald-300 px-3 py-3 dark:border-emerald-900">
                        Мурожаат муаллифи (Ф.И.Ш)
                      </th>
                      <th className="min-w-[340px] max-w-[420px] whitespace-nowrap border-r border-emerald-300 px-3 py-3 dark:border-emerald-900">
                        Ҳолатнинг қисқача мазмуни (Фабула)
                      </th>
                      <th className="w-32 whitespace-nowrap border-r border-sky-300 bg-sky-100 px-3 py-3 text-sky-950 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200">
                        Мурожаат тури
                      </th>
                      <th className="w-32 whitespace-nowrap border-r border-sky-300 bg-sky-100 px-3 py-3 text-right text-sky-950 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200">
                        Моддий зарар миқдори (сўмда)
                      </th>
                      <th className="w-48 whitespace-nowrap border-r border-sky-300 bg-sky-100 px-3 py-3 text-sky-950 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200">
                        Содир этиш усули
                      </th>
                      <th className="w-44 whitespace-nowrap border-r border-rose-300 bg-rose-100 px-3 py-3 text-rose-950 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">
                        Қўшимча изоҳ
                      </th>
                      <th className="w-44 whitespace-nowrap border-r border-sky-300 bg-sky-100 px-3 py-3 text-sky-950 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200">
                        Пул ўтказилган банк карталари
                      </th>
                      <th className="w-32 whitespace-nowrap border-r border-sky-300 bg-sky-100 px-3 py-3 text-sky-950 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200">
                        Қайси банк картаси
                      </th>
                      <th className="w-32 whitespace-nowrap border-r border-sky-300 bg-sky-100 px-3 py-3 text-sky-950 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-200">
                        Қайси мобил иловадан
                      </th>
                      <th className="w-36 whitespace-nowrap border-r border-emerald-300 bg-emerald-100 px-3 py-3 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                        Аризачининг телефон рақами
                      </th>
                      <th className="w-28 whitespace-nowrap border-r border-emerald-300 bg-emerald-100 px-3 py-3 text-center text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
                        Туғилган куни
                      </th>
                      <th className="w-52 whitespace-nowrap bg-indigo-100 px-3 py-3 text-indigo-950 dark:bg-indigo-950 dark:text-indigo-200">
                        Тарғибот ҳолати
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200 bg-white font-medium text-slate-700 dark:divide-slate-800 dark:bg-slate-900 dark:text-slate-300">
                    {registryQuery.data?.items?.length === 0 ? (
                      <tr>
                        <td colSpan={18} className="py-12 text-center text-slate-400">
                          Hech qanday ariza yoki material topilmadi
                        </td>
                      </tr>
                    ) : (
                      registryQuery.data?.items?.map((item, idx) => {
                        const isEven = idx % 2 === 0;
                        return (
                          <tr
                            key={item.index + (item.application_number || String(idx))}
                            className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/60 ${
                              isEven
                                ? 'bg-white dark:bg-slate-900'
                                : 'bg-slate-50/40 dark:bg-slate-800/20'
                            }`}
                          >
                            <td className="border-r border-slate-200 bg-inherit px-2 py-2.5 text-center font-bold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                              {item.index}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-center text-slate-600 dark:border-slate-800 dark:text-slate-400">
                              <Badge
                                variant="outline"
                                className="border-emerald-200 bg-emerald-50/70 text-[10px] font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                              >
                                {item.source}
                              </Badge>
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 font-semibold text-slate-800 dark:border-slate-800 dark:text-slate-200">
                              {item.officer}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-center text-slate-600 dark:border-slate-800 dark:text-slate-400">
                              {item.date}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 font-medium text-slate-800 dark:border-slate-800 dark:text-slate-200">
                              {item.district}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 font-mono text-[11px] font-bold text-sky-700 dark:border-slate-800 dark:text-sky-300">
                              {item.application_number}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                              {item.author_name}
                            </td>
                            <td
                              className="border-r border-slate-200 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-400"
                              title={item.description}
                            >
                              <div className="line-clamp-3">{item.description}</div>
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 dark:border-slate-800">
                              <Badge
                                variant="outline"
                                className="border-amber-200 bg-amber-50/70 text-[10px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                              >
                                {item.crime_type}
                              </Badge>
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-right font-mono font-bold text-rose-600 dark:border-slate-800 dark:text-rose-400">
                              {item.loss_amount
                                ? `${Number(item.loss_amount).toLocaleString()} UZS`
                                : '—'}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300">
                              {item.crime_method || '—'}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-[11px] text-rose-800 dark:border-slate-800 dark:text-rose-300">
                              {item.additional_notes || '—'}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 font-mono text-[11px] text-slate-800 dark:border-slate-800 dark:text-slate-200">
                              {item.card_numbers || '—'}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300">
                              {item.banks || '—'}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300">
                              {item.providers || '—'}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 font-mono text-xs text-slate-800 dark:border-slate-800 dark:text-slate-200">
                              {item.phone_number || '—'}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2.5 text-center text-xs text-slate-600 dark:text-slate-400">
                              {item.birth_date || '—'}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-indigo-900 dark:text-indigo-200">
                              {item.awareness_status || '—'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {registryQuery.data && registryQuery.data.totalPages > 1 && (
                <div className="border-t border-slate-200 dark:border-slate-800">
                  <PaginationBar
                    page={page}
                    totalPages={registryQuery.data.totalPages}
                    total={registryQuery.data.total}
                    limit={limit}
                    hasNextPage={page < registryQuery.data.totalPages}
                    hasPreviousPage={page > 1}
                    onPageChange={(p) => setPage(p)}
                    onLimitChange={(l) => {
                      setLimit(l);
                      setPage(1);
                    }}
                    isLoading={registryQuery.isFetching}
                  />
                </div>
              )}
            </Card>
          </div>
        )}
        {/* ========================================================= */}
        {/* TAB 4: ARIZALAR TUMANLAR KESIMI STATISTIKASI               */}
        {/* ========================================================= */}
        {activeTab === 'applications' && (
          <Suspense fallback={<PageSkeleton />}>
            <ApplicationsStatisticsTab />
          </Suspense>
        )}

        {/* ========================================================= */}
        {/* TAB 5: QO'ZG'ATILGAN JINOYATLAR STATISTIKASI              */}
        {/* ========================================================= */}
        {activeTab === 'criminal-cases' && (
          <Suspense fallback={<PageSkeleton />}>
            <CriminalCasesStatisticsTab />
          </Suspense>
        )}

        {/* ========================================================= */}
        {/* TAB 6: YAGONA TUMANLAR KESIMI JADVALI (DASHBOARD JADVALI) */}
        {/* ========================================================= */}
        {activeTab === 'unified' && (
          <Suspense fallback={<PageSkeleton />}>
            <UnifiedDistrictReportTab />
          </Suspense>
        )}
      </div>
    </div>
  );
}
export default ReportsPage;
