import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Map as MapIcon, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { MahallaPolygonEditorMap } from '@/components/map-settings/mahalla-polygon-editor-map';
import { Badge } from '@/components/ui/badge';
import { DistrictSearchSelect } from '@/components/ui/district-search-select';
import { Input } from '@/components/ui/input';
import { useUrlParam, useUrlText } from '@/hooks/use-url-param';
import {
  districtsApi,
  type NeighborhoodBoundaryItem,
  neighborhoodsApi,
} from '@/lib/api/references';
import type { GeoJsonPolygon, LatLon } from '@/lib/geo/polygon-geometry.util';
import { queryKeys } from '@/lib/query-keys';
import { matchesLatinSearch } from '@/lib/transliterate';
import { oneOf, parseId } from '@/lib/url-parsers';
import type { District } from '@/types/models';

interface GeoJsonDistrictFeature {
  properties: { name: string };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: unknown;
  };
}

const EMPTY_DISTRICTS: District[] = [];
const EMPTY_BOUNDARIES: NeighborhoodBoundaryItem[] = [];
const EMPTY_RING: LatLon[] = [];

function normalizeDistrictKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/['`‘’ʻʼ]/g, '')
    .replace(/\b(tumani|tuman|shahri|shahar|t\.|sh\.)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractLargestOuterRing(feature?: GeoJsonDistrictFeature): LatLon[] {
  if (!feature?.geometry) return EMPTY_RING;
  const { type, coordinates } = feature.geometry;
  let rings: [number, number][][] = [];
  if (type === 'Polygon' && Array.isArray(coordinates)) {
    const outer = coordinates[0] as [number, number][] | undefined;
    if (outer) rings = [outer];
  } else if (type === 'MultiPolygon' && Array.isArray(coordinates)) {
    rings = (coordinates as [number, number][][][])
      .map((poly) => poly?.[0])
      .filter((r): r is [number, number][] => Array.isArray(r) && r.length >= 3);
  }
  if (rings.length === 0) return EMPTY_RING;
  rings.sort((a, b) => b.length - a.length);
  return rings[0].map(([lon, lat]) => [lat, lon] as LatLon);
}

export function MapSettingsPage() {
  const queryClient = useQueryClient();
  // Tuman, qidiruv va ko'rinish URL'da; tanlangan mahalla (chizish holati) lokal
  const [selectedDistrictId, setSelectedDistrictId] = useUrlParam('district_id', '', {
    resets: ['search'],
    parse: parseId,
  });
  const [selectedNeighborhoodId, setSelectedNeighborhoodId] = useState<string | null>(null);
  const { text: search, setText: setSearch } = useUrlText('search', { delay: 300 });
  const [filterMode, setFilterMode] = useUrlParam<'all' | 'drawn' | 'missing'>('filter', 'all', {
    parse: oneOf<'all' | 'drawn' | 'missing'>('all', 'drawn', 'missing'),
  });

  // 1. Tumanlar ro'yxati (yagona queryKey + 5 daqiqa staleTime)
  const { data: districtsResp } = useQuery({
    queryKey: queryKeys.references.districtsSelect,
    queryFn: () => districtsApi.getAll({ limit: 500 }),
    staleTime: 5 * 60_000,
  });

  const qashqadaryoDistricts = useMemo(() => {
    const all = districtsResp?.items ?? EMPTY_DISTRICTS;
    const filtered = all.filter((d) => !d.region || d.region.code === 'QASHQADARYO');
    return filtered.length > 0 ? filtered : all;
  }, [districtsResp]);

  const effectiveDistrictId = selectedDistrictId || qashqadaryoDistricts[0]?.id || null;
  const activeDistrict = useMemo(
    () => qashqadaryoDistricts.find((d) => d.id === effectiveDistrictId) ?? null,
    [qashqadaryoDistricts, effectiveDistrictId],
  );

  // 2. Qashqadaryo tuman chegara GeoJSON (tuman konturi + magnit uchun)
  const { data: districtsGeoJson } = useQuery<{ features: GeoJsonDistrictFeature[] }>({
    queryKey: queryKeys.geo.districts,
    queryFn: async () => {
      const res = await fetch('/geo/qashqadaryo-real-districts.json');
      if (!res.ok) throw new Error('GeoJSON yuklanmadi');
      return (await res.json()) as { features: GeoJsonDistrictFeature[] };
    },
    staleTime: 30 * 60_000,
  });

  const activeDistrictRing = useMemo<LatLon[]>(() => {
    if (!activeDistrict || !districtsGeoJson?.features) return EMPTY_RING;
    const targetKey = normalizeDistrictKey(activeDistrict.name || '');
    const feat = districtsGeoJson.features.find(
      (f) => normalizeDistrictKey(f.properties.name || '') === targetKey,
    );
    return extractLargestOuterRing(feat);
  }, [activeDistrict, districtsGeoJson]);

  // 3. Tanlangan tumandagi mahallalar va ularning poligonlari
  const { data: boundariesData, isLoading: isBoundariesLoading } = useQuery({
    queryKey: queryKeys.references.neighborhoodBoundaries(effectiveDistrictId),
    enabled: Boolean(effectiveDistrictId),
    queryFn: () => neighborhoodsApi.getBoundaries(effectiveDistrictId!),
    staleTime: 5 * 60_000,
  });

  const neighborhoods = boundariesData ?? EMPTY_BOUNDARIES;

  const stats = useMemo(() => {
    const total = neighborhoods.length;
    const drawn = neighborhoods.filter((n) => Boolean(n.boundary_geojson)).length;
    const percent = total > 0 ? Math.round((drawn / total) * 100) : 0;
    return { total, drawn, missing: total - drawn, percent };
  }, [neighborhoods]);

  const filteredNeighborhoods = useMemo(() => {
    const q = search.trim();
    return neighborhoods.filter((n) => {
      if (filterMode === 'drawn' && !n.boundary_geojson) return false;
      if (filterMode === 'missing' && n.boundary_geojson) return false;
      if (q && !matchesLatinSearch(n.name, q)) return false;
      return true;
    });
  }, [neighborhoods, search, filterMode]);

  const selectedNeighborhood = useMemo(
    () => neighborhoods.find((n) => n.id === selectedNeighborhoodId) ?? null,
    [neighborhoods, selectedNeighborhoodId],
  );

  const saveBoundaryMutation = useMutation({
    mutationFn: ({
      id,
      geojson,
      updateCenter,
    }: {
      id: string;
      geojson: GeoJsonPolygon;
      updateCenter: boolean;
    }) =>
      neighborhoodsApi.updateBoundary(id, {
        boundary_geojson: geojson,
        update_center: updateCenter,
      }),
    onSuccess: (updated) => {
      toast.success(`«${updated.name}» mahalla chegarasi saqlandi`);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.references.neighborhoodBoundaries(effectiveDistrictId),
      });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-statistics'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Mahalla chegarasini saqlashda xatolik yuz berdi';
      toast.error(msg);
    },
  });

  const deleteBoundaryMutation = useMutation({
    mutationFn: (id: string) => neighborhoodsApi.deleteBoundary(id),
    onSuccess: (updated) => {
      toast.success(`«${updated.name}» chegarasi o‘chirildi`);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.references.neighborhoodBoundaries(effectiveDistrictId),
      });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-statistics'] });
    },
    onError: () => {
      toast.error('Chegarani o‘chirishda xatolik yuz berdi');
    },
  });

  return (
    <div className="space-y-4">
      {/* SARLAVHA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
            <MapIcon className="h-5 w-5 text-primary" />
            Xaritani sozlash — Mahalla chegaralari
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Istalgan tuman va mahalla yuzasini xaritada chizing. Qo‘shni mahallalarga yaqinlashganda
            magnit avtomatik tutashtiradi.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs font-mono px-2.5 py-1">
            Chizilgan: <strong className="ml-1 text-success">{stats.drawn}</strong> / {stats.total}{' '}
            ({stats.percent}%)
          </Badge>
        </div>
      </div>

      {/* ASOSIY 2 USTUNLI STUDIYA */}
      <div className="grid grid-cols-1 lg:grid-cols-[330px_1fr] gap-4 items-stretch min-h-[640px]">
        {/* CHAP PANEL: TUMAN VA MAHALLALAR RO'YXATI */}
        <div className="flex flex-col rounded-xl border border-border bg-card overflow-hidden max-h-[720px]">
          <div className="p-3 border-b border-border space-y-2.5 bg-muted/20">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Tuman / Shahar
              </label>
              <DistrictSearchSelect
                districts={qashqadaryoDistricts}
                value={effectiveDistrictId}
                onChange={(id) => {
                  setSelectedDistrictId(id ?? '');
                  setSelectedNeighborhoodId(null);
                }}
                allowClear={false}
                size="sm"
              />
            </div>

            {/* PROGRESS BAR */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-muted-foreground">
                <span>Hudud qamrovi</span>
                <span className="font-mono font-semibold text-foreground">{stats.percent}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-success transition-all duration-300"
                  style={{ width: `${stats.percent}%` }}
                />
              </div>
            </div>

            {/* QIDIRUV */}
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Mahalla nomini qidiring..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            {/* FILTR TUGMALARI */}
            <div className="grid grid-cols-3 gap-1 text-[11px] font-semibold">
              {(
                [
                  ['all', `Barchasi (${stats.total})`],
                  ['drawn', `Chizilgan (${stats.drawn})`],
                  ['missing', `Yo‘q (${stats.missing})`],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`py-1 px-1.5 rounded-md border transition-colors cursor-pointer truncate ${
                    filterMode === mode
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background text-muted-foreground border-border hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* MAHALLALAR RO'YXATI */}
          <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
            {isBoundariesLoading ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Mahallalar yuklanmoqda...
              </div>
            ) : filteredNeighborhoods.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Mahalla topilmadi
              </div>
            ) : (
              filteredNeighborhoods.map((m) => {
                const isSelected = m.id === selectedNeighborhoodId;
                const hasBoundary = Boolean(m.boundary_geojson);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedNeighborhoodId(m.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                        : 'hover:bg-muted text-foreground'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {hasBoundary ? (
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isSelected ? 'text-primary-foreground' : 'text-success'
                          }`}
                        />
                      ) : (
                        <Circle
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isSelected ? 'text-primary-foreground/70' : 'text-muted-foreground/50'
                          }`}
                        />
                      )}
                      <span className="truncate">{m.name}</span>
                    </div>
                    {hasBoundary && m.boundary_area_km2 ? (
                      <span
                        className={`text-[10px] font-mono shrink-0 ${
                          isSelected ? 'text-primary-foreground/85' : 'text-muted-foreground'
                        }`}
                      >
                        {m.boundary_area_km2.toFixed(2)} km²
                      </span>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* O'NG PANEL: INTERAKTIV XARITA STUDIYASI */}
        <MahallaPolygonEditorMap
          districtName={activeDistrict?.name || 'Tuman'}
          districtOuterRing={activeDistrictRing}
          neighborhoods={neighborhoods}
          selectedNeighborhood={selectedNeighborhood}
          onSelectNeighborhood={(id) => setSelectedNeighborhoodId(id)}
          onSaveBoundary={async (id, geojson, updateCenter) => {
            await saveBoundaryMutation.mutateAsync({ id, geojson, updateCenter });
          }}
          onDeleteBoundary={async (id) => {
            await deleteBoundaryMutation.mutateAsync(id);
          }}
          isSaving={saveBoundaryMutation.isPending || deleteBoundaryMutation.isPending}
        />
      </div>
    </div>
  );
}

export default MapSettingsPage;
