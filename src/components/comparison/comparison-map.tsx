import { Loader2, RotateCcw } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';

import { useYandexMaps } from '@/lib/geo/use-yandex-maps';
import {
  escapeHtml,
  type GeoObject,
  type MapInstance,
  mixHex,
  OUTER_RING,
  PROVINCE_BOUNDS,
  provinceOuterRing,
  toYmapsParts,
  useQashqadaryoGeo,
  ymapsOf,
} from '@/lib/geo/ymaps-province';
import { useThemeTokens } from '@/lib/theme/tokens';

import { normName } from './comparison-utils';

/**
 * Solishtirish sahifasining markazidagi Yandex xaritasi.
 * Faqat viloyat ko'rinadi (atrofi sahifa foni bilan yopiladi), tumanlar 1-davr va 2-davr
 * farqiga qarab bo'yaladi: o'sgan — qizg'ish, kamaygan — yashil. Tuman bosilsa tanlanadi,
 * tanlangan tuman yana bosilsa yoki viloyatdan tashqariga bosilsa — butun viloyat.
 */

export interface MapDistrictValue {
  /** Bazadagi nomi (tanlanganda shu qaytariladi) */
  name: string;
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

  const { districts, province } = useQashqadaryoGeo();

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
      { center: [38.79, 66.03], zoom: 8, controls: [], type: 'yandex#map', behaviors: [] },
      {
        suppressMapOpenBlock: true,
        yandexMapDisablePoiInteractivity: true,
        avoidFractionalZoom: false,
      },
    );
    map.setBounds(PROVINCE_BOUNDS, {
      checkZoomRange: false,
      preciseZoom: true,
      zoomMargin: [44, 12, 12, 12],
    });
    map.events.add('click', (e) => {
      if (e.get('target') === map && selectedRef.current) selectRef.current(null);
    });
    mapRef.current = map;
    setMapReady(true);
    const box = boxRef.current;
    const ro = new ResizeObserver(() => {
      map.container.fitToViewport();
      map.setBounds(PROVINCE_BOUNDS, {
        checkZoomRange: false,
        preciseZoom: true,
        zoomMargin: [44, 12, 12, 12],
      });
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

    const surface = tokens.card;
    if (province) {
      const outer = provinceOuterRing(province);
      add(
        new ymaps.Polygon(
          [OUTER_RING, outer],
          {},
          {
            fillColor: surface,
            fillOpacity: 1,
            strokeWidth: 0,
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
    const neutral = mixHex(surface, tokens.foreground, 0.1);

    for (const f of features) {
      const name = f.properties.name;
      const key = normName(name);
      const v = values.get(key) ?? { name, a: 0, b: 0 };
      const diff = v.a - v.b;
      const isSel = key === sel;
      // O'zgarish kattaligiga qarab 18%–60% to'yinganlik; tanlangan tuman — asosiy rang
      const t = 0.18 + 0.42 * (Math.abs(diff) / maxDiff);
      const fill = isSel
        ? tokens.primary
        : diff > 0
          ? mixHex(surface, tokens.danger, t)
          : diff < 0
            ? mixHex(surface, tokens.success, t)
            : neutral;
      const base = {
        fillColor: fill,
        fillOpacity: sel && !isSel ? 0.55 : 1,
        strokeColor: surface,
        strokeWidth: 1.5,
        cursor: 'pointer',
        zIndex: isSel ? 4 : 2,
      };
      const sign = diff > 0 ? '+' : '−';
      for (const rings of toYmapsParts(f.geometry.type, f.geometry.coordinates)) {
        const poly = new ymaps.Polygon(
          rings,
          {
            hintContent: `<b>${escapeHtml(name)}</b><br/>${escapeHtml(entityLabel)}: ${v.a} ta (1-davr) · ${v.b} ta (2-davr)${diff ? ` · ${sign}${Math.abs(diff)}` : ''}`,
          },
          base,
        );
        poly.events.add('mouseenter', () =>
          poly.options.set({
            fillOpacity: 1,
            strokeColor: tokens.foreground,
            strokeWidth: 2,
            zIndex: 5,
          }),
        );
        poly.events.add('mouseleave', () => poly.options.set(base));
        poly.events.add('click', () => selectRef.current(isSel ? null : v.name));
        add(poly);
      }

      if (isSel && f.properties.center) {
        const layout = ymaps.templateLayoutFactory.createClass(
          `<div style="transform:translate(-50%,-50%);display:inline-block;white-space:nowrap;padding:4px 10px;border-radius:8px;background:${tokens.popover};color:${tokens.foreground};font:600 12px/16px Inter,system-ui,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.18)">${escapeHtml(name)}</div>`,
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
    <div className="relative h-full min-h-[300px] w-full overflow-hidden">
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
