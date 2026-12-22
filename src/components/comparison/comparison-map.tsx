import { useQuery } from '@tanstack/react-query';
import { Loader2, RotateCcw } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';

import { useYandexMaps } from '@/lib/geo/use-yandex-maps';
import { queryKeys } from '@/lib/query-keys';
import { useThemeTokens, withAlpha } from '@/lib/theme/tokens';

import { normName } from './comparison-utils';

/**
 * Solishtirish sahifasining markazidagi Yandex xaritasi.
 * Faqat viloyat ko'rinadi (atrofi sahifa foni bilan yopiladi), tumanlar 1-davr va 2-davr
 * farqiga qarab bo'yaladi: o'sgan — qizg'ish, kamaygan — yashil. Tuman bosilsa tanlanadi,
 * tanlangan tuman yana bosilsa yoki viloyatdan tashqariga bosilsa — butun viloyat.
 */

type Coords = number[] | Coords[];
interface DistrictFeature {
  properties: { name: string; center?: [number, number] };
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: Coords };
}
interface ProvinceFeature {
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: Coords };
}

interface GeoObject {
  events: { add: (e: string, h: (ev: { get: (k: string) => unknown }) => void) => void };
  options: { set: (o: Record<string, unknown>) => void };
}
interface MapInstance {
  setBounds: (b: [[number, number], [number, number]], o?: Record<string, unknown>) => void;
  events: GeoObject['events'];
  geoObjects: { add: (o: GeoObject) => void; remove: (o: GeoObject) => void };
  container: { fitToViewport: () => void };
  destroy: () => void;
}
interface Ymaps {
  Map: new (
    el: HTMLElement,
    s: Record<string, unknown>,
    o?: Record<string, unknown>,
  ) => MapInstance;
  Polygon: new (g: unknown, p?: Record<string, unknown>, o?: Record<string, unknown>) => GeoObject;
  Placemark: new (
    g: [number, number],
    p?: Record<string, unknown>,
    o?: Record<string, unknown>,
  ) => GeoObject;
  templateLayoutFactory: { createClass: (t: string) => unknown };
}
const ymapsOf = () => (window as unknown as { ymaps?: Ymaps }).ymaps;

const PROVINCE_BOUNDS: [[number, number], [number, number]] = [
  [38.0075, 64.3777],
  [39.57, 67.6851],
];
/** Viloyatdan tashqarini yopuvchi katta to'rtburchak */
const OUTER_RING: [number, number][] = [
  [34, 58],
  [34, 74],
  [44, 74],
  [44, 58],
  [34, 58],
];

const flip = (pt: number[]): [number, number] => [pt[1], pt[0]];
function toYmaps(type: 'Polygon' | 'MultiPolygon', c: Coords): [number, number][][][] {
  return type === 'Polygon'
    ? [(c as number[][][]).map((ring) => ring.map(flip))]
    : (c as number[][][][]).map((poly) => poly.map((ring) => ring.map(flip)));
}

const escapeHtml = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch,
  );

export interface MapDistrictValue {
  a: number;
  b: number;
}

interface Props {
  values: ReadonlyMap<string, MapDistrictValue>;
  selected: string | null;
  onSelect: (name: string | null) => void;
  allowedDistrictNames?: readonly string[] | null;
  entityLabel: string;
}

export const ComparisonMap = memo(function ComparisonMap({
  values,
  selected,
  onSelect,
  allowedDistrictNames,
  entityLabel,
}: Props) {
  const [retry, setRetry] = useState(0);
  const { ready, error } = useYandexMaps(retry);
  const tokens = useThemeTokens();
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const objectsRef = useRef<GeoObject[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const selectRef = useRef(onSelect);
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectRef.current = onSelect;
    selectedRef.current = selected;
  });

  const { data: districts } = useQuery<{ features: DistrictFeature[] }>({
    queryKey: queryKeys.geo.districts,
    queryFn: async () => {
      const res = await fetch('/geo/qashqadaryo-real-districts.json');
      if (!res.ok) throw new Error('Tumanlar GeoJSON yuklanmadi');
      return res.json();
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const { data: province } = useQuery<ProvinceFeature>({
    queryKey: queryKeys.geo.provinceBoundary,
    queryFn: async () => {
      const res = await fetch('/geo/qashqadaryo-province-boundary.json');
      if (!res.ok) throw new Error('Viloyat chegarasi GeoJSON yuklanmadi');
      return res.json();
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const features = useMemo(() => {
    const allowed = allowedDistrictNames?.length
      ? new Set(allowedDistrictNames.map(normName))
      : null;
    const list = (districts?.features ?? []).filter(
      (f) => !allowed || allowed.has(normName(f.properties.name)),
    );
    // Shahar poligonlari tuman ichida — ustida chizilsin
    return [...list].sort(
      (x, y) =>
        Number(/\bsh\.?$/i.test(x.properties.name)) - Number(/\bsh\.?$/i.test(y.properties.name)),
    );
  }, [districts, allowedDistrictNames]);

  // 1. Xarita (bir marta)
  useEffect(() => {
    const ymaps = ymapsOf();
    if (!ready || !ymaps || !boxRef.current || mapRef.current) return;
    const map = new ymaps.Map(
      boxRef.current,
      { center: [38.79, 66.03], zoom: 8, controls: [], type: 'yandex#satellite', behaviors: [] },
      { suppressMapOpenBlock: true, yandexMapDisablePoiInteractivity: true },
    );
    map.setBounds(PROVINCE_BOUNDS, { checkZoomRange: false, zoomMargin: [16, 16, 16, 16] });
    map.events.add('click', (e) => {
      if (e.get('target') === map && selectedRef.current) selectRef.current(null);
    });
    mapRef.current = map;
    setMapReady(true);
    const box = boxRef.current;
    const ro = new ResizeObserver(() => {
      map.container.fitToViewport();
      map.setBounds(PROVINCE_BOUNDS, { checkZoomRange: false, zoomMargin: [16, 16, 16, 16] });
    });
    ro.observe(box);
    return () => {
      ro.disconnect();
      mapRef.current = null;
      objectsRef.current = [];
      setMapReady(false);
      setTimeout(() => {
        try {
          map.destroy();
        } catch {
          /* ignore */
        }
      }, 0);
    };
  }, [ready]);

  // 2. Bo'yash
  useEffect(() => {
    const map = mapRef.current;
    const ymaps = ymapsOf();
    if (!mapReady || !map || !ymaps) return;
    objectsRef.current.forEach((o) => map.geoObjects.remove(o));
    objectsRef.current = [];
    const add = (o: GeoObject) => {
      map.geoObjects.add(o);
      objectsRef.current.push(o);
    };

    if (province) {
      const rings = toYmaps(province.geometry.type, province.geometry.coordinates);
      const outer = rings.sort((x, y) => y[0].length - x[0].length)[0]?.[0] ?? [];
      add(
        new ymaps.Polygon(
          [OUTER_RING, outer],
          {},
          {
            fillColor: tokens.card,
            fillOpacity: 1,
            strokeColor: withAlpha(tokens.foreground, 0.35),
            strokeWidth: 1.5,
            interactive: false,
            zIndex: 1,
          },
        ),
      );
    }

    const maxDiff = Math.max(
      1,
      ...features.map((f) => {
        const v = values.get(normName(f.properties.name));
        return v ? Math.abs(v.a - v.b) : 0;
      }),
    );
    const sel = selected ? normName(selected) : null;

    for (const f of features) {
      const name = f.properties.name;
      const key = normName(name);
      const v = values.get(key) ?? { a: 0, b: 0 };
      const diff = v.a - v.b;
      const isSel = key === sel;
      const strength = 0.22 + 0.48 * (Math.abs(diff) / maxDiff);
      const fill = isSel
        ? withAlpha(tokens.primary, 0.78)
        : diff > 0
          ? withAlpha(tokens.danger, strength)
          : diff < 0
            ? withAlpha(tokens.success, strength)
            : withAlpha(tokens.foreground, sel ? 0.28 : 0.18);
      const base = {
        fillColor: fill,
        strokeColor: isSel ? tokens.primary : withAlpha('#ffffff', 0.85),
        strokeWidth: isSel ? 3 : 1.2,
        cursor: 'pointer',
        zIndex: isSel ? 4 : 2,
      };
      const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
      const poly = new ymaps.Polygon(
        toYmaps(f.geometry.type, f.geometry.coordinates),
        {
          hintContent: `<b>${escapeHtml(name)}</b><br/>${escapeHtml(entityLabel)}: 1-davr ${v.a} ta, 2-davr ${v.b} ta${diff ? ` (${sign}${Math.abs(diff)})` : ''}`,
        },
        base,
      );
      poly.events.add('mouseenter', () =>
        poly.options.set({ strokeWidth: 3, strokeColor: isSel ? tokens.primary : '#ffffff' }),
      );
      poly.events.add('mouseleave', () => poly.options.set(base));
      poly.events.add('click', () => selectRef.current(isSel ? null : name));
      add(poly);

      if (isSel && f.properties.center) {
        const layout = ymaps.templateLayoutFactory.createClass(
          `<div style="transform:translate(-50%,-50%);display:inline-flex;align-items:center;gap:6px;white-space:nowrap;padding:3px 10px;border-radius:999px;background:${tokens.primary};color:${tokens.primaryForeground};border:2px solid #fff;font:600 12px/18px Inter,system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25)">${escapeHtml(name)}</div>`,
        );
        add(
          new ymaps.Placemark(
            f.properties.center,
            {},
            { iconLayout: layout, interactive: false, zIndex: 10 },
          ),
        );
      }
    }
  }, [mapReady, features, province, values, selected, tokens, entityLabel]);

  return (
    <div className="relative h-full min-h-[300px] w-full overflow-hidden rounded-2xl">
      <div ref={boxRef} className="absolute inset-0" data-testid="comparison-map" />
      {!mapReady && !error && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Xarita yuklanmoqda…
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-xs text-muted-foreground">
          {error}
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 font-semibold text-foreground hover:bg-muted/70 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Qayta urinish
          </button>
        </div>
      )}
    </div>
  );
});
