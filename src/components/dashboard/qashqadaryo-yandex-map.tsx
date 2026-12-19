import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Expand,
  FileText,
  List,
  Loader2,
  MapPin,
  Minimize2,
  Minus,
  Move,
  Plus,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CompareDelta } from '@/components/dashboard/compare-delta';
import {
  computeMapRiskSummary,
  type DistrictRiskColors,
  getDistrictRiskAssessment,
  type MapColorMode,
} from '@/components/dashboard/map-risk-scale';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MapCanvasSkeleton } from '@/components/ui/page-skeletons';
import { toast } from '@/components/ui/sonner';
import { usePermissions } from '@/hooks/use-permissions';
import {
  applicationsApi,
  criminalCasesApi,
  detectedCrimesApi,
  districtsApi,
  type NeighborhoodBoundaryItem,
  neighborhoodsApi,
} from '@/lib/api';
import {
  computeVisualInteriorCenter,
  distributePointsInPolygon,
  geoJsonToYmapsRing,
  type LatLon,
  ringBounds,
} from '@/lib/geo/polygon-geometry.util';
import { computeDelta, describeChange } from '@/lib/period-compare';
import { queryKeys } from '@/lib/query-keys';
import { crimeMethodsActiveQueryOptions } from '@/lib/reference-queries';
import { getThemeTokens, withAlpha } from '@/lib/theme/tokens';
import { useAppStore } from '@/store';
import { type CrimeMethod } from '@/types/models';

type GeoJsonCoordinates = number[] | GeoJsonCoordinates[];
type YMapsPolygonCoords = [number, number][][] | [number, number][][][];

interface GeoJsonDistrictFeature {
  properties: {
    name: string;
    center?: [number, number];
  };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: GeoJsonCoordinates;
  };
}

interface GeoJsonFeatureCollection {
  features: GeoJsonDistrictFeature[];
}

interface GeoJsonProvinceBoundary {
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: GeoJsonCoordinates;
  };
}

interface YMapsEvent {
  get: (key: string) => unknown;
  preventDefault: () => void;
  stopPropagation?: () => void;
}

interface YMapsEventsManager {
  add: (event: string, handler: (e: YMapsEvent) => void) => void;
}

interface YMapsOptionsManager {
  set: (keyOrOptions: string | Record<string, unknown>, value?: unknown) => void;
}

interface YMapsPropertiesManager {
  set: (keyOrProperties: string | Record<string, unknown>, value?: unknown) => void;
  get?: (key: string) => unknown;
}

interface YMapsGeoObject {
  events: YMapsEventsManager;
  options: YMapsOptionsManager;
  properties?: YMapsPropertiesManager;
  geometry: {
    getCoordinates: () => [number, number];
  };
}

interface YMapsMapInstance {
  setBounds: (
    bounds: [[number, number], [number, number]],
    options?: Record<string, unknown>,
  ) => void;
  setCenter?: (center: [number, number], zoom?: number, options?: Record<string, unknown>) => void;
  getZoom: () => number;
  setZoom: (zoom: number, options?: Record<string, unknown>) => void;
  setType: (type: 'yandex#map' | 'yandex#satellite' | 'yandex#hybrid') => void;
  behaviors: {
    enable: (behavior: string) => void;
  };
  events: YMapsEventsManager;
  geoObjects: {
    add: (obj: YMapsGeoObject) => void;
    remove: (obj: YMapsGeoObject) => void;
  };
  container?: {
    fitToViewport: () => void;
  };
  destroy: () => void;
}

interface YMapsNamespace {
  ready: (cb: () => void) => void;
  Map: new (
    element: HTMLElement,
    state: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => YMapsMapInstance;
  Polygon: new (
    geometry: YMapsPolygonCoords,
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => YMapsGeoObject;
  Polyline?: new (
    geometry: [number, number][],
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => YMapsGeoObject;
  Placemark: new (
    geometry: [number, number],
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => YMapsGeoObject;
  templateLayoutFactory: {
    createClass: (template: string) => unknown;
  };
}

declare global {
  interface Window {
    ymaps?: YMapsNamespace;
  }
}

const ymapsCoordsCache = new WeakMap<object, YMapsPolygonCoords>();

function simplifyFlippedRing(ring: [number, number][]): [number, number][] {
  if (ring.length <= 250) return ring;
  const minSqDist = 0.00035 * 0.00035; // ~35m aniqlik — vizual shakl 100% saqlanadi, ortiqcha mikro-nuqtalar qisqaradi
  const out: [number, number][] = [ring[0]];
  let last = ring[0];
  for (let i = 1; i < ring.length - 1; i++) {
    const pt = ring[i];
    const dLat = pt[0] - last[0];
    const dLng = pt[1] - last[1];
    if (dLat * dLat + dLng * dLng >= minSqDist) {
      out.push(pt);
      last = pt;
    }
  }
  out.push(ring[ring.length - 1]);
  return out.length >= 4 ? out : ring;
}

function toYmapsPolygonCoords(
  type: 'Polygon' | 'MultiPolygon',
  rawCoords: GeoJsonCoordinates,
): YMapsPolygonCoords {
  const cacheKey = rawCoords as unknown as object;
  const cached = ymapsCoordsCache.get(cacheKey);
  if (cached) return cached;

  const flipPoint = (pt: number[]): [number, number] =>
    pt[0] > 50 ? [pt[1], pt[0]] : [pt[0], pt[1]];

  const result: YMapsPolygonCoords =
    type === 'Polygon'
      ? (rawCoords as number[][][]).map((ring) => simplifyFlippedRing(ring.map(flipPoint)))
      : (rawCoords as number[][][][]).map((poly) =>
          poly.map((ring) => simplifyFlippedRing(ring.map(flipPoint))),
        );

  ymapsCoordsCache.set(cacheKey, result);
  return result;
}

export interface CrimeCategoryBreakdown {
  fraud: number;
  theft: number;
  other: number;
}

export type MapCrimeFilter = 'all' | 'fraud' | 'theft' | 'other';
export type MapLayerType = 'applications' | 'criminal_cases' | 'detected_crimes';

export interface MapNeighborhoodRecordItem {
  id: string;
  number: string | null;
  title: string;
  subtitle?: string | null;
  fabula?: string | null;
  crimeArticle?: string | null;
  amount?: number | null;
  date?: string | null;
  statusName?: string | null;
  statusColor?: string | null;
  href: string;
}

export interface DistrictStat {
  id: string;
  name: string;
  region_id?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  population?: number | null;
  count: number;
  totalLoss: number;
  percent?: number;
  crimeBreakdown?: CrimeCategoryBreakdown;
  crimeLoss?: CrimeCategoryBreakdown;
  methodCounts?: Record<string, number>;
}

export interface NeighborhoodStat {
  id: string;
  name: string;
  district_id: string;
  district_name: string | null;
  latitude?: number | null;
  longitude?: number | null;
  population?: number | null;
  count: number;
  totalLoss: number;
  percent?: number;
  crimeBreakdown?: CrimeCategoryBreakdown;
  crimeLoss?: CrimeCategoryBreakdown;
  methodCounts?: Record<string, number>;
}

interface Props {
  districtsData: DistrictStat[];
  baseDistrictsData?: DistrictStat[];
  neighborhoodsData?: NeighborhoodStat[];
  /** Tumani ko'rsatilmagan yozuvlar soni (tuman yig'indisi + shu = jami) */
  unassignedCount?: number;
  allowedDistrictNames?: string[];
  selectedDistrict?: string | null;
  isLoading?: boolean;
  periodLabel?: string;
  entityLabel?: string;
  mapLayer?: MapLayerType;
  queryParams?: { period?: string; startDate?: string; endDate?: string };
  crimeMethodId?: string | null;
  onCrimeMethodChange?: (methodId: string | null) => void;
  onDistrictSelect?: (districtName: string | null) => void;
  onNavigateItem?: (href: string) => void;
  loadNeighborhoodItems?: (
    neighborhoodId: string,
    crimeCategory: MapCrimeFilter,
    crimeMethodId?: string | null,
  ) => Promise<MapNeighborhoodRecordItem[]>;
  renderFullscreenFilter?: (portalContainer: HTMLElement | null) => React.ReactNode;
  /** Davrlarni solishtirish: B davrining tuman kesimi (berilsa — kartalarda o'zgarish ko'rsatiladi) */
  compareDistrictsData?: DistrictStat[];
  /** B davri yorlig'i, masalan "01.11 — 14.11.2026" */
  compareLabel?: string;
}

const YANDEX_API_KEY = (import.meta.env.VITE_YANDEX_MAPS_API_KEY || '').trim();
const PROVINCE_BOUNDS: [[number, number], [number, number]] = [
  [38.0075, 64.3777],
  [39.57, 67.6851],
];
const DEFAULT_CENTER: [number, number] = [38.7888, 66.0314];
const DEFAULT_ZOOM = 8;

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const formatUZS = (val?: number | null) => {
  if (!val) return '0 UZS';
  if (val >= 1000000000) return `${(val / 1000000000).toFixed(1)} mlrd UZS`;
  if (val >= 1000000) return `${(val / 1000000).toFixed(1)} mln UZS`;
  if (val >= 1000) return `${(val / 1000).toFixed(0)} ming UZS`;
  return `${val.toLocaleString('uz-UZ')} UZS`;
};

const formatShortDate = (dateStr?: string | null) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
  } catch {
    return '';
  }
};

const resolveCrimeDotColor = (article?: string | null) => {
  const s = (article || '').toLowerCase();
  // Legenda chiplari bilan bir xil: Firibgarlik — asosiy rang, O'g'rilik — xavf, Boshqa — muvaffaqiyat
  const t = getThemeTokens();
  if (s.includes('firib') || s.includes('fribgar') || s.includes('168')) return t.primary;
  if (s.includes('o‘g‘r') || s.includes("o'g'r") || s.includes('ogir') || s.includes('169')) {
    return t.danger;
  }
  return t.success;
};

function buildRecordHintContent(
  record: MapNeighborhoodRecordItem,
  entityLabel: string,
  fallbackIndex = 1,
): string {
  const safeNum = escapeHtml(record.number || `#${fallbackIndex}`);
  const safeTitle = escapeHtml(record.title || entityLabel);
  const safeFabula = record.fabula
    ? escapeHtml(record.fabula.length > 140 ? `${record.fabula.slice(0, 140)}…` : record.fabula)
    : '';
  const safeAmount =
    record.amount && record.amount > 0
      ? `<br/>Zarar: <b>${escapeHtml(formatUZS(record.amount))}</b>`
      : '';
  return `<div style="width:max-content;max-width:260px;white-space:normal;overflow-wrap:break-word;word-break:normal;line-height:1.35;"><b>${safeNum}</b><br/>${safeTitle}${safeAmount}${safeFabula ? `<div style="margin-top:2px;font-size:11px;opacity:.92">${safeFabula}</div>` : ''}<div style="margin-top:3px;font-size:10px;opacity:.75"><i>2 marta bosib ochish</i></div></div>`;
}

const PROCEDURAL_STAGE_LABELS: Record<string, string> = {
  SENT_TO_COURT: 'Sudga yuborilgan',
  TERMINATED: 'Tugatilgan',
  WANTED: 'Qidiruvda',
  IN_INVESTIGATION: 'Tergovda',
  SUSPENDED_UNKNOWN: 'To‘xtatilgan',
};

function getDistrictPolygonOptions(
  colors: DistrictRiskColors,
  opts: { isSelected: boolean; isZoomedIn: boolean; isDark: boolean; isHigh?: boolean },
) {
  const { isSelected, isZoomedIn, isDark, isHigh = false } = opts;
  const baseStroke = isDark ? colors.strokeDark : colors.strokeLight;
  const selectedStroke = isDark ? '#f8fafc' : '#0f172a';
  const defaultStroke = isSelected ? selectedStroke : baseStroke;
  const hoverStroke = isSelected ? (isDark ? '#ffffff' : '#000000') : baseStroke;

  let defaultFillOpacity: number;
  if (isZoomedIn) {
    defaultFillOpacity = isSelected ? (isDark ? 0.16 : 0.11) : colors.isNeutral ? 0.04 : 0.06;
  } else if (colors.isNeutral) {
    defaultFillOpacity = isDark ? 0.12 : 0.08;
  } else if (isHigh) {
    defaultFillOpacity = isDark ? 0.4 : 0.36;
  } else {
    defaultFillOpacity = isDark ? 0.32 : 0.27;
  }

  let hoverFillOpacity: number;
  if (isZoomedIn && isSelected) {
    hoverFillOpacity = isDark ? 0.24 : 0.18;
  } else if (colors.isNeutral) {
    hoverFillOpacity = isDark ? 0.24 : 0.18;
  } else if (isHigh) {
    hoverFillOpacity = isDark ? 0.52 : 0.48;
  } else {
    hoverFillOpacity = isDark ? 0.42 : 0.38;
  }

  return {
    defaultOptions: {
      fillColor: colors.fillColor,
      fillOpacity: defaultFillOpacity,
      strokeColor: defaultStroke,
      strokeWidth: isSelected ? 2.5 : isHigh ? 2.2 : 1.5,
      strokeOpacity: isZoomedIn && !isSelected ? 0.3 : 0.95,
    },
    hoverOptions: {
      strokeColor: hoverStroke,
      strokeWidth: 2.8,
      fillOpacity: hoverFillOpacity,
      strokeOpacity: 1,
    },
  };
}

const EMPTY_NEIGHBORHOODS_DATA: NonNullable<Props['neighborhoodsData']> = [];
const EMPTY_MAHALLA_RECORDS: MapNeighborhoodRecordItem[] = [];
const EMPTY_CRIME_METHODS: CrimeMethod[] = [];

type CrimeCategoryOnly = Exclude<MapCrimeFilter, 'all'>;

const ALL_CRIME_CATEGORIES: readonly CrimeCategoryOnly[] = ['fraud', 'theft', 'other'];

interface CrimeBreakdownTotals {
  total: number;
  fraud: number;
  theft: number;
  other: number;
}

const normalizeDistrictKey = (s: string) =>
  s
    .toLowerCase()
    .replace(/['`‘’ʻʼ]/g, '')
    .trim();

/** Bitta tuman (hover/tanlangan) yoki ko'rinib turgan barcha tumanlar bo'yicha toifa kesimi. */
function computeCrimeBreakdown({
  targetName,
  statsMap,
  visibleDistrictFeatures,
  fallbackList,
}: {
  targetName: string | null | undefined;
  statsMap: Map<string, DistrictStat>;
  visibleDistrictFeatures: ReadonlyArray<{ properties: { name?: string } }>;
  fallbackList: readonly DistrictStat[];
}): CrimeBreakdownTotals {
  if (targetName) {
    const stat = statsMap.get(targetName) || statsMap.get(normalizeDistrictKey(targetName));
    const fraud = Number(stat?.crimeBreakdown?.fraud) || 0;
    const theft = Number(stat?.crimeBreakdown?.theft) || 0;
    const other = Number(stat?.crimeBreakdown?.other) || 0;
    return { total: Number(stat?.count) || fraud + theft + other, fraud, theft, other };
  }

  const totals: CrimeBreakdownTotals = { total: 0, fraud: 0, theft: 0, other: 0 };
  const addStat = (stat?: DistrictStat) => {
    if (!stat) return;
    totals.total += Number(stat.count) || 0;
    totals.fraud += Number(stat.crimeBreakdown?.fraud) || 0;
    totals.theft += Number(stat.crimeBreakdown?.theft) || 0;
    totals.other += Number(stat.crimeBreakdown?.other) || 0;
  };

  if (visibleDistrictFeatures.length > 0) {
    const seen = new Set<string>();
    for (const feat of visibleDistrictFeatures) {
      const name = feat.properties.name;
      if (!name) continue;
      const clean = normalizeDistrictKey(name);
      if (seen.has(clean)) continue;
      seen.add(clean);
      addStat(statsMap.get(name) || statsMap.get(clean));
    }
  } else {
    for (const d of fallbackList) addStat(d);
  }
  return totals;
}

/** Bitta tuman (hover/tanlangan) yoki ko'rinib turgan barcha tumanlar bo'yicha jinoyat usullari soni (`category:methodId -> count`). */
function computeMethodCounts({
  targetName,
  statsMap,
  visibleDistrictFeatures,
  fallbackList,
}: {
  targetName: string | null | undefined;
  statsMap: Map<string, DistrictStat>;
  visibleDistrictFeatures: ReadonlyArray<{ properties: { name?: string } }>;
  fallbackList: readonly DistrictStat[];
}): Record<string, number> {
  if (targetName) {
    const stat = statsMap.get(targetName) || statsMap.get(normalizeDistrictKey(targetName));
    return stat?.methodCounts ?? {};
  }

  const totals: Record<string, number> = {};
  const addStat = (stat?: DistrictStat) => {
    if (!stat?.methodCounts) return;
    for (const [key, val] of Object.entries(stat.methodCounts)) {
      const n = Number(val) || 0;
      if (n > 0) totals[key] = (totals[key] || 0) + n;
    }
  };

  if (visibleDistrictFeatures.length > 0) {
    const seen = new Set<string>();
    for (const feat of visibleDistrictFeatures) {
      const name = feat.properties.name;
      if (!name) continue;
      const clean = normalizeDistrictKey(name);
      if (seen.has(clean)) continue;
      seen.add(clean);
      addStat(statsMap.get(name) || statsMap.get(clean));
    }
  } else {
    for (const d of fallbackList) addStat(d);
  }
  return totals;
}

function CompareInfoRows({
  label,
  currentCount,
  compareCount,
  currentLoss,
  compareLoss,
}: {
  label?: string;
  currentCount: number;
  compareCount: number;
  currentLoss: number;
  compareLoss: number;
}) {
  const countDelta = computeDelta(currentCount, compareCount);
  const lossDelta = computeDelta(currentLoss, compareLoss);
  return (
    <div
      className="mt-1 space-y-1 rounded-lg border border-primary/20 bg-primary/5 px-2 py-1.5"
      data-testid="map-compare-rows"
    >
      <div className="text-[10px] font-semibold text-muted-foreground truncate">
        2-davr{label ? `: ${label}` : ''}
      </div>
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <span className="shrink-0">Soni:</span>
        <span className="flex items-center gap-1.5">
          <span className="font-mono font-semibold text-foreground">{compareCount} ta</span>
          <CompareDelta delta={countDelta} />
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <span className="shrink-0">Zarar:</span>
        <span className="flex items-center gap-1.5">
          <span className="font-mono text-foreground whitespace-nowrap">
            {formatUZS(compareLoss)}
          </span>
          <CompareDelta delta={lossDelta} />
        </span>
      </div>
      <div
        className={`text-[10px] font-semibold ${
          countDelta.direction === 'up'
            ? 'text-danger '
            : countDelta.direction === 'down'
              ? 'text-success '
              : 'text-muted-foreground'
        }`}
      >
        {countDelta.direction === 'same' ? 'O‘zgarmagan' : `Hozir ${describeChange(countDelta)}`}
      </div>
    </div>
  );
}

export const QashqadaryoYandexMap: React.FC<Props> = ({
  districtsData,
  baseDistrictsData,
  neighborhoodsData = EMPTY_NEIGHBORHOODS_DATA,
  unassignedCount = 0,
  allowedDistrictNames,
  selectedDistrict,
  isLoading = false,
  entityLabel = 'Arizalar',
  mapLayer = 'applications',
  queryParams,
  crimeMethodId: controlledCrimeMethodId,
  onCrimeMethodChange,
  onDistrictSelect,
  onNavigateItem,
  loadNeighborhoodItems,
  renderFullscreenFilter,
  compareDistrictsData,
  compareLabel,
}) => {
  const queryClient = useQueryClient();
  const { isReadOnly } = usePermissions();
  const isDark = useAppStore((s) => s.theme === 'dark');
  const outerWrapperRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<YMapsMapInstance | null>(null);
  const districtPolygonsRef = useRef<YMapsGeoObject[]>([]);
  const districtPolygonEntriesRef = useRef<
    Map<
      string,
      {
        polygon: YMapsGeoObject;
        defaultOptions: Record<string, unknown>;
        hoverOptions: Record<string, unknown>;
      }
    >
  >(new Map());
  const placemarksRef = useRef<YMapsGeoObject[]>([]);
  const mahallaPlacemarksRef = useRef<YMapsGeoObject[]>([]);
  const mahallaPolygonsRef = useRef<YMapsGeoObject[]>([]);
  const splitRecordObjectsRef = useRef<YMapsGeoObject[]>([]);
  const mahallaResolvedCoordsRef = useRef<Map<string, LatLon>>(new Map());
  const activeSingleGeoObjectsRef = useRef<
    Map<string, Array<{ geoObject: YMapsGeoObject; defaultHint: string }>>
  >(new Map());
  const singleHoverContextKeyRef = useRef<string>('');
  const prevZoomedMahallaIdRef = useRef<string | null>(null);

  const [isYmapsReady, setIsYmapsReady] = useState(false);
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);
  const [mapRetryAttempt, setMapRetryAttempt] = useState(0);
  const [internalSelectedDistrict, setInternalSelectedDistrict] = useState<string | null>(null);
  const isControlledSelection = selectedDistrict !== undefined;
  const selectedDistrictName = isControlledSelection ? selectedDistrict : internalSelectedDistrict;
  const selectedDistrictNameRef = useRef<string | null>(null);
  const onDistrictSelectRef = useRef(onDistrictSelect);
  const onNavigateItemRef = useRef(onNavigateItem);
  useEffect(() => {
    onDistrictSelectRef.current = onDistrictSelect;
  }, [onDistrictSelect]);
  useEffect(() => {
    onNavigateItemRef.current = onNavigateItem;
  }, [onNavigateItem]);
  useEffect(() => {
    selectedDistrictNameRef.current = selectedDistrictName;
  }, [selectedDistrictName]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenContainerEl, setFullscreenContainerEl] = useState<HTMLElement | null>(null);
  const [hoveredDistrict, setHoveredDistrict] = useState<string | null>(null);
  const [hoveredNeighborhoodId, setHoveredNeighborhoodId] = useState<string | null>(null);
  const [highlightedRecordId, setHighlightedRecordId] = useState<string | null>(null);
  const [crimeFilter, setCrimeFilter] = useState<MapCrimeFilter>('all');
  const [internalCrimeMethodId, setInternalCrimeMethodId] = useState<string | null>(null);
  const activeCrimeMethodId =
    controlledCrimeMethodId !== undefined ? controlledCrimeMethodId : internalCrimeMethodId;
  const setActiveCrimeMethodId = useCallback(
    (nextId: string | null) => {
      if (controlledCrimeMethodId === undefined) {
        setInternalCrimeMethodId(nextId);
      }
      onCrimeMethodChange?.(nextId);
    },
    [controlledCrimeMethodId, onCrimeMethodChange],
  );
  const [openMethodMenuKey, setOpenMethodMenuKey] = useState<CrimeCategoryOnly | null>(null);
  const crimeFilterBarRef = useRef<HTMLDivElement | null>(null);

  const { data: crimeMethodsData } = useQuery(crimeMethodsActiveQueryOptions());
  const allCrimeMethods = crimeMethodsData ?? EMPTY_CRIME_METHODS;

  const methodsByCategory = useMemo(() => {
    const grouped: Record<CrimeCategoryOnly, CrimeMethod[]> = {
      fraud: [],
      theft: [],
      other: [],
    };
    // Toifa serverda statistikadagi hisoblagichlar bilan bir xil qoida bo'yicha aniqlanadi
    for (const method of allCrimeMethods) {
      const categories =
        method.crime_categories && method.crime_categories.length > 0
          ? method.crime_categories
          : ALL_CRIME_CATEGORIES;
      for (const cat of categories) grouped[cat].push(method);
    }
    return grouped;
  }, [allCrimeMethods]);

  const selectedCrimeMethod = useMemo(
    () =>
      activeCrimeMethodId
        ? (allCrimeMethods.find((m) => m.id === activeCrimeMethodId) ?? null)
        : null,
    [allCrimeMethods, activeCrimeMethodId],
  );

  useEffect(() => {
    if (!openMethodMenuKey) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (crimeFilterBarRef.current && !crimeFilterBarRef.current.contains(e.target as Node)) {
        setOpenMethodMenuKey(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMethodMenuKey(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMethodMenuKey]);
  const [expandedMahallaState, setExpandedMahallaState] = useState<{
    districtKey: string;
    layer: MapLayerType;
    mahallaId: string;
  } | null>(null);
  const selectedDistrictItemRef = useRef<HTMLDivElement | null>(null);
  const [isDistrictPanelOpen, setIsDistrictPanelOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('uvd_dashboard_map_districts_open');
      if (saved === 'false') return false;
    } catch {
      /* ignore */
    }
    return true;
  });

  const handleSetDistrictPanelOpen = useCallback((next: boolean) => {
    setIsDistrictPanelOpen(next);
    try {
      localStorage.setItem('uvd_dashboard_map_districts_open', String(next));
    } catch {
      /* ignore */
    }
  }, []);
  const [mapType, setMapType] = useState<'yandex#map' | 'yandex#satellite' | 'yandex#hybrid'>(
    () => {
      try {
        const saved = localStorage.getItem('uvd_dashboard_map_type');
        if (saved === 'yandex#satellite' || saved === 'yandex#hybrid' || saved === 'yandex#map') {
          return saved;
        }
      } catch {
        /* ignore */
      }
      return 'yandex#map';
    },
  );
  const initialMapTypeRef = useRef(mapType);

  const handleChangeMapType = (nextType: 'yandex#map' | 'yandex#satellite' | 'yandex#hybrid') => {
    setMapType(nextType);
    mapInstanceRef.current?.setType(nextType);
    try {
      localStorage.setItem('uvd_dashboard_map_type', nextType);
    } catch {
      /* ignore */
    }
  };

  // Foydalanuvchi tomonidan surilgan nishonlar koordinatalari (localStorage da saqlanadi)
  const [customCenters, setCustomCenters] = useState<Record<string, [number, number]>>(() => {
    try {
      const saved = localStorage.getItem('uvd_district_badge_centers');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Oxirgi ko'chirilgan tuman (alohida bittasini qaytarish uchun)
  const [lastMovedDistrict, setLastMovedDistrict] = useState<string | null>(null);

  // Kordinatalarni surish rejimi faolligi (barcha nishonlarni ushlab tortish mumkin)
  const [isMoveMode, setIsMoveMode] = useState<boolean>(false);

  // Bitta tumanning yangi koordinatasini saqlash (PostgreSQL bazaga + lokal holatga)
  const handleUpdateDistrictCenter = useCallback(
    (dName: string, newCoords: [number, number], districtId?: string) => {
      setCustomCenters((prev) => {
        const updated = { ...prev, [dName]: newCoords };
        try {
          localStorage.setItem('uvd_district_badge_centers', JSON.stringify(updated));
        } catch {
          /* ignore */
        }
        return updated;
      });
      setLastMovedDistrict(dName);

      if (districtId && !isReadOnly) {
        void districtsApi
          .update(districtId, { latitude: newCoords[0], longitude: newCoords[1] })
          .then(() => {
            void queryClient.invalidateQueries({
              queryKey: queryKeys.applications.dashboardStatistics,
            });
            void queryClient.invalidateQueries({ queryKey: queryKeys.references.districts });
            toast.success(`"${dName}" koordinatasi bazaga saqlandi`);
          })
          .catch(() => {
            /* lokal holatda qoladi */
          });
      }
    },
    [isReadOnly, queryClient],
  );

  // Bitta tumanning koordinatasini dastlabki holatga qaytarish
  const handleResetSingleDistrict = useCallback(
    (dName: string) => {
      setCustomCenters((prev) => {
        const updated = { ...prev };
        delete updated[dName];
        try {
          localStorage.setItem('uvd_district_badge_centers', JSON.stringify(updated));
        } catch {
          /* ignore */
        }
        return updated;
      });
      if (lastMovedDistrict === dName) {
        setLastMovedDistrict(null);
      }
    },
    [lastMovedDistrict],
  );

  // Barcha tumanlarning koordinatalarini dastlabki holatga qaytarish
  const handleResetAllDistricts = () => {
    try {
      localStorage.removeItem('uvd_district_badge_centers');
    } catch {
      /* ignore */
    }
    setCustomCenters({});
    setLastMovedDistrict(null);
    setIsMoveMode(false);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setBounds(PROVINCE_BOUNDS, {
        checkZoomRange: true,
        zoomMargin: [25, 25, 45, 25],
        duration: 600,
        timingFunction: 'ease-in-out',
      });
    }
  };

  // Foydalanuvchi tomonidan surilgan mahallalar koordinatalari (localStorage da saqlanadi)
  const [customMahallaCenters, setCustomMahallaCenters] = useState<
    Record<string, [number, number]>
  >(() => {
    try {
      const saved = localStorage.getItem('uvd_mahalla_badge_centers');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [lastMovedMahalla, setLastMovedMahalla] = useState<string | null>(null);

  const handleUpdateMahallaCenter = useCallback(
    (coordKey: string, newCoords: [number, number], neighborhoodId?: string) => {
      setCustomMahallaCenters((prev) => {
        const updated = { ...prev, [coordKey]: newCoords };
        try {
          localStorage.setItem('uvd_mahalla_badge_centers', JSON.stringify(updated));
        } catch {
          /* ignore */
        }
        return updated;
      });
      setLastMovedMahalla(coordKey);

      if (neighborhoodId && !isReadOnly) {
        void neighborhoodsApi
          .update(neighborhoodId, { latitude: newCoords[0], longitude: newCoords[1] })
          .then(() => {
            void queryClient.invalidateQueries({
              queryKey: queryKeys.applications.dashboardStatistics,
            });
            void queryClient.invalidateQueries({ queryKey: queryKeys.references.neighborhoods });
            toast.success('Mahalla koordinatasi bazaga saqlandi');
          })
          .catch(() => {
            /* lokal holatda qoladi */
          });
      }
    },
    [isReadOnly, queryClient],
  );

  const handleResetSingleMahalla = useCallback(
    (coordKey: string) => {
      setCustomMahallaCenters((prev) => {
        const updated = { ...prev };
        delete updated[coordKey];
        try {
          localStorage.setItem('uvd_mahalla_badge_centers', JSON.stringify(updated));
        } catch {
          /* ignore */
        }
        return updated;
      });
      if (lastMovedMahalla === coordKey) {
        setLastMovedMahalla(null);
      }
    },
    [lastMovedMahalla],
  );

  const handleResetAllMahallas = () => {
    try {
      localStorage.removeItem('uvd_mahalla_badge_centers');
    } catch {
      /* ignore */
    }
    setCustomMahallaCenters({});
    setLastMovedMahalla(null);
    setIsMoveMode(false);
  };

  // Jinoyat turi (Firibgarlik / O'g'rilik / Boshqa) kesimidagi tezkor proyeksiya
  const effectiveDistrictsData = useMemo(() => {
    if (crimeFilter === 'all') return districtsData;
    return districtsData.map((d) => ({
      ...d,
      count: d.crimeBreakdown ? Number(d.crimeBreakdown[crimeFilter]) || 0 : 0,
      totalLoss: d.crimeLoss ? Number(d.crimeLoss[crimeFilter]) || 0 : 0,
    }));
  }, [districtsData, crimeFilter]);

  const effectiveNeighborhoodsData = useMemo(() => {
    if (crimeFilter === 'all') return neighborhoodsData;
    return neighborhoodsData
      .map((n) => ({
        ...n,
        count: n.crimeBreakdown ? Number(n.crimeBreakdown[crimeFilter]) || 0 : 0,
        totalLoss: n.crimeLoss ? Number(n.crimeLoss[crimeFilter]) || 0 : 0,
      }))
      .filter((n) => n.count > 0);
  }, [neighborhoodsData, crimeFilter]);

  // Viloyat o'rtachasi (10 ming aholiga) va eng yuqori son xulosasi
  const riskSummary = useMemo(
    () => computeMapRiskSummary(effectiveDistrictsData || []),
    [effectiveDistrictsData],
  );

  const effectiveColorMode: MapColorMode = useMemo(() => {
    if (!riskSummary.canUsePerCapita) return 'absolute';
    return riskSummary.canAutoDefaultPerCapita ? 'per_capita' : 'absolute';
  }, [riskSummary.canUsePerCapita, riskSummary.canAutoDefaultPerCapita]);

  // GeoJSON ma'lumotlarni JS bundle dan chiqarib, public/geo/ dan lazy yuklaymiz
  const { data: realDistrictsData } = useQuery<GeoJsonFeatureCollection>({
    queryKey: queryKeys.geo.districts,
    queryFn: async () => {
      const res = await fetch('/geo/qashqadaryo-real-districts.json');
      if (!res.ok) throw new Error('Tumanlar GeoJSON yuklanmadi');
      return res.json() as Promise<GeoJsonFeatureCollection>;
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const { data: provinceBoundaryData } = useQuery<GeoJsonProvinceBoundary>({
    queryKey: queryKeys.geo.provinceBoundary,
    queryFn: async () => {
      const res = await fetch('/geo/qashqadaryo-province-boundary.json');
      if (!res.ok) throw new Error('Viloyat chegarasi GeoJSON yuklanmadi');
      return res.json() as Promise<GeoJsonProvinceBoundary>;
    },
    enabled: selectedDistrictName !== null,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const { data: neighborhoodsCoordsData } = useQuery<Record<string, [number, number]>>({
    queryKey: queryKeys.geo.neighborhoodsCoords,
    queryFn: async () => {
      const res = await fetch('/geo/qashqadaryo-neighborhoods-coords.json');
      if (!res.ok) throw new Error('Mahallalar koordinatalari yuklanmadi');
      return res.json() as Promise<Record<string, [number, number]>>;
    },
    enabled: selectedDistrictName !== null,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  // Tanlangan tuman ID sini aniqlab, uning chizilgan mahalla poligonlarini lazy yuklaymiz
  const selectedDistrictDbId = useMemo(() => {
    if (!selectedDistrictName) return null;
    const norm = (s: string) =>
      s
        .toLowerCase()
        .replace(/['`‘’ʻʼ]/g, '')
        .trim();
    const target = norm(selectedDistrictName);
    const match = districtsData.find((d) => norm(d.name || '') === target);
    return match?.id || null;
  }, [selectedDistrictName, districtsData]);

  const { data: mahallaBoundariesData } = useQuery<NeighborhoodBoundaryItem[]>({
    queryKey: queryKeys.references.neighborhoodBoundaries(selectedDistrictDbId),
    queryFn: () => neighborhoodsApi.getBoundaries(selectedDistrictDbId!),
    enabled: Boolean(selectedDistrictDbId),
    staleTime: 5 * 60_000,
  });

  const mahallaBoundaryRingMap = useMemo(() => {
    const map = new Map<string, LatLon[]>();
    if (!mahallaBoundariesData) return map;
    for (const item of mahallaBoundariesData) {
      const ring = geoJsonToYmapsRing(item.boundary_geojson);
      if (ring.length >= 3) {
        map.set(item.id, ring);
      }
    }
    return map;
  }, [mahallaBoundariesData]);

  // Tuman xodimi (DISTRICT_OFFICER) uchun faqat ruxsat etilgan tumanlar chegaralari
  const visibleDistrictFeatures = useMemo(() => {
    const allFeatures = realDistrictsData?.features || [];
    if (!allowedDistrictNames) return allFeatures;
    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/['`‘’]/g, '')
        .trim();
    const allowedSet = new Set(allowedDistrictNames.map(normalize));
    return allFeatures.filter((feat) => allowedSet.has(normalize(feat.properties.name || '')));
  }, [allowedDistrictNames, realDistrictsData]);

  // Xarita uchun standart chegaralar (DISTRICT_OFFICER bo'lsa biriktirilgan tumanlarga yaqinlashadi)
  const defaultMapBounds = useMemo<[[number, number], [number, number]]>(() => {
    if (!allowedDistrictNames || visibleDistrictFeatures.length === 0) {
      return PROVINCE_BOUNDS;
    }
    let minLat = 999,
      maxLat = -999,
      minLng = 999,
      maxLng = -999;
    const walk = (c: GeoJsonCoordinates) => {
      if (typeof c[0] === 'number') {
        const pt = c as number[];
        const lat = pt[0] > 50 ? pt[1] : pt[0];
        const lng = pt[0] > 50 ? pt[0] : pt[1];
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
      } else {
        (c as GeoJsonCoordinates[]).forEach(walk);
      }
    };
    visibleDistrictFeatures.forEach((feat) => walk(feat.geometry.coordinates));
    if (minLat === 999) return PROVINCE_BOUNDS;
    return [
      [minLat, minLng],
      [maxLat, maxLng],
    ];
  }, [allowedDistrictNames, visibleDistrictFeatures]);

  // Filtrlanmagan tuman xaritasi (pastki jinoyat turlari hisoblagichi doim to'liq sonlarni ko'rsatishi uchun)
  const rawDistrictStatsMap = useMemo(() => {
    const map = new Map<string, DistrictStat>();
    (baseDistrictsData ?? districtsData).forEach((d) => {
      map.set(d.name, d);
      const clean = d.name.toLowerCase().replace(/['`‘’ʻʼ]/g, '');
      map.set(clean, d);
    });
    return map;
  }, [baseDistrictsData, districtsData]);

  // Tuman nomlari xaritasi (faol jinoyat turi filtri bo'yicha)
  const districtStatsMap = useMemo(() => {
    const map = new Map<string, DistrictStat>();
    effectiveDistrictsData.forEach((d) => {
      map.set(d.name, d);
      const clean = d.name.toLowerCase().replace(/['`‘’ʻʼ]/g, '');
      map.set(clean, d);
    });
    return map;
  }, [effectiveDistrictsData]);

  // Usul filtri bo'yicha (toifaga ajratilmagan) tuman xaritasi — badge sonlari xarita bilan mos bo'lishi uchun
  const methodFilteredDistrictStatsMap = useMemo(() => {
    const map = new Map<string, DistrictStat>();
    districtsData.forEach((d) => {
      map.set(d.name, d);
      map.set(d.name.toLowerCase().replace(/['`‘’ʻʼ]/g, ''), d);
    });
    return map;
  }, [districtsData]);

  // Faol tuman (hover/tanlangan) yoki viloyat bo'yicha Firibgarlik / O'g'rilik / Boshqa kesimi
  const activeCrimeBreakdown = useMemo(
    () =>
      computeCrimeBreakdown({
        targetName: hoveredDistrict || selectedDistrictName,
        statsMap: rawDistrictStatsMap,
        visibleDistrictFeatures,
        fallbackList: baseDistrictsData ?? districtsData,
      }),
    [
      hoveredDistrict,
      selectedDistrictName,
      rawDistrictStatsMap,
      visibleDistrictFeatures,
      baseDistrictsData,
      districtsData,
    ],
  );

  // Jinoyat usuli tanlanganda faol toifa uchun filtrlangan son (xaritadagi rang bilan bir xil manba)
  const methodCrimeBreakdown = useMemo(
    () =>
      activeCrimeMethodId && baseDistrictsData
        ? computeCrimeBreakdown({
            targetName: hoveredDistrict || selectedDistrictName,
            statsMap: methodFilteredDistrictStatsMap,
            visibleDistrictFeatures,
            fallbackList: districtsData,
          })
        : null,
    [
      activeCrimeMethodId,
      baseDistrictsData,
      hoveredDistrict,
      selectedDistrictName,
      methodFilteredDistrictStatsMap,
      visibleDistrictFeatures,
      districtsData,
    ],
  );

  // Faol tuman (hover/tanlangan) yoki viloyat bo'yicha har bir jinoyat usuli soni (`category:methodId`)
  const activeMethodCounts = useMemo(
    () =>
      computeMethodCounts({
        targetName: hoveredDistrict || selectedDistrictName,
        statsMap: rawDistrictStatsMap,
        visibleDistrictFeatures,
        fallbackList: baseDistrictsData ?? districtsData,
      }),
    [
      hoveredDistrict,
      selectedDistrictName,
      rawDistrictStatsMap,
      visibleDistrictFeatures,
      baseDistrictsData,
      districtsData,
    ],
  );

  // Menyudagi usullar soni bo'yicha kamayish tartibida (teng bo'lsa — nomi bo'yicha)
  const sortedMethodsByCategory = useMemo(() => {
    const sortFor = (cat: CrimeCategoryOnly) =>
      [...methodsByCategory[cat]].sort((x, y) => {
        const diff =
          (activeMethodCounts[`${cat}:${y.id}`] || 0) - (activeMethodCounts[`${cat}:${x.id}`] || 0);
        return diff !== 0 ? diff : x.name.localeCompare(y.name, 'uz');
      });
    return { fraud: sortFor('fraud'), theft: sortFor('theft'), other: sortFor('other') };
  }, [methodsByCategory, activeMethodCounts]);

  // Chap paneldagi to'liq tumanlar ro'yxati (xarita bilan bir xil rang va tartibda)
  const districtListItems = useMemo(() => {
    const normalizeKey = (s: string) =>
      s
        .toLowerCase()
        .replace(/['`‘’ʻʼ]/g, '')
        .trim();
    const seen = new Set<string>();
    const rows: Array<{
      name: string;
      stat: DistrictStat;
      assessment: ReturnType<typeof getDistrictRiskAssessment>;
    }> = [];

    const pushDistrict = (name: string) => {
      const clean = normalizeKey(name);
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      const stat: DistrictStat = districtStatsMap.get(name) ||
        districtStatsMap.get(clean) || {
          id: '',
          name,
          count: 0,
          totalLoss: 0,
        };
      rows.push({
        name,
        stat,
        assessment: getDistrictRiskAssessment(stat, riskSummary, effectiveColorMode),
      });
    };

    for (const feat of visibleDistrictFeatures) {
      if (feat.properties.name) {
        pushDistrict(feat.properties.name);
      }
    }
    if (rows.length === 0) {
      const allowedSet = allowedDistrictNames
        ? new Set(allowedDistrictNames.map(normalizeKey))
        : null;
      for (const d of effectiveDistrictsData) {
        if (!allowedSet || allowedSet.has(normalizeKey(d.name))) {
          pushDistrict(d.name);
        }
      }
    }

    rows.sort((a, b) => {
      const countDiff = (Number(b.stat.count) || 0) - (Number(a.stat.count) || 0);
      if (countDiff !== 0) return countDiff;
      const lossDiff = (Number(b.stat.totalLoss) || 0) - (Number(a.stat.totalLoss) || 0);
      if (lossDiff !== 0) return lossDiff;
      return a.name.localeCompare(b.name, 'uz');
    });

    return rows;
  }, [
    visibleDistrictFeatures,
    effectiveDistrictsData,
    allowedDistrictNames,
    districtStatsMap,
    riskSummary,
    effectiveColorMode,
  ]);

  const provinceTotals = useMemo(() => {
    let count = 0;
    let totalLoss = 0;
    let population = 0;
    for (const item of districtListItems) {
      count += Number(item.stat.count) || 0;
      totalLoss += Number(item.stat.totalLoss) || 0;
      if (item.assessment.population) {
        population += item.assessment.population;
      }
    }
    return { count, totalLoss, population };
  }, [districtListItems]);

  // Solishtirish (B davri) — joriy toifa filtri bilan bir xil kesimda
  const compareStatsMap = useMemo(() => {
    if (!compareDistrictsData) return null;
    const map = new Map<string, { count: number; totalLoss: number }>();
    for (const d of compareDistrictsData) {
      const value =
        crimeFilter === 'all'
          ? { count: Number(d.count) || 0, totalLoss: Number(d.totalLoss) || 0 }
          : {
              count: Number(d.crimeBreakdown?.[crimeFilter]) || 0,
              totalLoss: Number(d.crimeLoss?.[crimeFilter]) || 0,
            };
      map.set(d.name.toLowerCase().replace(/['`‘’ʻʼ]/g, ''), value);
    }
    return map;
  }, [compareDistrictsData, crimeFilter]);

  const getCompareStat = useCallback(
    (name: string | null | undefined) => {
      if (!compareStatsMap) return null;
      if (!name) {
        let count = 0;
        let totalLoss = 0;
        for (const item of districtListItems) {
          const v = compareStatsMap.get(item.name.toLowerCase().replace(/['`‘’ʻʼ]/g, ''));
          count += v?.count ?? 0;
          totalLoss += v?.totalLoss ?? 0;
        }
        return { count, totalLoss };
      }
      return (
        compareStatsMap.get(name.toLowerCase().replace(/['`‘’ʻʼ]/g, '')) ?? {
          count: 0,
          totalLoss: 0,
        }
      );
    },
    [compareStatsMap, districtListItems],
  );

  const prevHoveredPolygonNameRef = useRef<string | null>(null);

  useEffect(() => {
    const prevName = prevHoveredPolygonNameRef.current;
    if (prevName && prevName !== hoveredDistrict) {
      const prevEntry = districtPolygonEntriesRef.current.get(prevName);
      if (prevEntry) {
        prevEntry.polygon.options.set(prevEntry.defaultOptions);
      }
    }
    if (hoveredDistrict) {
      const nextEntry = districtPolygonEntriesRef.current.get(hoveredDistrict);
      if (nextEntry) {
        nextEntry.polygon.options.set(nextEntry.hoverOptions);
      }
    }
    prevHoveredPolygonNameRef.current = hoveredDistrict;
  }, [hoveredDistrict]);

  const handleDistrictRowMouseEnter = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const dName = e.currentTarget.dataset.districtName;
    if (dName) {
      setHoveredDistrict(dName);
    }
  }, []);

  const handleDistrictRowMouseLeave = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    const dName = e.currentTarget.dataset.districtName;
    if (dName) {
      setHoveredDistrict((prev) => (prev === dName ? null : prev));
    }
  }, []);

  // Tanlangan tumandagi mahallalar ro'yxati (faqat arizalar/jinoyatlar tushgan mahallalar)
  const districtNeighborhoods = useMemo(() => {
    if (!selectedDistrictName) return EMPTY_NEIGHBORHOODS_DATA;
    const targetClean = selectedDistrictName.replace(/['`‘’ʻʼ]/g, '').toLowerCase();
    const selectedStat =
      districtStatsMap.get(selectedDistrictName) || districtStatsMap.get(targetClean);
    const selectedId = selectedStat?.id || null;
    return effectiveNeighborhoodsData
      .filter((m) => {
        if ((Number(m.count) || 0) <= 0) return false;
        if (selectedId && m.district_id && m.district_id === selectedId) return true;
        if (!m.district_name) return false;
        return (
          m.district_name.toLowerCase() === selectedDistrictName.toLowerCase() ||
          m.district_name.replace(/['`‘’ʻʼ]/g, '').toLowerCase() === targetClean
        );
      })
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'uz'));
  }, [selectedDistrictName, effectiveNeighborhoodsData, districtStatsMap]);

  // Faol ochiq mahalla ID (tuman yoki qatlam almashganda avtomatik yopiladi — useEffect setState siz)
  const hoveredNeighborhood = useMemo(() => {
    if (!hoveredNeighborhoodId || !selectedDistrictName) return null;
    return districtNeighborhoods.find((m) => m.id === hoveredNeighborhoodId) ?? null;
  }, [hoveredNeighborhoodId, selectedDistrictName, districtNeighborhoods]);

  const activeMahallaId = useMemo(() => {
    if (!selectedDistrictName || !expandedMahallaState) return null;
    if (
      expandedMahallaState.districtKey !== selectedDistrictName.toLowerCase() ||
      expandedMahallaState.layer !== mapLayer
    ) {
      return null;
    }
    const stillExists = districtNeighborhoods.some((m) => m.id === expandedMahallaState.mahallaId);
    return stillExists ? expandedMahallaState.mahallaId : null;
  }, [selectedDistrictName, expandedMahallaState, mapLayer, districtNeighborhoods]);

  const handleToggleMahalla = useCallback(
    (mahallaId: string) => {
      if (!selectedDistrictName) return;
      const districtKey = selectedDistrictName.toLowerCase();
      setExpandedMahallaState((prev) => {
        if (
          prev &&
          prev.districtKey === districtKey &&
          prev.layer === mapLayer &&
          prev.mahallaId === mahallaId
        ) {
          return null;
        }
        return { districtKey, layer: mapLayer, mahallaId };
      });
    },
    [selectedDistrictName, mapLayer],
  );

  const mahallaQueryParams = useMemo(
    () => ({
      period: queryParams?.period,
      startDate: queryParams?.startDate,
      endDate: queryParams?.endDate,
      crime_category: crimeFilter === 'all' ? undefined : crimeFilter,
      crime_method_id: activeCrimeMethodId || undefined,
    }),
    [
      queryParams?.period,
      queryParams?.startDate,
      queryParams?.endDate,
      crimeFilter,
      activeCrimeMethodId,
    ],
  );

  const getMahallaItemsQueryKey = useCallback(
    (mahallaId: string | null) => {
      if (mapLayer === 'criminal_cases') {
        return queryKeys.criminalCases.byNeighborhood(mahallaId, mahallaQueryParams);
      }
      if (mapLayer === 'detected_crimes') {
        return queryKeys.detectedCrimes.byNeighborhood(mahallaId, mahallaQueryParams);
      }
      return queryKeys.applications.byNeighborhood(mahallaId, mahallaQueryParams);
    },
    [mapLayer, mahallaQueryParams],
  );

  const fetchMahallaRecords = useCallback(
    async (mahallaId: string): Promise<MapNeighborhoodRecordItem[]> => {
      if (loadNeighborhoodItems) {
        return loadNeighborhoodItems(mahallaId, crimeFilter, activeCrimeMethodId);
      }
      if (mapLayer === 'criminal_cases') {
        const items = await criminalCasesApi.getByNeighborhood(mahallaId, mahallaQueryParams);
        return items.map((c) => ({
          id: c.id,
          number: c.case_number,
          title: c.victim_full_name || c.fabula || 'Jinoyat ishi',
          fabula: c.fabula || null,
          crimeArticle: c.crime_article,
          amount: c.amount,
          date: c.date,
          statusName: c.is_solved
            ? 'Fosh etilgan'
            : (c.procedural_stage && PROCEDURAL_STAGE_LABELS[c.procedural_stage]) || 'Tergovda',
          statusColor: c.is_solved ? getThemeTokens().success : getThemeTokens().warning,
          href: `/criminal-cases/${c.id}`,
        }));
      }
      if (mapLayer === 'detected_crimes') {
        const items = await detectedCrimesApi.getByNeighborhood(mahallaId, mahallaQueryParams);
        return items.map((d) => ({
          id: d.id,
          number: d.case_number,
          title: d.title || d.suspect_name || 'Aniqlangan jinoyat',
          subtitle: d.title && d.suspect_name ? d.suspect_name : null,
          fabula: d.title || null,
          crimeArticle: d.crime_article,
          amount: d.amount,
          date: d.date,
          statusName: d.status_name || (d.is_solved ? 'Fosh etilgan' : 'Jarayonda'),
          statusColor:
            d.status_color || (d.is_solved ? getThemeTokens().success : getThemeTokens().warning),
          href: `/detected-crimes/${d.id}`,
        }));
      }
      const items = await applicationsApi.getByNeighborhood(mahallaId, mahallaQueryParams);
      return items.map((a) => ({
        id: a.id,
        number: a.application_number,
        title: a.citizen_name || a.description || 'Ariza tafsiloti',
        subtitle: a.citizen_name && a.description ? a.description : null,
        fabula: a.description || null,
        crimeArticle: a.crime_article,
        amount: a.amount,
        date: a.date,
        statusName: a.status_name,
        statusColor: a.status_color,
        href: `/applications/${a.id}`,
      }));
    },
    [loadNeighborhoodItems, crimeFilter, activeCrimeMethodId, mapLayer, mahallaQueryParams],
  );

  const mahallaItemsQueryKey = useMemo(
    () => getMahallaItemsQueryKey(activeMahallaId),
    [getMahallaItemsQueryKey, activeMahallaId],
  );

  const {
    data: mahallaRecordsData,
    isLoading: isMahallaRecordsLoading,
    isError: isMahallaRecordsError,
    refetch: refetchMahallaRecords,
  } = useQuery<MapNeighborhoodRecordItem[]>({
    queryKey: mahallaItemsQueryKey,
    enabled: Boolean(activeMahallaId),
    staleTime: 45_000,
    queryFn: async () => {
      if (!activeMahallaId) return EMPTY_MAHALLA_RECORDS;
      return fetchMahallaRecords(activeMahallaId);
    },
  });

  const mahallaRecords = mahallaRecordsData ?? EMPTY_MAHALLA_RECORDS;

  const handleOpenMahallaFromMap = useCallback(
    (mahallaId: string) => {
      if (!selectedDistrictName) return;
      handleSetDistrictPanelOpen(true);
      setExpandedMahallaState({
        districtKey: selectedDistrictName.toLowerCase(),
        layer: mapLayer,
        mahallaId,
      });
    },
    [selectedDistrictName, mapLayer, handleSetDistrictPanelOpen],
  );

  const handleOpenMahallaFromMapRef = useRef(handleOpenMahallaFromMap);
  useEffect(() => {
    handleOpenMahallaFromMapRef.current = handleOpenMahallaFromMap;
  }, [handleOpenMahallaFromMap]);

  // Xaritadan tuman tanlanganda chap ro'yxatdagi mos qatorni ko'rinish maydoniga silliq olib kelish
  useEffect(() => {
    if (!selectedDistrictName || !isDistrictPanelOpen) return;
    selectedDistrictItemRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedDistrictName, isDistrictPanelOpen]);

  // Xaritadan mahalla tanlanganda chap ro'yxatdagi mos mahalla qatorini ko'rinish maydoniga olib kelish
  useEffect(() => {
    if (!activeMahallaId || !isDistrictPanelOpen || !outerWrapperRef.current) return;
    const buttons = outerWrapperRef.current.querySelectorAll<HTMLElement>('[data-mahalla-id]');
    for (const btn of buttons) {
      if (btn.dataset.mahallaId === activeMahallaId) {
        btn.scrollIntoView?.({ block: 'nearest' });
        break;
      }
    }
  }, [activeMahallaId, isDistrictPanelOpen]);

  // 1. Fullscreen hodisasini kuzatish
  useEffect(() => {
    let fsTimer: ReturnType<typeof setTimeout> | null = null;
    const handleFsChange = () => {
      const active = !!document.fullscreenElement;
      setIsFullscreen(active);
      setFullscreenContainerEl(active ? outerWrapperRef.current : null);
      if (mapInstanceRef.current) {
        if (fsTimer) clearTimeout(fsTimer);
        fsTimer = setTimeout(() => mapInstanceRef.current?.container?.fitToViewport(), 200);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      if (fsTimer) clearTimeout(fsTimer);
    };
  }, []);

  // 1.1. Konteyner o'lchami o'zgarganda (masalan o'ng statistika paneli ochilib-yopilganda) xaritani moslashtirish
  useEffect(() => {
    const el = outerWrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const observer = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        mapInstanceRef.current?.container?.fitToViewport();
      }, 90);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (resizeTimer) clearTimeout(resizeTimer);
    };
  }, []);

  const toggleFullscreen = async () => {
    if (!outerWrapperRef.current) return;
    if (!document.fullscreenElement) {
      if (isFullscreen) {
        setIsFullscreen(false);
        setFullscreenContainerEl(null);
        return;
      }
      try {
        await outerWrapperRef.current.requestFullscreen();
        setFullscreenContainerEl(outerWrapperRef.current);
      } catch {
        setIsFullscreen(true);
        setFullscreenContainerEl(outerWrapperRef.current);
      }
    } else {
      try {
        await document.exitFullscreen();
      } catch {
        /* ignore */
      }
    }
  };

  // 2. Yandex Maps SDK yuklash (mavjud skript deadlock'ini oldini olish bilan)
  useEffect(() => {
    let isMounted = true;
    const markReady = () => {
      if (window.ymaps) {
        window.ymaps.ready(() => {
          if (isMounted) setIsYmapsReady(true);
        });
      }
    };

    if (window.ymaps) {
      markReady();
      return () => {
        isMounted = false;
      };
    }

    const scriptId = 'yandex-maps-script-tag';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;

    if (script && script.dataset.failed === 'true') {
      script.remove();
      script = null;
    }

    const handleLoad = () => {
      if (isMounted) setMapLoadError(null);
      markReady();
    };
    const handleError = () => {
      if (script) {
        script.dataset.failed = 'true';
      }
      if (isMounted) {
        setMapLoadError(
          'Yandex Maps xaritasi yuklanmadi (tarmoq aloqasi yoki API cheklovi). Qayta urinib ko‘ring.',
        );
      }
    };

    const loadTimeout = window.setTimeout(() => {
      if (isMounted && !window.ymaps) {
        setMapLoadError('Xarita yuklanishi juda uzoq davom etdi. Internet aloqasini tekshiring.');
      }
    }, 15_000);

    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      const keyParam = YANDEX_API_KEY ? `apikey=${encodeURIComponent(YANDEX_API_KEY)}&` : '';
      script.src = `https://api-maps.yandex.ru/2.1/?${keyParam}lang=uz_UZ`;
      script.async = true;
      script.addEventListener('load', handleLoad);
      script.addEventListener('error', handleError);
      document.body.appendChild(script);
    } else {
      script.addEventListener('load', handleLoad);
      script.addEventListener('error', handleError);
    }

    return () => {
      isMounted = false;
      window.clearTimeout(loadTimeout);
      script?.removeEventListener('load', handleLoad);
      script?.removeEventListener('error', handleError);
    };
  }, [mapRetryAttempt]);

  // 3. Tuman tanlash va yaqinlashish (Zoom in)
  const zoomToDistrict = useCallback(
    (districtName: string | null) => {
      const map = mapInstanceRef.current;
      if (!map || !window.ymaps) return;

      if (!districtName) {
        // Umumiy ko'rinishga markazlashgan holda qaytish (tuman xodimi uchun o'z tumanlariga)
        map.setBounds(defaultMapBounds, {
          checkZoomRange: true,
          zoomMargin: allowedDistrictNames ? [50, 50, 50, 50] : [25, 25, 45, 25],
          duration: 600,
          timingFunction: 'ease-in-out',
        });
        return;
      }

      // Tanlangan tumanning aniq geometrik chegaralariga (Bounds) silliq yaqinlashish
      const feat = visibleDistrictFeatures.find(
        (f) => f.properties.name.toLowerCase() === districtName.toLowerCase(),
      );

      if (feat) {
        let minLat = 999,
          maxLat = -999,
          minLng = 999,
          maxLng = -999;
        const walk = (c: GeoJsonCoordinates) => {
          if (typeof c[0] === 'number') {
            const pt = c as number[];
            const lat = pt[0] > 50 ? pt[1] : pt[0];
            const lng = pt[0] > 50 ? pt[0] : pt[1];
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lng < minLng) minLng = lng;
            if (lng > maxLng) maxLng = lng;
          } else {
            (c as GeoJsonCoordinates[]).forEach(walk);
          }
        };
        walk(feat.geometry.coordinates);

        if (minLat !== 999) {
          const districtBounds: [[number, number], [number, number]] = [
            [minLat, minLng],
            [maxLat, maxLng],
          ];

          map.setBounds(districtBounds, {
            checkZoomRange: true,
            zoomMargin: [50, 50, 50, 50],
            duration: 600,
            timingFunction: 'ease-in-out',
          });
        }
      }
    },
    [defaultMapBounds, allowedDistrictNames, visibleDistrictFeatures],
  );

  const prevControlledDistrictRef = useRef<string | null | undefined>(selectedDistrict);

  const handleSelectDistrict = useCallback(
    (districtName: string | null) => {
      if (!isControlledSelection) {
        setInternalSelectedDistrict(districtName);
      }
      prevControlledDistrictRef.current = districtName;
      if (onDistrictSelectRef.current) {
        onDistrictSelectRef.current(districtName);
      }
      zoomToDistrict(districtName);
    },
    [isControlledSelection, zoomToDistrict],
  );

  useEffect(() => {
    if (!isControlledSelection) return;
    if (prevControlledDistrictRef.current === selectedDistrict) return;
    prevControlledDistrictRef.current = selectedDistrict;
    zoomToDistrict(selectedDistrict ?? null);
  }, [isControlledSelection, selectedDistrict, zoomToDistrict]);

  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      const cur = mapInstanceRef.current.getZoom();
      mapInstanceRef.current.setZoom(Math.min(14, cur + 1), {
        duration: 250,
        timingFunction: 'ease-out',
      });
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      const cur = mapInstanceRef.current.getZoom();
      mapInstanceRef.current.setZoom(Math.max(7, cur - 1), {
        duration: 250,
        timingFunction: 'ease-out',
      });
    }
  };

  const handleSelectDistrictRef = useRef(handleSelectDistrict);
  useEffect(() => {
    handleSelectDistrictRef.current = handleSelectDistrict;
  }, [handleSelectDistrict]);

  const handleDistrictRowClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const dName = e.currentTarget.dataset.districtName;
      if (!dName) return;
      const isCurrentlySelected = selectedDistrictName?.toLowerCase() === dName.toLowerCase();
      handleSelectDistrict(isCurrentlySelected ? null : dName);
    },
    [selectedDistrictName, handleSelectDistrict],
  );

  // 4. Xaritani initsializatsiya qilish (faqat 1 marta — GeoJSON yuklanganda qayta buzilmaydi!)
  useEffect(() => {
    if (!isYmapsReady || !mapContainerRef.current || mapInstanceRef.current) return;

    try {
      const ymaps = window.ymaps;
      if (!ymaps) return;
      const map = new ymaps.Map(
        mapContainerRef.current,
        {
          center: DEFAULT_CENTER,
          zoom: DEFAULT_ZOOM,
          controls: [],
          type: initialMapTypeRef.current,
        },
        {
          suppressMapOpenBlock: true,
          hintFitPane: true,
          minZoom: 7,
          maxZoom: 14,
        },
      );

      // Viloyatni butun ekran bo'ylab markazlashtirib joylashtirish
      map.setBounds(PROVINCE_BOUNDS, {
        checkZoomRange: true,
        zoomMargin: [25, 25, 45, 25],
      });

      // Barcha zoom va pan imo-ishoralarini yoqish
      map.behaviors.enable('scrollZoom');
      map.behaviors.enable('drag');
      map.behaviors.enable('multiTouch');
      map.behaviors.enable('dblClickZoom');

      // Qashqadaryodan tashqariga bosilganda viloyat umumiy xaritasiga qaytarish
      map.events.add('click', (e) => {
        if (e.get('target') === map && selectedDistrictNameRef.current) {
          handleSelectDistrictRef.current(null);
        }
      });

      mapInstanceRef.current = map;
    } catch (err) {
      console.error('Yandex Maps init error:', err);
    }

    return () => {
      const mapToDestroy = mapInstanceRef.current;
      mapInstanceRef.current = null;
      districtPolygonsRef.current = [];
      districtPolygonEntriesRef.current.clear();
      placemarksRef.current = [];
      mahallaPlacemarksRef.current = [];
      if (mapToDestroy) {
        // Sahifa almashishini bloklamaslik uchun Yandex Map tozalashni keyingi bo'sh kadrga qoldiramiz
        setTimeout(() => {
          try {
            mapToDestroy.destroy();
          } catch {
            /* ignore */
          }
        }, 0);
      }
    };
  }, [isYmapsReady]);

  // 5. CHEGARALARNI CHIZISH (XAVFLILIK DARAJASI BO'YICHA SHAFFOF RANGLAR BILAN)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const ymaps = window.ymaps;
    if (!map || !ymaps) return;

    // Eski poligonlar va markerlarni tozalash
    districtPolygonsRef.current.forEach((poly) => map.geoObjects.remove(poly));
    districtPolygonsRef.current = [];
    districtPolygonEntriesRef.current.clear();

    placemarksRef.current.forEach((pm) => map.geoObjects.remove(pm));
    placemarksRef.current = [];

    const isZoomedIn = selectedDistrictName !== null;

    // Tuman tanlanganda viloyat tashqi chegarasi qora rangda paydo bo'lishi
    if (isZoomedIn && provinceBoundaryData) {
      const provinceGeo = provinceBoundaryData as unknown as GeoJsonProvinceBoundary;
      const provinceYmapsCoords = toYmapsPolygonCoords(
        provinceGeo.geometry.type,
        provinceGeo.geometry.coordinates,
      );

      const provincePolygon = new ymaps.Polygon(
        provinceYmapsCoords,
        {
          hintContent: '<b>Qashqadaryo Viloyati chegarasi</b>',
        },
        {
          fill: false,
          strokeColor: isDark ? '#e2e8f0' : '#000000', // Viloyat borderi (dark/light)
          strokeWidth: 2.5,
          strokeOpacity: 0.95,
          interactive: false,
        },
      );

      map.geoObjects.add(provincePolygon);
      districtPolygonsRef.current.push(provincePolygon);
    }

    // Tuman xodimi uchun xarita avtomatik o'z tuman(lar)iga markazlashadi
    if (!isZoomedIn && allowedDistrictNames && visibleDistrictFeatures.length > 0) {
      map.setBounds(defaultMapBounds, {
        checkZoomRange: true,
        zoomMargin: [50, 50, 50, 50],
        duration: 400,
      });
    }

    // Ruxsat etilgan tuman chegaralari (DISTRICT_OFFICER uchun faqat biriktirilgan tumanlar)
    visibleDistrictFeatures.forEach((feat) => {
      const dName = feat.properties.name;
      const safeDName = escapeHtml(dName);
      const safeEntityLabel = escapeHtml(entityLabel);
      const isSelected = selectedDistrictName?.toLowerCase() === dName.toLowerCase();

      const stat: DistrictStat = districtStatsMap.get(dName) ||
        districtStatsMap.get(dName.toLowerCase().replace(/['`‘’ʻʼ]/g, '')) || {
          id: '',
          name: dName,
          count: 0,
          totalLoss: 0,
        };

      const assessment = getDistrictRiskAssessment(stat, riskSummary, effectiveColorMode);
      const { colors } = assessment;

      // GeoJSON [lng, lat] ni Yandex [lat, lng] formatiga o'tkazish
      const ymapsCoords = toYmapsPolygonCoords(feat.geometry.type, feat.geometry.coordinates);

      const { defaultOptions, hoverOptions } = getDistrictPolygonOptions(colors, {
        isSelected,
        isZoomedIn,
        isDark,
        isHigh: assessment.level === 'HIGH',
      });

      const rateHintLine =
        assessment.per10k !== null
          ? `<br/>10 ming aholiga: ${assessment.per10k.toFixed(2)} ta`
          : effectiveColorMode === 'per_capita'
            ? '<br/>Aholi soni: kiritilmagan'
            : '';

      // Xavflilik darajasi bo'yicha shaffof rangli poligon
      const districtPolygon = new ymaps.Polygon(
        ymapsCoords,
        {
          hintContent: `<b>${safeDName}</b><br/>${safeEntityLabel}: ${Number(stat.count) || 0} ta${rateHintLine}<br/>Zarar: ${escapeHtml(formatUZS(stat.totalLoss))}`,
        },
        {
          ...defaultOptions,
          cursor: 'pointer',
        },
      );

      // Hover hodisalari
      districtPolygon.events.add('mouseenter', () => {
        setHoveredDistrict(dName);
        districtPolygon.options.set(hoverOptions);
      });

      districtPolygon.events.add('mouseleave', () => {
        setHoveredDistrict(null);
        districtPolygon.options.set(defaultOptions);
      });

      districtPolygon.events.add('click', () => {
        handleSelectDistrict(dName);
      });

      map.geoObjects.add(districtPolygon);
      districtPolygonsRef.current.push(districtPolygon);
      districtPolygonEntriesRef.current.set(dName, {
        polygon: districtPolygon,
        defaultOptions,
        hoverOptions,
      });

      // C. Tuman Ustida Arizalar Soni Nishoni (Bazadagi koordinata ustuvor, aks holda GeoJSON markazi)
      const dbCenter: [number, number] | null =
        stat.latitude != null && stat.longitude != null
          ? [Number(stat.latitude), Number(stat.longitude)]
          : null;
      const defaultCenter: [number, number] | undefined = dbCenter || feat.properties.center;
      const districtCount = Number(stat.count) || 0;
      if (!isZoomedIn && defaultCenter && (districtCount > 0 || isMoveMode)) {
        const currentCenter: [number, number] = customCenters[dName] || defaultCenter;
        const isCustom = Boolean(customCenters[dName]);

        const BadgeLayout = ymaps.templateLayoutFactory.createClass(`
          <div style="
            transform: translate(-50%, -50%);
            cursor: ${isMoveMode ? 'grab' : 'pointer'};
            display: flex;
            align-items: center;
            justify-content: center;
            pointer-events: auto;
            user-select: none;
            width: 36px;
            height: 36px;
          " title="${safeDName}: ${Number(stat.count) || 0} ta">
            <svg width="36" height="36" viewBox="0 0 36 36" style="overflow: visible; filter: drop-shadow(0 4px 8px rgba(0,0,0,0.5));">
              <circle
                cx="18"
                cy="18"
                r="15"
                fill="${colors.badgeBg}"
                stroke="${isCustom ? '#38bdf8' : '#ffffff'}"
                stroke-width="2.5"
              />
              <text
                x="18"
                y="22.5"
                text-anchor="middle"
                fill="${colors.badgeText}"
                font-size="13"
                font-weight="900"
                font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
              >${Number(stat.count) || 0}</text>
            </svg>
          </div>
        `);

        const placemark = new ymaps.Placemark(
          currentCenter,
          {},
          {
            iconLayout: BadgeLayout,
            iconPane: 'overlaps',
            hasBalloon: false,
            draggable: isMoveMode,
            cursor: isMoveMode ? 'grab' : 'pointer',
          },
        );

        // Kordinata surib yakunlanganda saqlash
        placemark.events.add('dragend', () => {
          const newCoords = placemark.geometry.getCoordinates();
          handleUpdateDistrictCenter(
            dName,
            [Number(newCoords[0].toFixed(5)), Number(newCoords[1].toFixed(5))],
            stat.id || undefined,
          );
        });

        // Bosilganda tumanga yaqinlashish (surish faqat yuqoridagi "Surish" tugmasi orqali yoqiladi)
        placemark.events.add('click', () => {
          if (isMoveMode) return;
          handleSelectDistrict(dName);
        });

        placemark.events.add('dblclick', (e) => {
          e.preventDefault();
        });

        placemark.events.add('mouseenter', () => {
          setHoveredDistrict(dName);
          districtPolygon.options.set(hoverOptions);
        });

        placemark.events.add('mouseleave', () => {
          setHoveredDistrict(null);
          districtPolygon.options.set(defaultOptions);
        });

        map.geoObjects.add(placemark);
        placemarksRef.current.push(placemark);
      }
    });
  }, [
    isYmapsReady,
    effectiveDistrictsData,
    districtStatsMap,
    riskSummary,
    effectiveColorMode,
    selectedDistrictName,
    handleSelectDistrict,
    customCenters,
    isMoveMode,
    handleUpdateDistrictCenter,
    visibleDistrictFeatures,
    allowedDistrictNames,
    defaultMapBounds,
    entityLabel,
    isDark,
    provinceBoundaryData,
  ]);

  // 6. TANLANGAN TUMAN ICHIDA MAHALLALAR (POLIGONLAR + PINLAR) NI KO'RSATISH
  useEffect(() => {
    const map = mapInstanceRef.current;
    const ymaps = window.ymaps;
    if (!map || !ymaps) return;

    mahallaPlacemarksRef.current.forEach((pm) => map.geoObjects.remove(pm));
    mahallaPlacemarksRef.current = [];
    mahallaPolygonsRef.current.forEach((pg) => map.geoObjects.remove(pg));
    mahallaPolygonsRef.current = [];
    mahallaResolvedCoordsRef.current.clear();
    activeSingleGeoObjectsRef.current.clear();

    if (!selectedDistrictName) {
      singleHoverContextKeyRef.current = '';
      return;
    }

    let isCancelled = false;
    const hoverContextKey = JSON.stringify([
      selectedDistrictName,
      mapLayer,
      mahallaQueryParams.period ?? null,
      mahallaQueryParams.startDate ?? null,
      mahallaQueryParams.endDate ?? null,
      mahallaQueryParams.crime_category ?? null,
    ]);
    singleHoverContextKeyRef.current = hoverContextKey;
    const singleRecordByMahallaId = new Map<string, MapNeighborhoodRecordItem>();
    const singleInFlightByMahallaId = new Map<string, Promise<MapNeighborhoodRecordItem | null>>();
    const pendingClickTimers = new Map<string, ReturnType<typeof setTimeout>>();

    const registerSingleGeoObject = (
      mahallaId: string,
      geoObject: YMapsGeoObject,
      defaultHint: string,
    ) => {
      const list = activeSingleGeoObjectsRef.current.get(mahallaId) ?? [];
      list.push({ geoObject, defaultHint });
      activeSingleGeoObjectsRef.current.set(mahallaId, list);
    };

    const getCachedSingleRecord = (mahallaId: string): MapNeighborhoodRecordItem | null => {
      const local = singleRecordByMahallaId.get(mahallaId);
      if (local) return local;
      const cached = queryClient.getQueryData<MapNeighborhoodRecordItem[]>(
        getMahallaItemsQueryKey(mahallaId),
      );
      if (cached && cached.length === 1) {
        singleRecordByMahallaId.set(mahallaId, cached[0]);
        return cached[0];
      }
      return null;
    };

    const navigateToRecord = (record: MapNeighborhoodRecordItem) => {
      if (!record.href) return;
      if (onNavigateItemRef.current) {
        onNavigateItemRef.current(record.href);
      } else {
        window.location.assign(record.href);
      }
    };

    const loadSingleRecordForHover = (
      mahallaId: string,
      loadingHint: string,
    ): Promise<MapNeighborhoodRecordItem | null> => {
      if (singleHoverContextKeyRef.current !== hoverContextKey) {
        return Promise.resolve(null);
      }
      const cached = getCachedSingleRecord(mahallaId);
      if (cached) {
        const recordHint = buildRecordHintContent(cached, entityLabel, 1);
        activeSingleGeoObjectsRef.current.get(mahallaId)?.forEach(({ geoObject }) => {
          geoObject.properties?.set('hintContent', recordHint);
        });
        return Promise.resolve(cached);
      }

      const inFlight = singleInFlightByMahallaId.get(mahallaId);
      if (inFlight) return inFlight;

      activeSingleGeoObjectsRef.current.get(mahallaId)?.forEach(({ geoObject }) => {
        geoObject.properties?.set('hintContent', loadingHint);
      });

      const promise = queryClient
        .fetchQuery<MapNeighborhoodRecordItem[]>({
          queryKey: getMahallaItemsQueryKey(mahallaId),
          queryFn: () => fetchMahallaRecords(mahallaId),
          staleTime: 45_000,
        })
        .then((items) => {
          if (singleHoverContextKeyRef.current !== hoverContextKey) return null;
          if (items.length === 1) {
            const record = items[0];
            singleRecordByMahallaId.set(mahallaId, record);
            const recordHint = buildRecordHintContent(record, entityLabel, 1);
            activeSingleGeoObjectsRef.current.get(mahallaId)?.forEach(({ geoObject }) => {
              geoObject.properties?.set('hintContent', recordHint);
            });
            return record;
          }
          activeSingleGeoObjectsRef.current
            .get(mahallaId)
            ?.forEach(({ geoObject, defaultHint }) => {
              geoObject.properties?.set('hintContent', defaultHint);
            });
          return null;
        })
        .catch(() => {
          if (singleHoverContextKeyRef.current === hoverContextKey) {
            activeSingleGeoObjectsRef.current
              .get(mahallaId)
              ?.forEach(({ geoObject, defaultHint }) => {
                geoObject.properties?.set('hintContent', defaultHint);
              });
          }
          return null;
        })
        .finally(() => {
          singleInFlightByMahallaId.delete(mahallaId);
        });

      singleInFlightByMahallaId.set(mahallaId, promise);
      return promise;
    };

    // 6.1. Chizilgan mahalla poligonlarini tuman ichida ko'rsatish
    const mahallaStatsById = new Map<string, NeighborhoodStat>();
    for (const m of districtNeighborhoods) {
      mahallaStatsById.set(m.id, m);
    }

    if (mahallaBoundariesData && mahallaBoundariesData.length > 0) {
      for (const b of mahallaBoundariesData) {
        const ring = mahallaBoundaryRingMap.get(b.id);
        if (!ring || ring.length < 3) continue;

        const stat = mahallaStatsById.get(b.id);
        const cnt = Number(stat?.count) || 0;
        const isActive = activeMahallaId === b.id;

        // Mavzu tokenlari: faol/1 ta — asosiy rang, 2+ — ogohlantirish, 5+ — xavf
        const tk = getThemeTokens();
        const fillColor = isActive
          ? withAlpha(tk.primary, 0.24)
          : cnt >= 5
            ? withAlpha(tk.danger, 0.27)
            : cnt >= 2
              ? withAlpha(tk.warning, 0.26)
              : cnt === 1
                ? withAlpha(tk.primary, 0.21)
                : withAlpha(tk.mutedForeground, 0.08);
        const strokeColor = isActive
          ? tk.primary
          : cnt >= 5
            ? tk.danger
            : cnt >= 2
              ? tk.warning
              : cnt === 1
                ? tk.primary
                : withAlpha(tk.mutedForeground, 0.44);
        const defaultPolyOpts = {
          fillColor,
          strokeColor,
          strokeWidth: isActive ? 3 : cnt > 0 ? 2 : 1.25,
          cursor: 'pointer',
          hintFitPane: true,
        };
        const hoverPolyOpts = {
          fillColor: isActive
            ? withAlpha(tk.primary, 0.3)
            : cnt > 0
              ? withAlpha(tk.danger, 0.35)
              : withAlpha(tk.primary, 0.15),
          strokeColor: tk.primary,
          strokeWidth: 3,
        };

        const defaultPolyHint = `<b>${escapeHtml(b.name)}</b><br/>${escapeHtml(entityLabel)}: ${cnt} ta${
          stat?.totalLoss ? `<br/>Zarar: ${escapeHtml(formatUZS(stat.totalLoss))}` : ''
        }${b.boundary_area_km2 ? `<br/>Yuza: ${b.boundary_area_km2.toFixed(2)} km²` : ''}`;
        const cachedPolySingle = cnt === 1 && !isMoveMode ? getCachedSingleRecord(b.id) : null;
        const polyLoadingHint = `<div style="width:max-content;max-width:260px;white-space:normal;overflow-wrap:break-word;word-break:normal;line-height:1.35;">${defaultPolyHint}<div style="margin-top:3px;font-size:10px;opacity:.75"><i>Fabula yuklanmoqda...</i></div></div>`;

        const poly = new ymaps.Polygon(
          [[...ring, ring[0]]],
          {
            hintContent: cachedPolySingle
              ? buildRecordHintContent(cachedPolySingle, entityLabel, 1)
              : defaultPolyHint,
          },
          defaultPolyOpts,
        );

        if (cnt === 1 && stat) {
          registerSingleGeoObject(b.id, poly, defaultPolyHint);
        }

        poly.events.add('mouseenter', () => {
          poly.options.set(hoverPolyOpts);
          if (stat) {
            setHoveredNeighborhoodId(b.id);
            if (cnt === 1 && !isMoveMode) {
              void loadSingleRecordForHover(b.id, polyLoadingHint);
            }
          }
        });
        poly.events.add('mouseleave', () => {
          poly.options.set(defaultPolyOpts);
          setHoveredNeighborhoodId((prev) => (prev === b.id ? null : prev));
        });
        poly.events.add('click', () => {
          if (isMoveMode) return;
          if (!stat || cnt <= 0) return;
          if (cnt === 1) {
            const existing = pendingClickTimers.get(b.id);
            if (existing) clearTimeout(existing);
            const timer = setTimeout(() => {
              pendingClickTimers.delete(b.id);
              if (!isCancelled) {
                handleOpenMahallaFromMapRef.current(b.id);
              }
            }, 220);
            pendingClickTimers.set(b.id, timer);
            return;
          }
          handleOpenMahallaFromMapRef.current(b.id);
        });
        poly.events.add('dblclick', (e) => {
          if (isMoveMode || !stat || cnt !== 1) return;
          e.preventDefault();
          e.stopPropagation?.();
          const existing = pendingClickTimers.get(b.id);
          if (existing) {
            clearTimeout(existing);
            pendingClickTimers.delete(b.id);
          }
          const cached = getCachedSingleRecord(b.id);
          if (cached) {
            navigateToRecord(cached);
          } else {
            void loadSingleRecordForHover(b.id, polyLoadingHint).then((rec) => {
              if (!isCancelled && rec) navigateToRecord(rec);
            });
          }
        });

        map.geoObjects.add(poly);
        mahallaPolygonsRef.current.push(poly);
      }
    }

    const normalizeMahallaKey = (raw: string) =>
      raw
        .toLowerCase()
        .replace(/['`‘’\-_.]/g, ' ')
        .replace(/\b(mfy|qfy|ofy|shfy|mahalla|mahallasi)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    // Tanlangan tuman uchun normalized koordinatalar xaritasi (nomdagi kichik farqlar uchun)
    const normalizedDistrictCoords = new Map<string, [number, number]>();
    if (neighborhoodsCoordsData) {
      const distPrefix = `${selectedDistrictName.toLowerCase().replace(/['`‘’]/g, '')}__`;
      for (const [k, coords] of Object.entries(neighborhoodsCoordsData)) {
        const idx = k.indexOf('__');
        if (idx === -1) continue;
        const kDist = `${k
          .slice(0, idx)
          .toLowerCase()
          .replace(/['`‘’]/g, '')}__`;
        if (kDist !== distPrefix) continue;
        const normName = normalizeMahallaKey(k.slice(idx + 2));
        if (normName && !normalizedDistrictCoords.has(normName)) {
          normalizedDistrictCoords.set(normName, coords);
        }
      }
    }

    // Koordinatasi yo'q yangi mahallalar yo'qolib qolmasligi uchun tuman markazi atrofida fallback joylashuv
    const selectedFeat = visibleDistrictFeatures.find(
      (f) => f.properties.name.toLowerCase() === selectedDistrictName.toLowerCase(),
    );
    const selectedDistStat =
      districtStatsMap.get(selectedDistrictName) ||
      districtStatsMap.get(selectedDistrictName.toLowerCase().replace(/['`‘]/g, ''));
    const districtFallbackCenter: [number, number] =
      customCenters[selectedDistrictName] ||
      (selectedDistStat?.latitude != null && selectedDistStat?.longitude != null
        ? [Number(selectedDistStat.latitude), Number(selectedDistStat.longitude)]
        : null) ||
      selectedFeat?.properties.center ||
      DEFAULT_CENTER;

    let approxIndex = 0;

    districtNeighborhoods.forEach((mahalla) => {
      const safeCount = Number(mahalla.count) || 0;
      if (safeCount <= 0 && !isMoveMode) return;
      const coordKey = `${selectedDistrictName}__${mahalla.name}`;
      const dbCoords: [number, number] | null =
        mahalla.latitude != null && mahalla.longitude != null
          ? [Number(mahalla.latitude), Number(mahalla.longitude)]
          : null;
      const jsonCoords =
        neighborhoodsCoordsData?.[coordKey] ||
        normalizedDistrictCoords.get(normalizeMahallaKey(mahalla.name)) ||
        null;
      const boundaryRing = mahallaBoundaryRingMap.get(mahalla.id);
      const boundaryCenter = boundaryRing ? computeVisualInteriorCenter(boundaryRing) : null;
      const resolvedCoords =
        customMahallaCenters[coordKey] || boundaryCenter || dbCoords || jsonCoords;
      const isApproxCoord = !resolvedCoords;

      let currentCoords: [number, number];
      if (resolvedCoords) {
        currentCoords = resolvedCoords;
      } else {
        const angle = approxIndex * 2.39996; // Golden angle — ustma-ust tushmasligi uchun
        const radius = 0.008 + Math.floor(approxIndex / 6) * 0.006;
        approxIndex += 1;
        currentCoords = [
          districtFallbackCenter[0] + Math.sin(angle) * radius,
          districtFallbackCenter[1] + Math.cos(angle) * radius,
        ];
      }

      mahallaResolvedCoordsRef.current.set(mahalla.id, currentCoords);

      // Agar bu mahalla bosilib ochilgan va kamida 1 ta arizasi alohida pin sifatida chizilayotgan bo'lsa,
      // umumiy raqamli doirani yashiramiz (alohida pin(lar) 7-effektda chiziladi)
      if (mahalla.id === activeMahallaId && mahallaRecords.length > 0 && !isMoveMode) {
        return;
      }

      const isCustom = Boolean(customMahallaCenters[coordKey]);
      const safeMahallaName = escapeHtml(mahalla.name);
      const safeEntityLabel = escapeHtml(entityLabel);
      const badgeTk = getThemeTokens();
      const ringStroke = isCustom ? badgeTk.info : isApproxCoord ? badgeTk.warning : '#ffffff';
      const labelBorder = isCustom
        ? `1px solid ${badgeTk.info}`
        : isApproxCoord
          ? `1px dashed ${badgeTk.warning}`
          : '1px solid rgba(255, 255, 255, 0.3)';

      const MahallaBadgeLayout = ymaps.templateLayoutFactory.createClass(`
        <div style="
          transform: translate(-50%, -50%);
          cursor: ${isMoveMode ? 'grab' : 'pointer'};
          display: flex;
          flex-direction: column;
          align-items: center;
          user-select: none;
          pointer-events: auto;
        ">
          <svg width="30" height="30" viewBox="0 0 30 30" style="overflow: visible; filter: drop-shadow(0 3px 6px rgba(0,0,0,0.5));">
            <circle
              cx="15"
              cy="15"
              r="12.5"
              fill="${isApproxCoord ? badgeTk.warning : badgeTk.danger}"
              stroke="${ringStroke}"
              stroke-width="2"
            />
            <text
              x="15"
              y="19"
              text-anchor="middle"
              fill="${isApproxCoord ? badgeTk.warningForeground : badgeTk.dangerForeground}"
              font-size="11"
              font-weight="900"
              font-family="monospace"
            >${safeCount}</text>
          </svg>
          <div style="
            background: rgba(15, 23, 42, 0.95);
            color: #f1f5f9;
            border: ${labelBorder};
            padding: 2px 8px;
            border-radius: 9999px;
            font-size: 10px;
            font-weight: 700;
            white-space: nowrap;
            margin-top: 3px;
            box-shadow: 0 2px 5px rgba(0,0,0,0.4);
          ">${safeMahallaName}</div>
        </div>
      `);

      const defaultBadgeHint = `<b>${safeMahallaName}</b><br/>${safeEntityLabel}: ${safeCount} ta<br/>Zarar: ${escapeHtml(formatUZS(mahalla.totalLoss))}${isApproxCoord ? '<br/><i>Koordinata kiritilmagan</i>' : ''}`;
      const cachedSingleRecord =
        safeCount === 1 && !isMoveMode ? getCachedSingleRecord(mahalla.id) : null;
      const badgeLoadingHint = `<div style="width:max-content;max-width:260px;white-space:normal;overflow-wrap:break-word;word-break:normal;line-height:1.35;">${defaultBadgeHint}<div style="margin-top:3px;font-size:10px;opacity:.75"><i>Fabula yuklanmoqda...</i></div></div>`;

      const placemark = new ymaps.Placemark(
        currentCoords,
        {
          hintContent: cachedSingleRecord
            ? buildRecordHintContent(cachedSingleRecord, entityLabel, 1)
            : defaultBadgeHint,
        },
        {
          iconLayout: MahallaBadgeLayout,
          iconPane: 'overlaps',
          hasBalloon: false,
          hintFitPane: true,
          draggable: isMoveMode,
          cursor: isMoveMode ? 'grab' : 'pointer',
        },
      );

      if (safeCount === 1) {
        registerSingleGeoObject(mahalla.id, placemark, defaultBadgeHint);
      }

      // Mahalla pin ustiga sichqoncha kelganda yuqori kartochkadagi zarar va sonni yangilash
      // Agar mahallada faqat 1 ta ariza/jinoyat bo'lsa, bosmasdan turib hover da fabulasini ko'rsatamiz
      placemark.events.add('mouseenter', () => {
        setHoveredNeighborhoodId(mahalla.id);
        if (safeCount === 1 && !isMoveMode) {
          void loadSingleRecordForHover(mahalla.id, badgeLoadingHint);
        }
      });
      placemark.events.add('mouseleave', () => {
        setHoveredNeighborhoodId((prev) => (prev === mahalla.id ? null : prev));
      });

      // Kordinata surib yakunlanganda saqlash
      placemark.events.add('dragend', () => {
        const newCoords = placemark.geometry.getCoordinates();
        handleUpdateMahallaCenter(
          coordKey,
          [Number(newCoords[0].toFixed(5)), Number(newCoords[1].toFixed(5))],
          mahalla.id || undefined,
        );
      });

      // Bosilganda chap panelda shu mahallaning arizalarini ochish (surish faqat yuqoridagi "Surish" tugmasi orqali yoqiladi)
      // 1 ta yozuvli mahallada 2 marta bosish to'g'ridan-to'g'ri tafsilotni ochishi uchun 1-bosishni qisqa kechiktiramiz
      placemark.events.add('click', () => {
        if (isMoveMode) return;
        if (safeCount === 1) {
          const existing = pendingClickTimers.get(mahalla.id);
          if (existing) clearTimeout(existing);
          const timer = setTimeout(() => {
            pendingClickTimers.delete(mahalla.id);
            if (!isCancelled) {
              handleOpenMahallaFromMapRef.current(mahalla.id);
            }
          }, 220);
          pendingClickTimers.set(mahalla.id, timer);
          return;
        }
        handleOpenMahallaFromMapRef.current(mahalla.id);
      });

      placemark.events.add('dblclick', (e) => {
        e.preventDefault();
        if (isMoveMode || safeCount !== 1) return;
        e.stopPropagation?.();
        const existing = pendingClickTimers.get(mahalla.id);
        if (existing) {
          clearTimeout(existing);
          pendingClickTimers.delete(mahalla.id);
        }
        const cached = getCachedSingleRecord(mahalla.id);
        if (cached) {
          navigateToRecord(cached);
        } else {
          void loadSingleRecordForHover(mahalla.id, badgeLoadingHint).then((rec) => {
            if (!isCancelled && rec) navigateToRecord(rec);
          });
        }
      });

      map.geoObjects.add(placemark);
      mahallaPlacemarksRef.current.push(placemark);
    });

    return () => {
      isCancelled = true;
      pendingClickTimers.forEach((timer) => clearTimeout(timer));
      pendingClickTimers.clear();
    };
  }, [
    isYmapsReady,
    selectedDistrictName,
    districtNeighborhoods,
    customMahallaCenters,
    isMoveMode,
    handleUpdateMahallaCenter,
    entityLabel,
    neighborhoodsCoordsData,
    visibleDistrictFeatures,
    districtStatsMap,
    customCenters,
    mahallaBoundariesData,
    mahallaBoundaryRingMap,
    activeMahallaId,
    mahallaRecords.length,
    isDark,
    queryClient,
    mapLayer,
    mahallaQueryParams,
    getMahallaItemsQueryKey,
    fetchMahallaRecords,
  ]);

  // 7. MAHALLA TANLANGANDA ZOOM + ARIZALARNI (1 TA BO'LSA HAM) ALOHIDA PINLARGA AJRATISH
  useEffect(() => {
    const map = mapInstanceRef.current;
    const ymaps = window.ymaps;
    if (!map || !ymaps) return;

    splitRecordObjectsRef.current.forEach((obj) => map.geoObjects.remove(obj));
    splitRecordObjectsRef.current = [];

    if (!selectedDistrictName || !activeMahallaId) {
      prevZoomedMahallaIdRef.current = null;
      return;
    }

    const activeRing = mahallaBoundaryRingMap.get(activeMahallaId) ?? null;
    const fallbackCenter = mahallaResolvedCoordsRef.current.get(activeMahallaId) ?? null;
    const activeCenter =
      (activeRing ? computeVisualInteriorCenter(activeRing) : null) || fallbackCenter;

    // Yangi mahalla tanlanganda silliq zoom qilamiz
    if (prevZoomedMahallaIdRef.current !== activeMahallaId) {
      prevZoomedMahallaIdRef.current = activeMahallaId;
      if (activeRing && activeRing.length >= 3) {
        const b = ringBounds(activeRing);
        if (b) {
          map.setBounds(b, { checkZoomRange: true, zoomMargin: 75, duration: 400 });
        }
      } else if (activeCenter && typeof map.setCenter === 'function') {
        map.setCenter(activeCenter, Math.max(map.getZoom(), 15), { duration: 400 });
      }
    }

    // Tanlangan mahallada kamida 1 ta ariza/yozuv bo'lsa alohida pin ko'rsatamiz
    // (shunda 1 ta ariza bo'lganda ham hover da fabula ko'rinadi va 2 marta bosib ochiladi)
    if (isMoveMode || !activeCenter || mahallaRecords.length === 0) {
      return;
    }

    const MAX_SPLIT_PINS = 18;
    const visibleRecords = mahallaRecords.slice(0, MAX_SPLIT_PINS);
    const overflowCount = Math.max(0, mahallaRecords.length - MAX_SPLIT_PINS);
    const totalSlots = visibleRecords.length + (overflowCount > 0 ? 1 : 0);
    const zoom = Math.max(map.getZoom(), 14);
    const positions = distributePointsInPolygon(totalSlots, activeCenter, activeRing, zoom);

    visibleRecords.forEach((record, idx) => {
      const pos = positions[idx];
      if (!pos) return;

      // Poligonsiz mahallada 1 tadan ko'p pin bo'lganda markazdan chiroyli spiderfy chiziqcha chizamiz
      if (!activeRing && visibleRecords.length > 1 && ymaps.Polyline) {
        const spoke = new ymaps.Polyline(
          [activeCenter, pos],
          {},
          {
            strokeColor: '#3b82f6aa',
            strokeWidth: 1.5,
            strokeStyle: 'shortdash',
            interactivityModel: 'default#transparent',
          },
        );
        map.geoObjects.add(spoke);
        splitRecordObjectsRef.current.push(spoke);
      }

      const pinColor = record.crimeArticle
        ? resolveCrimeDotColor(record.crimeArticle)
        : record.statusColor || getThemeTokens().primary;
      const recordHintContent = buildRecordHintContent(record, entityLabel, idx + 1);

      const RecordPinLayout = ymaps.templateLayoutFactory.createClass(`
        <div style="
          transform: translate(-50%, -50%);
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          user-select: none;
        ">
          <div style="
            width: 26px;
            height: 26px;
            border-radius: 50%;
            background: ${pinColor};
            color: #ffffff;
            border: 2.5px solid #ffffff;
            box-shadow: 0 3px 8px rgba(0,0,0,0.45);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            font-weight: 800;
            font-family: monospace;
          ">${idx + 1}</div>
        </div>
      `);

      const pin = new ymaps.Placemark(
        pos,
        {
          hintContent: recordHintContent,
        },
        {
          iconLayout: RecordPinLayout,
          iconPane: 'overlaps',
          hasBalloon: false,
          hintFitPane: true,
          cursor: 'pointer',
        },
      );

      pin.events.add('mouseenter', () => {
        setHighlightedRecordId(record.id);
      });
      pin.events.add('mouseleave', () => {
        setHighlightedRecordId((prev) => (prev === record.id ? null : prev));
      });
      pin.events.add('click', () => {
        setHighlightedRecordId(record.id);
        handleSetDistrictPanelOpen(true);
        const cardEl = document.querySelector<HTMLElement>(`[data-map-record-id="${record.id}"]`);
        cardEl?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      });
      pin.events.add('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation?.();
        if (record.href) {
          if (onNavigateItem) {
            onNavigateItem(record.href);
          } else {
            window.location.assign(record.href);
          }
        }
      });

      map.geoObjects.add(pin);
      splitRecordObjectsRef.current.push(pin);
    });

    if (overflowCount > 0) {
      const overflowPos = positions[visibleRecords.length];
      if (overflowPos) {
        const OverflowLayout = ymaps.templateLayoutFactory.createClass(`
          <div style="
            transform: translate(-50%, -50%);
            background: rgba(15, 23, 42, 0.94);
            color: #ffffff;
            border: 2px solid #ffffff;
            border-radius: 9999px;
            padding: 2px 8px;
            font-size: 11px;
            font-weight: 800;
            font-family: monospace;
            box-shadow: 0 3px 8px rgba(0,0,0,0.45);
            cursor: pointer;
            white-space: nowrap;
          ">+${overflowCount}</div>
        `);
        const overflowPin = new ymaps.Placemark(
          overflowPos,
          { hintContent: `Yana ${overflowCount} ta ${entityLabel.toLowerCase()} chap ro‘yxatda` },
          { iconLayout: OverflowLayout, iconPane: 'overlaps', hasBalloon: false },
        );
        overflowPin.events.add('click', () => {
          handleSetDistrictPanelOpen(true);
        });
        map.geoObjects.add(overflowPin);
        splitRecordObjectsRef.current.push(overflowPin);
      }
    }
  }, [
    isYmapsReady,
    selectedDistrictName,
    activeMahallaId,
    mahallaRecords,
    mahallaBoundaryRingMap,
    isMoveMode,
    entityLabel,
    onNavigateItem,
    handleSetDistrictPanelOpen,
  ]);

  return (
    <div
      ref={outerWrapperRef}
      className={`relative w-full rounded-2xl overflow-hidden border border-border bg-popover shadow-2xl transition-all duration-300 ${
        isFullscreen
          ? 'fixed inset-0 z-[99999] rounded-none h-screen w-screen'
          : 'h-[580px] md:h-[640px]'
      }`}
    >
      {/* 0. CHAP YUQORI PANEL: TUMAN MA'LUMOTI DIALOGI + TO'LIQ TUMANLAR RO'YXATI (Yopiladigan) */}
      {!isMoveMode && (
        <div
          className={`absolute top-3 left-3 z-30 flex flex-col gap-2 pointer-events-none transition-[width] duration-200 ${
            isDistrictPanelOpen
              ? selectedDistrictName
                ? 'bottom-3 w-[288px] sm:w-[312px] max-w-[calc(100%-24px)]'
                : 'bottom-3 w-[264px] sm:w-[276px] max-w-[calc(100%-24px)]'
              : 'max-w-[calc(100%-24px)]'
          }`}
        >
          {isDistrictPanelOpen ? (
            <>
              {/* A. Chap tepa burchakdagi Tuman / Viloyat / Mahalla ma'lumot dialogi */}
              {(() => {
                const activeDistrictName = hoveredDistrict || selectedDistrictName;
                const activeStat = activeDistrictName
                  ? districtStatsMap.get(activeDistrictName) ||
                    districtStatsMap.get(
                      activeDistrictName.toLowerCase().replace(/['`‘’ʻʼ]/g, ''),
                    ) || {
                      id: '',
                      name: activeDistrictName,
                      count: 0,
                      totalLoss: 0,
                    }
                  : null;
                const activeAssessment =
                  !hoveredNeighborhood && activeStat
                    ? getDistrictRiskAssessment(activeStat, riskSummary, effectiveColorMode)
                    : null;

                const headerTitle = hoveredNeighborhood
                  ? hoveredNeighborhood.name
                  : activeDistrictName || 'Qashqadaryo viloyati';
                const displayCount = hoveredNeighborhood
                  ? Number(hoveredNeighborhood.count) || 0
                  : (activeStat ? activeStat.count : provinceTotals.count) || 0;
                const displayPopulation = hoveredNeighborhood
                  ? hoveredNeighborhood.population
                  : activeAssessment
                    ? activeAssessment.population
                    : provinceTotals.population > 0
                      ? provinceTotals.population
                      : null;
                const displayLoss = hoveredNeighborhood
                  ? hoveredNeighborhood.totalLoss
                  : activeStat
                    ? activeStat.totalLoss
                    : provinceTotals.totalLoss;

                return (
                  <div className="shrink-0 bg-card/95 text-foreground p-2.5 rounded-xl border border-border shadow-xl pointer-events-auto">
                    <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5 mb-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {hoveredNeighborhood ? (
                          <span className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/15 bg-danger" />
                        ) : (
                          activeAssessment && (
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/15"
                              style={{ backgroundColor: activeAssessment.colors.badgeBg }}
                            />
                          )
                        )}
                        <span className="font-extrabold text-[13px] text-primary truncate">
                          {headerTitle}
                        </span>
                      </div>
                      <Badge className="shrink-0 bg-primary/15 text-primary border-primary/30 text-[10px] font-mono px-1.5 py-0">
                        {displayCount} ta
                      </Badge>
                    </div>

                    <div className="space-y-1 text-[11px]">
                      <div className="flex justify-between gap-2 text-muted-foreground">
                        <span>Aholi soni:</span>
                        <span className="font-mono font-semibold text-foreground">
                          {displayPopulation
                            ? `${Number(displayPopulation).toLocaleString('uz-UZ')} kishi`
                            : 'Kiritilmagan'}
                        </span>
                      </div>
                      {activeAssessment?.per10k !== null && activeAssessment !== null && (
                        <div className="flex justify-between gap-2 text-muted-foreground">
                          <span>10 ming aholiga:</span>
                          <span className="font-mono font-bold text-foreground">
                            {activeAssessment.per10k.toFixed(2)} ta
                            {activeAssessment.relativeToAverage !== null &&
                            activeAssessment.relativeToAverage > 0
                              ? ` (${activeAssessment.relativeToAverage.toFixed(2)}×)`
                              : ''}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between gap-2 text-muted-foreground">
                        <span>Yetkazilgan zarar:</span>
                        <span className="font-mono font-bold text-warning">
                          {formatUZS(displayLoss)}
                        </span>
                      </div>
                      {!hoveredNeighborhood &&
                        (() => {
                          const cmp = getCompareStat(activeStat ? activeStat.name : null);
                          if (!cmp) return null;
                          return (
                            <CompareInfoRows
                              label={compareLabel}
                              currentCount={displayCount}
                              compareCount={cmp.count}
                              currentLoss={Number(displayLoss) || 0}
                              compareLoss={cmp.totalLoss}
                            />
                          );
                        })()}
                      {!activeStat && !hoveredNeighborhood && unassignedCount > 0 && (
                        <div
                          className="flex justify-between gap-2 text-[10px] text-muted-foreground/80"
                          data-testid="unassigned-count"
                        >
                          <span>Hudud ko‘rsatilmagan:</span>
                          <span className="font-mono">{unassignedCount} ta</span>
                        </div>
                      )}
                      {selectedDistrictName && (
                        <div className="flex justify-end pt-0.5">
                          <button
                            type="button"
                            onClick={() => handleSelectDistrict(null)}
                            className="shrink-0 inline-flex items-center gap-1 rounded-md bg-muted/80 hover:bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            title="Viloyat umumiy ko‘rinishiga qaytish"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            <span>Barchasi</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* B. Dialog ostidagi to'liq tumanlar ro'yxati */}
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-card/95 text-foreground rounded-xl border border-border shadow-xl pointer-events-auto">
                <div className="shrink-0 flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-border/60 bg-muted/30">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-[11px] font-bold text-foreground truncate">
                      Tumanlar ro‘yxati
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      ({districtListItems.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {selectedDistrictName && (
                      <button
                        type="button"
                        onClick={() => handleSelectDistrict(null)}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                        title="Tanlovni bekor qilish"
                        aria-label="Tanlovni bekor qilish"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSetDistrictPanelOpen(false)}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                      title="Tumanlar ro‘yxatini yopish"
                      aria-label="Tumanlar ro‘yxatini yopish"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto py-1 divide-y divide-border/30">
                  {districtListItems.length === 0 ? (
                    <div className="px-3 py-4 text-center text-[11px] text-muted-foreground">
                      Tumanlar topilmadi
                    </div>
                  ) : (
                    districtListItems.map((item) => {
                      const isSelected =
                        selectedDistrictName?.toLowerCase() === item.name.toLowerCase();
                      const isHovered = hoveredDistrict?.toLowerCase() === item.name.toLowerCase();
                      const count = Number(item.stat.count) || 0;
                      return (
                        <div key={item.name} ref={isSelected ? selectedDistrictItemRef : undefined}>
                          <button
                            type="button"
                            data-district-name={item.name}
                            aria-expanded={isSelected}
                            onMouseEnter={handleDistrictRowMouseEnter}
                            onMouseLeave={handleDistrictRowMouseLeave}
                            onClick={handleDistrictRowClick}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-primary/15 text-primary font-bold'
                                : isHovered
                                  ? 'bg-muted/80 text-foreground'
                                  : 'text-foreground/90 hover:bg-muted/60'
                            }`}
                            title={`${item.name}: ${count} ta ${entityLabel.toLowerCase()} • Zarar: ${formatUZS(item.stat.totalLoss)}`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              {isSelected ? (
                                <ChevronDown className="h-3 w-3 shrink-0 text-primary" />
                              ) : (
                                <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                              )}
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/15"
                                style={{ backgroundColor: item.assessment.colors.badgeBg }}
                              />
                              <span className="truncate">{item.name}</span>
                            </span>
                            {compareStatsMap && (
                              <CompareDelta
                                variant="text"
                                className="ml-auto text-[9.5px]"
                                delta={computeDelta(count, getCompareStat(item.name)?.count ?? 0)}
                              />
                            )}
                            <span
                              className={`shrink-0 min-w-[26px] text-center px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                                count === 0 ? 'bg-muted text-muted-foreground' : ''
                              }`}
                              style={
                                count > 0
                                  ? {
                                      backgroundColor: item.assessment.colors.badgeBg,
                                      color: item.assessment.colors.badgeText,
                                    }
                                  : undefined
                              }
                            >
                              {count}
                            </span>
                          </button>

                          {/* 1-DARAJALI AKKORDEON: TANLANGAN TUMAN MAHALLALARI */}
                          {isSelected && (
                            <div className="bg-muted/25 border-t border-border/40 px-2 py-1.5 space-y-1">
                              <div className="flex items-center justify-between px-1 text-[10px] font-semibold text-muted-foreground">
                                <span>Mahallalar ro‘yxati</span>
                                <span className="font-mono">({districtNeighborhoods.length})</span>
                              </div>

                              {districtNeighborhoods.length === 0 ? (
                                <div className="px-2 py-2 text-[10px] text-muted-foreground text-center rounded-md bg-background/60 border border-border/40">
                                  Mahalla ko‘rsatilgan {entityLabel.toLowerCase()} topilmadi
                                </div>
                              ) : (
                                <div className="space-y-0.5">
                                  {districtNeighborhoods.map((mahalla) => {
                                    const isMahallaExpanded = activeMahallaId === mahalla.id;
                                    const isMahallaHovered = hoveredNeighborhoodId === mahalla.id;
                                    const mCount = Number(mahalla.count) || 0;
                                    return (
                                      <div
                                        key={mahalla.id}
                                        className="rounded-lg overflow-hidden border border-transparent data-[open=true]:border-primary/25 data-[open=true]:bg-background/80"
                                        data-open={isMahallaExpanded}
                                      >
                                        <button
                                          type="button"
                                          data-mahalla-id={mahalla.id}
                                          aria-expanded={isMahallaExpanded}
                                          onMouseEnter={() => setHoveredNeighborhoodId(mahalla.id)}
                                          onMouseLeave={() =>
                                            setHoveredNeighborhoodId((prev) =>
                                              prev === mahalla.id ? null : prev,
                                            )
                                          }
                                          onClick={() => handleToggleMahalla(mahalla.id)}
                                          className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 text-left text-[11px] rounded-md transition-colors cursor-pointer ${
                                            isMahallaExpanded
                                              ? 'bg-primary/10 text-primary font-semibold'
                                              : isMahallaHovered
                                                ? 'bg-muted/80 text-foreground font-medium'
                                                : 'text-foreground/90 hover:bg-muted/70'
                                          }`}
                                          title={`${mahalla.name}: ${mCount} ta ${entityLabel.toLowerCase()} • Zarar: ${formatUZS(mahalla.totalLoss)}`}
                                        >
                                          <span className="flex items-center gap-1.5 min-w-0">
                                            {isMahallaExpanded ? (
                                              <ChevronDown className="h-3 w-3 shrink-0 text-primary" />
                                            ) : (
                                              <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                                            )}
                                            <span className="truncate">{mahalla.name}</span>
                                          </span>
                                          <span
                                            className={`shrink-0 min-w-[22px] text-center px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono ${
                                              isMahallaExpanded
                                                ? 'bg-primary text-primary-foreground'
                                                : 'bg-danger/15 text-danger '
                                            }`}
                                          >
                                            {mCount}
                                          </span>
                                        </button>

                                        {/* 2-DARAJALI AKKORDEON: MAHALLADAGI ARIZALAR / JINOYATLAR RO'YXATI */}
                                        {isMahallaExpanded && (
                                          <div className="px-1.5 pb-1.5 pt-1 border-t border-border/40 bg-background/70">
                                            {isMahallaRecordsLoading ? (
                                              <div className="flex items-center justify-center gap-1.5 py-2.5 text-[10px] text-muted-foreground">
                                                <Loader2 className="h-3 w-3 animate-spin text-primary" />
                                                <span>Yuklanmoqda...</span>
                                              </div>
                                            ) : isMahallaRecordsError ? (
                                              <div className="flex flex-col items-center gap-1 py-2 text-[10px] text-danger">
                                                <span>Ro‘yxatni yuklashda xatolik</span>
                                                <button
                                                  type="button"
                                                  onClick={() => void refetchMahallaRecords()}
                                                  className="text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                                                >
                                                  Qayta urinish
                                                </button>
                                              </div>
                                            ) : mahallaRecords.length === 0 ? (
                                              <div className="py-2 text-center text-[10px] text-muted-foreground">
                                                Ushbu mahallada ma‘lumot topilmadi
                                              </div>
                                            ) : (
                                              <div className="space-y-1 max-h-[220px] overflow-y-auto pr-0.5">
                                                {mahallaRecords.map((record) => {
                                                  const shortDate = formatShortDate(record.date);
                                                  const hoverTitle =
                                                    record.fabula?.trim() ||
                                                    record.subtitle?.trim() ||
                                                    `${record.number || ''} ${record.title}`.trim();
                                                  return (
                                                    <div
                                                      key={record.id}
                                                      role="button"
                                                      tabIndex={0}
                                                      data-nav-to={record.href}
                                                      onDoubleClick={(e) => {
                                                        if (e.metaKey || e.ctrlKey) {
                                                          window.open(
                                                            record.href,
                                                            '_blank',
                                                            'noopener,noreferrer',
                                                          );
                                                          return;
                                                        }
                                                        if (onNavigateItem) {
                                                          onNavigateItem(record.href);
                                                        } else {
                                                          window.location.assign(record.href);
                                                        }
                                                      }}
                                                      onKeyDown={(e) => {
                                                        if (e.key === 'Enter') {
                                                          e.preventDefault();
                                                          if (onNavigateItem) {
                                                            onNavigateItem(record.href);
                                                          } else {
                                                            window.location.assign(record.href);
                                                          }
                                                        }
                                                      }}
                                                      data-map-record-id={record.id}
                                                      className={`group block rounded-md border px-2 py-1.5 transition-colors cursor-pointer select-none ${
                                                        highlightedRecordId === record.id
                                                          ? 'border-primary bg-primary/15 ring-1 ring-primary/40'
                                                          : 'border-border/50 bg-card hover:border-primary/50 hover:bg-primary/[0.06]'
                                                      }`}
                                                      title={hoverTitle}
                                                    >
                                                      <div className="flex items-center justify-between gap-1.5">
                                                        <span className="inline-flex items-center gap-1 min-w-0 font-mono text-[10px] font-bold text-primary truncate">
                                                          <FileText className="h-2.5 w-2.5 shrink-0" />
                                                          <span className="truncate">
                                                            {record.number || 'Raqamsiz'}
                                                          </span>
                                                        </span>
                                                        <span className="inline-flex items-center gap-0.5 shrink-0 text-[9.5px] font-mono text-muted-foreground">
                                                          {shortDate && <span>{shortDate}</span>}
                                                          <ArrowUpRight className="h-2.5 w-2.5 opacity-60 group-hover:opacity-100 group-hover:text-primary transition-opacity" />
                                                        </span>
                                                      </div>

                                                      <div className="mt-0.5 text-[10.5px] font-medium text-foreground truncate">
                                                        {record.title}
                                                      </div>

                                                      {(record.crimeArticle ||
                                                        (record.amount !== undefined &&
                                                          record.amount !== null &&
                                                          record.amount > 0)) && (
                                                        <div className="mt-1 flex items-center justify-between gap-1.5 text-[9.5px] text-muted-foreground">
                                                          <span className="inline-flex items-center gap-1 min-w-0 truncate">
                                                            {record.crimeArticle && (
                                                              <>
                                                                <span
                                                                  className="h-1.5 w-1.5 rounded-full shrink-0"
                                                                  style={{
                                                                    backgroundColor:
                                                                      resolveCrimeDotColor(
                                                                        record.crimeArticle,
                                                                      ),
                                                                  }}
                                                                />
                                                                <span className="font-mono text-primary/85 truncate">
                                                                  {record.crimeArticle}
                                                                </span>
                                                              </>
                                                            )}
                                                          </span>
                                                          {record.amount !== undefined &&
                                                            record.amount !== null &&
                                                            record.amount > 0 && (
                                                              <span className="font-mono font-semibold text-warning shrink-0">
                                                                {formatUZS(record.amount)}
                                                              </span>
                                                            )}
                                                        </div>
                                                      )}
                                                    </div>
                                                  );
                                                })}
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Yopiq holatda chap tepa burchakdagi ochish tugmasi va tanlangan tuman belgisi */}
              <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => handleSetDistrictPanelOpen(true)}
                  className="inline-flex items-center gap-1.5 bg-card/95 hover:bg-muted border border-border px-2.5 py-1.5 rounded-xl text-xs font-semibold text-foreground shadow-lg transition-colors cursor-pointer"
                  title="Tumanlar ro‘yxatini ochish"
                >
                  <List className="h-3.5 w-3.5 text-primary" />
                  <span>Tumanlar</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-primary/15 text-primary text-[10px] font-mono font-bold">
                    {districtListItems.length}
                  </span>
                </button>

                {selectedDistrictName && (
                  <div className="flex items-center gap-2 bg-card/95 border border-primary/40 px-2.5 py-1.5 rounded-xl text-xs text-foreground shadow-lg">
                    <span className="font-bold text-primary">{selectedDistrictName}</span>
                    <span className="text-muted-foreground font-mono text-[11px]">
                      (
                      {(
                        districtStatsMap.get(selectedDistrictName) ||
                        districtStatsMap.get(
                          selectedDistrictName.toLowerCase().replace(/['`‘’ʻʼ]/g, ''),
                        )
                      )?.count || 0}{' '}
                      ta)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSelectDistrict(null)}
                      className="inline-flex items-center gap-1 rounded-lg bg-muted/80 hover:bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      title="Viloyat umumiy ko‘rinishiga qaytish"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Barcha tumanlar</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Ro'yxat yopiq bo'lsa ham xaritada hover qilganda chap tepada dialog chiqadi */}
              {hoveredDistrict &&
                !selectedDistrictName &&
                (() => {
                  const hoveredStat = districtStatsMap.get(hoveredDistrict) ||
                    districtStatsMap.get(
                      hoveredDistrict.toLowerCase().replace(/['`‘’ʻʼ]/g, ''),
                    ) || {
                      id: '',
                      name: hoveredDistrict,
                      count: 0,
                      totalLoss: 0,
                    };
                  const hoveredAssessment = getDistrictRiskAssessment(
                    hoveredStat,
                    riskSummary,
                    effectiveColorMode,
                  );
                  return (
                    <div className="bg-card/95 text-foreground p-2.5 rounded-xl border border-border shadow-xl pointer-events-none w-[248px] sm:w-[264px]">
                      <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-1.5 mb-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/15"
                            style={{ backgroundColor: hoveredAssessment.colors.badgeBg }}
                          />
                          <span className="font-extrabold text-[13px] text-primary truncate">
                            {hoveredDistrict}
                          </span>
                        </div>
                        <Badge className="shrink-0 bg-primary/15 text-primary border-primary/30 text-[10px] font-mono px-1.5 py-0">
                          {hoveredStat.count || 0} ta
                        </Badge>
                      </div>
                      <div className="space-y-1 text-[11px]">
                        <div className="flex justify-between gap-2 text-muted-foreground">
                          <span>Aholi soni:</span>
                          <span className="font-mono font-semibold text-foreground">
                            {hoveredAssessment.population
                              ? `${hoveredAssessment.population.toLocaleString('uz-UZ')} kishi`
                              : 'Kiritilmagan'}
                          </span>
                        </div>
                        {hoveredAssessment.per10k !== null && (
                          <div className="flex justify-between gap-2 text-muted-foreground">
                            <span>10 ming aholiga:</span>
                            <span className="font-mono font-bold text-foreground">
                              {hoveredAssessment.per10k.toFixed(2)} ta
                              {hoveredAssessment.relativeToAverage !== null &&
                              hoveredAssessment.relativeToAverage > 0
                                ? ` (${hoveredAssessment.relativeToAverage.toFixed(2)}×)`
                                : ''}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between gap-2 text-muted-foreground">
                          <span>Yetkazilgan zarar:</span>
                          <span className="font-mono font-bold text-warning">
                            {formatUZS(hoveredStat.totalLoss)}
                          </span>
                        </div>
                        {(() => {
                          const cmp = getCompareStat(hoveredDistrict);
                          if (!cmp) return null;
                          return (
                            <CompareInfoRows
                              label={compareLabel}
                              currentCount={Number(hoveredStat.count) || 0}
                              compareCount={cmp.count}
                              currentLoss={Number(hoveredStat.totalLoss) || 0}
                              compareLoss={cmp.totalLoss}
                            />
                          );
                        })()}
                      </div>
                    </div>
                  );
                })()}
            </>
          )}
        </div>
      )}

      {/* 1. MAHALLA SOZLASH PANELI (Faqat tuman tanlanganda va "Surish" yoqilganda chiqadi) */}
      {selectedDistrictName && isMoveMode && (
        <div className="absolute top-4 left-4 z-30 flex flex-wrap items-center gap-2 pointer-events-auto">
          {lastMovedMahalla && customMahallaCenters[lastMovedMahalla] && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleResetSingleMahalla(lastMovedMahalla)}
              className="h-9 px-2.5 text-[11px] bg-popover/95 text-warning border-warning/40 hover:bg-popover cursor-pointer gap-1 shadow-lg rounded-xl"
              title="Oxirgi ko'chirilgan mahallani asl o'rniga qaytarish"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>"{lastMovedMahalla.split('__')[1] || lastMovedMahalla}"ni qaytarish</span>
            </Button>
          )}

          {Object.keys(customMahallaCenters).length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleResetAllMahallas}
              className="h-9 px-2.5 text-[11px] bg-danger/18 text-danger border-danger/40 hover:bg-danger/20 cursor-pointer gap-1 shadow-lg rounded-xl"
              title="Barcha surilgan mahallalarni default kordinatasiga qaytarish"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Mahallalarni dastlabki holatga qaytarish</span>
            </Button>
          )}

          <Button
            size="sm"
            variant="default"
            onClick={() => setIsMoveMode(false)}
            className="h-9 px-3 text-xs bg-success hover:bg-success/85 text-success-foreground font-bold cursor-pointer gap-1 shadow-lg rounded-xl"
          >
            <Check className="h-4 w-4" />
            <span>Tayyor</span>
          </Button>
        </div>
      )}

      {/* 2. KORDINATALARNI SOZLASH VA TIKLASH PANELI (Faqat "Surish" bosilgandagina chiqadi!) */}
      {isMoveMode && !selectedDistrictName && (
        <div className="absolute top-4 left-4 z-30 flex flex-wrap items-center gap-2 bg-popover/95 border border-sky-500/50 px-3 py-1.5 rounded-xl text-xs text-popover-foreground shadow-2xl backdrop-blur-md animate-in fade-in max-w-[calc(100%-250px)] pointer-events-auto">
          <div className="flex items-center gap-1.5 text-sky-400 font-semibold text-[11px]">
            <Move className="h-3.5 w-3.5 animate-pulse text-sky-400" />
            <span>Nishonlar surilishi:</span>
          </div>

          {lastMovedDistrict && customCenters[lastMovedDistrict] && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleResetSingleDistrict(lastMovedDistrict)}
              className="h-7 px-2 text-[11px] bg-popover text-warning border-warning/40 hover:bg-popover/85 cursor-pointer gap-1"
              title="Oxirgi ko'chirilgan tuman nishonini o'z o'rniga qaytarish"
            >
              <RotateCcw className="h-3 w-3" />
              <span>"{lastMovedDistrict}"ni qaytarish</span>
            </Button>
          )}

          {Object.keys(customCenters).length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={handleResetAllDistricts}
              className="h-7 px-2 text-[11px] bg-danger/16 text-danger border-danger/40 hover:bg-danger/20 cursor-pointer gap-1"
              title="Barcha nishonlarni default kordinatalariga qaytarish"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Barchasini dastlabki holatga qaytarish</span>
            </Button>
          )}

          <Button
            size="sm"
            variant="default"
            onClick={() => setIsMoveMode(false)}
            className="h-7 px-2.5 text-[11px] bg-success hover:bg-success/85 text-success-foreground font-bold cursor-pointer gap-1"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Tayyor</span>
          </Button>
        </div>
      )}

      {/* 3. O'NG YUQORI TUGMALAR (Fullscreen davr filtri + Xarita turi, Surish, Zoom +, Zoom -, Reset, Fullscreen) */}
      <div className="absolute top-3 right-3 z-30 flex flex-wrap items-start justify-end gap-1.5 pointer-events-auto max-w-[calc(100%-340px)]">
        {isFullscreen && renderFullscreenFilter && (
          <div className="flex flex-col items-end gap-1.5">
            {renderFullscreenFilter(fullscreenContainerEl)}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <div
            className="inline-flex items-center h-9 p-0.5 rounded-xl border border-border bg-card/95 shadow-lg backdrop-blur-md"
            title="Xarita ko‘rinishini almashtirish"
          >
            {(
              [
                { id: 'yandex#map', label: 'Sxema' },
                { id: 'yandex#satellite', label: 'Sputnik' },
                { id: 'yandex#hybrid', label: 'Gibrid' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleChangeMapType(opt.id)}
                className={`h-full px-2.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  mapType === opt.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/70'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsMoveMode((prev) => !prev)}
            className={`h-9 px-2.5 gap-1.5 text-xs shadow-lg backdrop-blur-md rounded-xl cursor-pointer border ${
              isMoveMode
                ? 'bg-sky-600 text-white border-sky-400 font-bold hover:bg-sky-700'
                : 'bg-card/95 text-foreground border-border hover:bg-muted'
            }`}
            title={
              isMoveMode
                ? 'Surish rejimini yakunlash'
                : selectedDistrictName
                  ? "Mahallalar o'rnini surib sozlash"
                  : "Aylana nishonlar o'rnini surib sozlash"
            }
          >
            <Move className="h-4 w-4" />
            <span className="hidden sm:inline">{isMoveMode ? 'Saqlash' : 'Surish'}</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleZoomIn}
            className="h-9 w-9 p-0 bg-card/95 text-foreground border-border hover:bg-muted shadow-lg backdrop-blur-md rounded-xl cursor-pointer"
            title="Kattalashtirish (+)"
          >
            <Plus className="h-4 w-4" />
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={handleZoomOut}
            className="h-9 w-9 p-0 bg-card/95 text-foreground border-border hover:bg-muted shadow-lg backdrop-blur-md rounded-xl cursor-pointer"
            title="Kichraytirish (-)"
          >
            <Minus className="h-4 w-4" />
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => handleSelectDistrict(null)}
            className="h-9 w-9 p-0 bg-card/95 text-foreground border-border hover:bg-muted shadow-lg backdrop-blur-md rounded-xl cursor-pointer"
            title="Markazga qaytarish"
          >
            <RefreshCw className="h-4 w-4" />
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={toggleFullscreen}
            className="h-9 w-9 p-0 bg-card/95 text-foreground border-border hover:bg-muted shadow-lg backdrop-blur-md rounded-xl cursor-pointer"
            title={isFullscreen ? 'Kichraytirish' : "To'liq ekranga (Full Screen)"}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4 text-warning" />
            ) : (
              <Expand className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* 3. ASOSIY YANDEX XARITA DIVI */}
      <div
        ref={mapContainerRef}
        className={`w-full h-full cursor-grab active:cursor-grabbing ${
          isDark && mapType === 'yandex#map' ? 'bg-[#0a0f1d] ymaps-dark-mode' : 'bg-muted'
        }`}
      />

      {/* 4. YUKLANISH HOLATI SKELETONI YOKI XATO FALLBACK */}
      {mapLoadError && !isYmapsReady ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-card/95 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-foreground">Xarita yuklanmadi</p>
          <p className="text-xs text-muted-foreground max-w-sm">{mapLoadError}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const oldScript = document.getElementById('yandex-maps-script-tag');
              oldScript?.remove();
              setMapLoadError(null);
              setMapRetryAttempt((n) => n + 1);
            }}
          >
            Qayta yuklash
          </Button>
        </div>
      ) : (
        (!isYmapsReady || isLoading) && (
          <div className="absolute inset-0 z-20">
            <MapCanvasSkeleton showControls={false} statusText="Xarita yuklanmoqda..." />
          </div>
        )
      )}

      {/* 5. PASTKI JINOYAT TURLARI PANELI (Firibgarlik, O'g'rilik, Boshqa) */}
      {!isMoveMode && (
        <div
          ref={crimeFilterBarRef}
          className={`absolute bottom-3 z-30 flex flex-wrap items-center gap-1 bg-card/95 border border-border p-1 rounded-xl shadow-xl pointer-events-auto transition-all ${
            isDistrictPanelOpen
              ? 'left-[288px] sm:left-[300px] max-w-[calc(100%-460px)]'
              : 'left-3 max-w-[calc(100%-180px)]'
          }`}
        >
          {(
            [
              {
                key: 'all',
                label: 'Barchasi',
                count: activeCrimeBreakdown.total,
                dotCls: 'bg-primary',
                activeCls: 'bg-primary text-primary-foreground shadow-xs',
                badgeActiveCls: 'bg-primary-foreground/20 text-primary-foreground',
              },
              {
                key: 'fraud',
                label: 'Firibgarlik',
                count: activeCrimeBreakdown.fraud,
                dotCls: 'bg-info',
                activeCls: 'bg-primary text-primary-foreground shadow-xs',
                badgeActiveCls: 'bg-white/20 text-white',
              },
              {
                key: 'theft',
                label: 'O‘g‘rilik',
                count: activeCrimeBreakdown.theft,
                dotCls: 'bg-danger',
                activeCls: 'bg-danger text-danger-foreground shadow-xs',
                badgeActiveCls: 'bg-white/20 text-white',
              },
              {
                key: 'other',
                label: 'Boshqa',
                count: activeCrimeBreakdown.other,
                dotCls: 'bg-success',
                activeCls: 'bg-success text-success-foreground shadow-xs',
                badgeActiveCls: 'bg-white/20 text-white',
              },
            ] as const
          ).map((item) => {
            const isActive = crimeFilter === item.key;
            const isMenuOpen = item.key !== 'all' && openMethodMenuKey === item.key;
            const categoryMethods =
              item.key === 'all' ? EMPTY_CRIME_METHODS : sortedMethodsByCategory[item.key];
            const activeMethodLabel =
              isActive && item.key !== 'all' && selectedCrimeMethod
                ? selectedCrimeMethod.name
                : null;
            // Usul tanlangan faol toifada son ham usul bo'yicha filtrlangan bo'ladi (xarita bilan mos)
            const displayCount =
              activeMethodLabel && methodCrimeBreakdown && item.key !== 'all'
                ? methodCrimeBreakdown[item.key]
                : item.count;
            const countTitle =
              activeMethodLabel && methodCrimeBreakdown
                ? `${activeMethodLabel}: ${displayCount} ta (toifa bo‘yicha jami: ${item.count} ta)`
                : undefined;

            return (
              <div key={item.key} className="relative">
                {isMenuOpen && (
                  <div
                    role="menu"
                    aria-label={`${item.label} usullari`}
                    className="absolute bottom-full left-0 mb-2 w-64 sm:w-72 rounded-xl border border-border bg-card/98 p-1.5 shadow-2xl backdrop-blur-md z-50"
                  >
                    <div className="flex items-center justify-between gap-2 px-2 py-1 border-b border-border/60 mb-1">
                      <span className="text-[11px] font-bold text-foreground truncate">
                        {item.label} — Jinoyat usullari
                      </span>
                      {activeCrimeMethodId && isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCrimeMethodId(null);
                            setOpenMethodMenuKey(null);
                          }}
                          className="text-[10px] font-semibold text-primary hover:underline cursor-pointer shrink-0"
                        >
                          Tozalash
                        </button>
                      )}
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-0.5 pr-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCrimeFilter(item.key);
                          setActiveCrimeMethodId(null);
                          setOpenMethodMenuKey(null);
                        }}
                        className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold transition-colors cursor-pointer ${
                          isActive && !activeCrimeMethodId
                            ? 'bg-primary/15 text-primary'
                            : 'text-foreground hover:bg-muted/80'
                        }`}
                      >
                        <span>Barcha {item.label.toLowerCase()} usullari</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {isActive && !activeCrimeMethodId && (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span
                            className={`px-1.5 py-0 rounded-full text-[10px] font-bold font-mono tabular-nums ${
                              item.count > 0
                                ? 'bg-primary/15 text-primary'
                                : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {item.count}
                          </span>
                        </div>
                      </button>

                      {categoryMethods.length === 0 ? (
                        <div className="px-2 py-2 text-[11px] text-muted-foreground">
                          Usullar topilmadi
                        </div>
                      ) : (
                        categoryMethods.map((method) => {
                          const isMethodSelected = isActive && activeCrimeMethodId === method.id;
                          const methodCount = activeMethodCounts[`${item.key}:${method.id}`] || 0;
                          return (
                            <button
                              key={method.id}
                              type="button"
                              onClick={() => {
                                setCrimeFilter(item.key);
                                setActiveCrimeMethodId(method.id);
                                setOpenMethodMenuKey(null);
                              }}
                              className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${
                                isMethodSelected
                                  ? 'bg-primary/15 text-primary font-semibold'
                                  : 'text-foreground/90 hover:bg-muted/80'
                              }`}
                            >
                              <span className="truncate">{method.name}</span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {isMethodSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                                <span
                                  className={`px-1.5 py-0 rounded-full text-[10px] font-bold font-mono tabular-nums ${
                                    methodCount > 0
                                      ? 'bg-muted text-foreground'
                                      : 'bg-muted/60 text-muted-foreground/70'
                                  }`}
                                >
                                  {methodCount}
                                </span>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  aria-expanded={item.key !== 'all' ? isMenuOpen : undefined}
                  onClick={() => {
                    if (item.key === 'all') {
                      setCrimeFilter('all');
                      setActiveCrimeMethodId(null);
                      setOpenMethodMenuKey(null);
                      return;
                    }
                    if (crimeFilter !== item.key) {
                      setCrimeFilter(item.key);
                      setActiveCrimeMethodId(null);
                      setOpenMethodMenuKey(item.key);
                    } else {
                      setOpenMethodMenuKey((prev) => (prev === item.key ? null : item.key));
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                    isActive
                      ? item.activeCls
                      : 'text-foreground/90 hover:bg-muted/80 hover:text-foreground'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${isActive ? 'bg-current opacity-85' : item.dotCls}`}
                  />
                  <span className="max-w-[140px] truncate">
                    {activeMethodLabel ? `${item.label} · ${activeMethodLabel}` : item.label}
                  </span>
                  <span
                    title={countTitle}
                    className={`px-1.5 py-0 rounded-full text-[10px] font-bold font-mono ${
                      isActive ? item.badgeActiveCls : 'bg-muted text-foreground'
                    }`}
                  >
                    {displayCount}
                  </span>
                  {item.key !== 'all' && (
                    <ChevronUp
                      className={`h-3 w-3 shrink-0 opacity-80 transition-transform ${
                        isMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default QashqadaryoYandexMap;
