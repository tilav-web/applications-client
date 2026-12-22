import { useQuery } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';

/**
 * Qashqadaryo viloyati xaritalari (Solishtirish, Taqdimot) uchun umumiy Yandex 2.1 yordamchilari:
 * minimal tiplar, viloyat chegarasi, GeoJSON → Yandex koordinata o'girish va GeoJSON yuklash.
 */

export type Coords = number[] | Coords[];
export interface DistrictFeature {
  properties: { name: string; center?: [number, number] };
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: Coords };
}
export interface ProvinceFeature {
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: Coords };
}

export interface GeoObject {
  events: { add: (e: string, h: (ev: { get: (k: string) => unknown }) => void) => void };
  options: { set: (o: Record<string, unknown>) => void };
}
export interface MapInstance {
  setBounds: (b: [[number, number], [number, number]], o?: Record<string, unknown>) => void;
  setType: (t: string) => void;
  events: GeoObject['events'];
  geoObjects: { add: (o: GeoObject) => void; remove: (o: GeoObject) => void };
  container: { fitToViewport: () => void };
  destroy: () => void;
}
export interface Ymaps {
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
export const ymapsOf = () => (window as unknown as { ymaps?: Ymaps }).ymaps;

export const PROVINCE_BOUNDS: [[number, number], [number, number]] = [
  [38.0075, 64.3777],
  [39.57, 67.6851],
];
/** Viloyatdan tashqarini yopuvchi katta to'rtburchak */
export const OUTER_RING: [number, number][] = [
  [34, 58],
  [34, 74],
  [44, 74],
  [44, 58],
  [34, 58],
];

const flip = (pt: number[]): [number, number] => [pt[1], pt[0]];
/** GeoJSON → Yandex: har bir poligon alohida (halqalar ro'yxati, [lat, lng]) */
export function toYmapsParts(type: 'Polygon' | 'MultiPolygon', c: Coords): [number, number][][][] {
  return type === 'Polygon'
    ? [(c as number[][][]).map((ring) => ring.map(flip))]
    : (c as number[][][][]).map((poly) => poly.map((ring) => ring.map(flip)));
}

/** Viloyatning tashqi halqasi (eng katta poligon) — niqob uchun */
export function provinceOuterRing(province: ProvinceFeature): [number, number][] {
  const parts = toYmapsParts(province.geometry.type, province.geometry.coordinates);
  return [...parts].sort((x, y) => y[0].length - x[0].length)[0]?.[0] ?? [];
}

/** Ikki HEX rangni aralashtirish (t=0 → a, t=1 → b); Yandex shaffof bo'lmagan toza rang oladi. */
export function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const [x, y] = [p(a), p(b)];
  return (
    '#' +
    x
      .map((v, k) =>
        Math.round(v + (y[k] - v) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

export const escapeHtml = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch,
  );

/** Tumanlar va viloyat chegarasi GeoJSON (statik fayllar, butun sessiya keshda) */
export function useQashqadaryoGeo() {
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
  return { districts, province };
}
