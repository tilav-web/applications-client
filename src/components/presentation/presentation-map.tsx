import { Loader2, RotateCcw } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';

import { normName } from '@/components/comparison/comparison-utils';
import { useYandexMaps } from '@/lib/geo/use-yandex-maps';
import {
  escapeHtml,
  type GeoObject,
  type MapInstance,
  OUTER_RING,
  PROVINCE_BOUNDS,
  provinceOuterRing,
  toYmapsParts,
  useQashqadaryoGeo,
  ymapsOf,
} from '@/lib/geo/ymaps-province';

import type { MapValue } from './presentation-scenes';
import { STAGE } from './presentation-stage';

/**
 * Taqdimot sahnasidagi Yandex xaritasi: faqat Qashqadaryo (atrofi qorong'i niqob bilan),
 * tumanlar sahna qiymatiga qarab yorishadi, qiymati borlarining ustida "Nishon 4" yorlig'i.
 * Xarita harakatsiz — sahna almashganda faqat bo'yoq va yorliqlar yangilanadi.
 */

export type StageMapType = 'yandex#satellite' | 'yandex#map';

interface Props {
  values: ReadonlyMap<string, MapValue>;
  highlight?: string | null;
  allowedDistrictNames?: readonly string[] | null;
  mapType: StageMapType;
  /** Sahna kaliti — yorliqlar qayta "o'sib" chiqishi uchun */
  sceneKey: string;
  /** Tuman ustiga bosilganda (bo'sh joyga — null) */
  onSelect?: (name: string | null) => void;
}

const MARGIN = [36, 36, 36, 36];
const shortName = (n: string) => n.replace(/\s+(t\.?|tumani)$/i, '');

export const PresentationMap = memo(function PresentationMap({
  values,
  highlight,
  allowedDistrictNames,
  mapType,
  sceneKey,
  onSelect,
}: Props) {
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const [retry, setRetry] = useState(0);
  const { ready, error } = useYandexMaps(retry);
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const objectsRef = useRef<GeoObject[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const initialTypeRef = useRef(mapType);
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
      {
        center: [38.79, 66.03],
        zoom: 8,
        controls: [],
        type: initialTypeRef.current,
        behaviors: [],
      },
      {
        suppressMapOpenBlock: true,
        yandexMapDisablePoiInteractivity: true,
        avoidFractionalZoom: false,
      },
    );
    const fit = () =>
      map.setBounds(PROVINCE_BOUNDS, {
        checkZoomRange: false,
        preciseZoom: true,
        zoomMargin: MARGIN,
      });
    fit();
    map.events.add('click', (e) => {
      if (e.get('target') === map) selectRef.current?.(null);
    });
    mapRef.current = map;
    setMapReady(true);
    const box = boxRef.current;
    const ro = new ResizeObserver(() => {
      map.container.fitToViewport();
      fit();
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

  // 2. Xarita turi
  useEffect(() => {
    if (mapReady) mapRef.current?.setType(mapType);
  }, [mapReady, mapType]);

  // 3. Bo'yash va yorliqlar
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
      const outer = provinceOuterRing(province);
      add(
        new ymaps.Polygon(
          [OUTER_RING, outer],
          {},
          {
            fillColor: STAGE.bg,
            fillOpacity: 0.78,
            strokeColor: STAGE.accentSoft,
            strokeOpacity: 0.9,
            strokeWidth: 2,
            interactive: false,
            zIndex: 1,
          },
        ),
      );
    }

    const max = Math.max(1, ...[...values.values()].map((v) => v.value));
    const hl = highlight ? normName(highlight) : null;
    let delay = 0;

    for (const f of features) {
      const name = f.properties.name;
      const key = normName(name);
      const v = values.get(key);
      const value = v?.value ?? 0;
      const isHl = key === hl;
      const ratio = value / max;
      for (const rings of toYmapsParts(f.geometry.type, f.geometry.coordinates)) {
        const poly = new ymaps.Polygon(
          rings,
          {},
          {
            fillColor: STAGE.accent,
            fillOpacity: isHl ? 0.62 : value > 0 ? 0.08 + 0.4 * ratio : 0.02,
            strokeColor: isHl ? '#ffffff' : STAGE.line,
            strokeOpacity: isHl ? 1 : 0.55,
            strokeWidth: isHl ? 2.5 : 1.1,
            interactive: true,
            cursor: 'pointer',
            zIndex: isHl ? 4 : 2,
          },
        );
        poly.events.add('click', () => selectRef.current?.(name));
        add(poly);
      }

      const center = f.properties.center;
      if (center && (value > 0 || isHl)) {
        const label = v?.label ?? '0';
        const layout = ymaps.templateLayoutFactory.createClass(
          `<div class="pres-pin${isHl ? ' pres-pin--hl' : ''}" style="animation-delay:${delay}ms">` +
            `<span>${escapeHtml(shortName(f.properties.name))}</span><b>${escapeHtml(label)}</b>` +
            `</div>`,
        );
        delay += 45;
        add(
          new ymaps.Placemark(
            center,
            {},
            { iconLayout: layout, interactive: false, zIndex: isHl ? 20 : 10 },
          ),
        );
      }
    }
    // sceneKey: bir xil qiymatli sahnalar orasida ham yorliqlar qayta chiqishi uchun
  }, [mapReady, features, province, values, highlight, sceneKey]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={boxRef} className="absolute inset-0" data-testid="presentation-map" />
      {!mapReady && !error && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="h-5 w-5 animate-spin" />
          Xarita yuklanmoqda…
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-white/70">
          {error}
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Qayta urinish
          </button>
        </div>
      )}
    </div>
  );
});
