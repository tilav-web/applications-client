import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Focus,
  GitBranch,
  Magnet,
  Minus,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { MapCanvasSkeleton } from '@/components/ui/page-skeletons';
import type { NeighborhoodBoundaryItem } from '@/lib/api/references';
import {
  computePolygonAreaKm2,
  computeVisualInteriorCenter,
  findOverlappingNeighbors,
  type GeoJsonPolygon,
  geoJsonToYmapsRing,
  hasSelfIntersection,
  type LatLon,
  ringBounds,
  simplifyRingDouglasPeucker,
  snapPointToTargets,
  type SnapResult,
  type SnapTargetRing,
  traceSharedBorderSegment,
  ymapsRingToGeoJson,
} from '@/lib/geo/polygon-geometry.util';

const DEFAULT_CENTER: LatLon = [38.86, 65.79];
const DEFAULT_ZOOM = 12;
const YANDEX_API_KEY = (import.meta.env.VITE_YANDEX_MAPS_API_KEY as string | undefined) || '';

const NEIGHBOR_PALETTE = [
  { fill: '#3b82f630', stroke: '#2563eb' },
  { fill: '#10b98130', stroke: '#059669' },
  { fill: '#8b5cf630', stroke: '#7c3aed' },
  { fill: '#06b6d430', stroke: '#0891b2' },
  { fill: '#ec489930', stroke: '#db2777' },
  { fill: '#14b8a630', stroke: '#0d9488' },
];

interface YMapsEvent {
  get: (key: string) => unknown;
  preventDefault: () => void;
}

interface YMapsEventsManager {
  add: (event: string, handler: (e: YMapsEvent) => void) => void;
}

interface YMapsGeoObject {
  events: YMapsEventsManager;
  geometry: {
    getCoordinates: () => LatLon;
  };
}

interface YMapsMapInstance {
  setBounds: (bounds: [LatLon, LatLon], options?: Record<string, unknown>) => void;
  setCenter: (center: LatLon, zoom?: number, options?: Record<string, unknown>) => void;
  getZoom: () => number;
  setZoom: (zoom: number, options?: Record<string, unknown>) => void;
  setType: (type: 'yandex#map' | 'yandex#satellite' | 'yandex#hybrid') => void;
  behaviors: {
    enable: (behavior: string) => void;
    disable: (behavior: string) => void;
  };
  events: YMapsEventsManager;
  geoObjects: {
    add: (obj: YMapsGeoObject) => void;
    remove: (obj: YMapsGeoObject) => void;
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
    geometry: LatLon[][],
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => YMapsGeoObject;
  Polyline: new (
    geometry: LatLon[],
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => YMapsGeoObject;
  Placemark: new (
    geometry: LatLon,
    properties?: Record<string, unknown>,
    options?: Record<string, unknown>,
  ) => YMapsGeoObject;
  templateLayoutFactory: {
    createClass: (template: string) => unknown;
  };
}

function getYMaps(): YMapsNamespace | undefined {
  return (window as unknown as { ymaps?: YMapsNamespace }).ymaps;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface MahallaPolygonEditorMapProps {
  districtName: string;
  districtOuterRing: LatLon[];
  neighborhoods: NeighborhoodBoundaryItem[];
  selectedNeighborhood: NeighborhoodBoundaryItem | null;
  onSelectNeighborhood: (id: string) => void;
  onSaveBoundary: (
    neighborhoodId: string,
    geojson: GeoJsonPolygon,
    updateCenter: boolean,
  ) => Promise<void>;
  onDeleteBoundary: (neighborhoodId: string) => Promise<void>;
  isSaving: boolean;
}

export function MahallaPolygonEditorMap({
  districtName,
  districtOuterRing,
  neighborhoods,
  selectedNeighborhood,
  onSelectNeighborhood,
  onSaveBoundary,
  onDeleteBoundary,
  isSaving,
}: MahallaPolygonEditorMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<YMapsMapInstance | null>(null);
  const districtLayerRef = useRef<YMapsGeoObject[]>([]);
  const neighborLayerRef = useRef<YMapsGeoObject[]>([]);
  const activeLayerRef = useRef<YMapsGeoObject[]>([]);

  const [isYmapsReady, setIsYmapsReady] = useState(false);
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);
  const [mapType, setMapType] = useState<'yandex#hybrid' | 'yandex#map' | 'yandex#satellite'>(
    'yandex#hybrid',
  );
  const [showNeighbors, setShowNeighbors] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [autoTraceEnabled, setAutoTraceEnabled] = useState(true);
  const [updateCenterOnSave, setUpdateCenterOnSave] = useState(true);

  // Tahrirlanayotgan poligon holati (history bilan Undo/Redo)
  const [selectedIdTracker, setSelectedIdTracker] = useState<string | null>(
    selectedNeighborhood?.id ?? null,
  );
  const [draftRing, setDraftRing] = useState<LatLon[]>(() =>
    geoJsonToYmapsRing(selectedNeighborhood?.boundary_geojson),
  );
  const [history, setHistory] = useState<LatLon[][]>([]);
  const [future, setFuture] = useState<LatLon[][]>([]);
  const [isDrawingMode, setIsDrawingMode] = useState<boolean>(
    () =>
      Boolean(selectedNeighborhood) &&
      geoJsonToYmapsRing(selectedNeighborhood?.boundary_geojson).length < 3,
  );
  const [snapFeedback, setSnapFeedback] = useState<string | null>(null);
  const [lastSnap, setLastSnap] = useState<SnapResult | null>(null);
  const [confirmOverlapSave, setConfirmOverlapSave] = useState(false);

  // Tanlangan mahalla almashganda draft holatini sinxronlash (render-time sync, useEffect setState emas)
  const currentSelId = selectedNeighborhood?.id ?? null;
  if (currentSelId !== selectedIdTracker) {
    setSelectedIdTracker(currentSelId);
    const initialRing = geoJsonToYmapsRing(selectedNeighborhood?.boundary_geojson);
    setDraftRing(initialRing);
    setHistory([]);
    setFuture([]);
    setIsDrawingMode(Boolean(selectedNeighborhood) && initialRing.length < 3);
    setLastSnap(null);
    setSnapFeedback(null);
    setConfirmOverlapSave(false);
  }

  // Qo'shni mahallalar poligonlari (joriy tanlangan mahalladan tashqari)
  const neighborRings = useMemo<SnapTargetRing[]>(() => {
    const out: SnapTargetRing[] = [];
    for (const n of neighborhoods) {
      if (n.id === selectedNeighborhood?.id) continue;
      const ring = geoJsonToYmapsRing(n.boundary_geojson);
      if (ring.length >= 3) {
        out.push({ id: n.id, name: n.name, ring });
      }
    }
    return out;
  }, [neighborhoods, selectedNeighborhood?.id]);

  // Magnit tortishish maqsadlari: qo'shni mahallalar + tuman tashqi chegarasi
  const snapTargets = useMemo<SnapTargetRing[]>(() => {
    const list = [...neighborRings];
    if (districtOuterRing.length >= 3) {
      list.push({
        id: '__district_border__',
        name: `${districtName} chegarasi`,
        ring: districtOuterRing,
      });
    }
    return list;
  }, [neighborRings, districtOuterRing, districtName]);

  // Jonli geometrik tahlil (useMemo — nol effekt)
  const areaKm2 = useMemo(() => computePolygonAreaKm2(draftRing), [draftRing]);
  const areaHectares = useMemo(() => Math.round(areaKm2 * 100 * 10) / 10, [areaKm2]);
  const selfIntersects = useMemo(() => hasSelfIntersection(draftRing), [draftRing]);
  const overlapConflicts = useMemo(
    () => findOverlappingNeighbors(draftRing, neighborRings),
    [draftRing, neighborRings],
  );
  const overlapIdSet = useMemo(
    () => new Set(overlapConflicts.map((c) => c.id)),
    [overlapConflicts],
  );
  const visualCenter = useMemo(() => computeVisualInteriorCenter(draftRing), [draftRing]);

  const savedRing = useMemo(
    () => geoJsonToYmapsRing(selectedNeighborhood?.boundary_geojson),
    [selectedNeighborhood?.boundary_geojson],
  );
  const hasUnsavedChanges = useMemo(() => {
    if (!selectedNeighborhood) return false;
    if (draftRing.length !== savedRing.length) return true;
    for (let i = 0; i < draftRing.length; i++) {
      if (
        Math.abs(draftRing[i][0] - savedRing[i][0]) > 1e-6 ||
        Math.abs(draftRing[i][1] - savedRing[i][1]) > 1e-6
      ) {
        return true;
      }
    }
    return false;
  }, [draftRing, savedRing, selectedNeighborhood]);

  const pushDraftRing = useCallback((nextRing: LatLon[]) => {
    setDraftRing((prev) => {
      setHistory((h) => [...h.slice(-39), prev]);
      setFuture([]);
      return nextRing;
    });
    setConfirmOverlapSave(false);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setDraftRing((curr) => {
        setFuture((f) => [curr, ...f.slice(0, 39)]);
        return previous;
      });
      setLastSnap(null);
      setConfirmOverlapSave(false);
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setDraftRing((curr) => {
        setHistory((h) => [...h.slice(-39), curr]);
        return next;
      });
      setLastSnap(null);
      setConfirmOverlapSave(false);
      return f.slice(1);
    });
  }, []);

  // Klaviatura qisqa tugmalari (Ctrl+Z, Ctrl+Y, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape' && isDrawingMode) {
        setIsDrawingMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleUndo, isDrawingMode]);

  // Reflar — Yandex Maps event handlerlari ichida eng oxirgi qiymatlarni o'qish uchun
  const stateRef = useRef({
    isDrawingMode,
    snapEnabled,
    autoTraceEnabled,
    snapTargets,
    draftRing,
    lastSnap,
    selectedNeighborhood,
  });
  useEffect(() => {
    stateRef.current = {
      isDrawingMode,
      snapEnabled,
      autoTraceEnabled,
      snapTargets,
      draftRing,
      lastSnap,
      selectedNeighborhood,
    };
  }, [
    isDrawingMode,
    snapEnabled,
    autoTraceEnabled,
    snapTargets,
    draftRing,
    lastSnap,
    selectedNeighborhood,
  ]);

  const snapFeedbackTimerRef = useRef<number | null>(null);
  const flashSnapFeedback = useCallback((msg: string) => {
    setSnapFeedback(msg);
    if (snapFeedbackTimerRef.current !== null) {
      window.clearTimeout(snapFeedbackTimerRef.current);
    }
    snapFeedbackTimerRef.current = window.setTimeout(() => {
      setSnapFeedback(null);
      snapFeedbackTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (snapFeedbackTimerRef.current !== null) {
        window.clearTimeout(snapFeedbackTimerRef.current);
      }
    };
  }, []);

  // 1. Yandex Maps SDK yuklash
  useEffect(() => {
    let mounted = true;
    const markReady = () => {
      const ymaps = getYMaps();
      if (ymaps) {
        ymaps.ready(() => {
          if (mounted) setIsYmapsReady(true);
        });
      }
    };

    if (getYMaps()) {
      markReady();
      return () => {
        mounted = false;
      };
    }

    const scriptId = 'yandex-maps-script-tag';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (script && script.dataset.failed === 'true') {
      script.remove();
      script = null;
    }

    const onLoad = () => {
      if (mounted) setMapLoadError(null);
      markReady();
    };
    const onError = () => {
      if (script) script.dataset.failed = 'true';
      if (mounted) {
        setMapLoadError('Yandex Maps yuklanmadi. Tarmoq ulanishini tekshiring.');
      }
    };

    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      const keyParam = YANDEX_API_KEY ? `apikey=${encodeURIComponent(YANDEX_API_KEY)}&` : '';
      script.src = `https://api-maps.yandex.ru/2.1/?${keyParam}lang=uz_UZ`;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);

    return () => {
      mounted = false;
      script?.removeEventListener('load', onLoad);
      script?.removeEventListener('error', onError);
    };
  }, []);

  // 2. Xaritani 1 marta yaratish (AGENTS.md 2.B.5)
  useEffect(() => {
    if (!isYmapsReady || !mapContainerRef.current || mapInstanceRef.current) return;
    const ymaps = getYMaps();
    if (!ymaps) return;

    const map = new ymaps.Map(
      mapContainerRef.current,
      {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        type: 'yandex#hybrid',
        controls: [],
      },
      {
        suppressMapOpenBlock: true,
        yandexMapDisablePoiInteractivity: true,
      },
    );

    map.behaviors.enable('scrollZoom');
    map.behaviors.enable('drag');
    map.behaviors.enable('multiTouch');
    map.behaviors.disable('dblClickZoom');

    // Chizish rejimida xaritaga bosilganda yangi tugun qo'shish (Magnit + Auto-Trace bilan)
    map.events.add('click', (e) => {
      const st = stateRef.current;
      if (!st.isDrawingMode || !st.selectedNeighborhood) return;

      const rawCoords = e.get('coords') as LatLon | undefined;
      if (!rawCoords || rawCoords.length < 2) return;

      const zoom = map.getZoom();
      const snap: SnapResult = st.snapEnabled
        ? snapPointToTargets(rawCoords, st.snapTargets, zoom)
        : { snapped: false, kind: 'none', point: rawCoords };

      let extraTraced: LatLon[] = [];
      if (st.snapEnabled && st.autoTraceEnabled && st.lastSnap && snap.snapped) {
        extraTraced = traceSharedBorderSegment(st.lastSnap, snap, st.snapTargets);
      }

      const nextRing = [...st.draftRing, ...extraTraced, snap.point];
      pushDraftRing(nextRing);
      setLastSnap(snap.snapped ? snap : null);

      if (extraTraced.length > 0 && snap.targetName) {
        flashSnapFeedback(
          `Chegara tutashdi: «${snap.targetName}» bo‘ylab +${extraTraced.length} ta nuqta qo‘shildi`,
        );
      } else if (snap.snapped && snap.targetName) {
        flashSnapFeedback(
          `Magnit: «${snap.targetName}» ${snap.kind === 'vertex' ? 'tuguniga' : 'chizig‘iga'} tutashdi`,
        );
      }
    });

    mapInstanceRef.current = map;

    return () => {
      const toDestroy = mapInstanceRef.current;
      mapInstanceRef.current = null;
      districtLayerRef.current = [];
      neighborLayerRef.current = [];
      activeLayerRef.current = [];
      if (toDestroy) {
        setTimeout(() => {
          try {
            toDestroy.destroy();
          } catch {
            // ignore
          }
        }, 0);
      }
    };
  }, [flashSnapFeedback, isYmapsReady, pushDraftRing]);

  // Xarita turini yangilash
  useEffect(() => {
    mapInstanceRef.current?.setType(mapType);
  }, [mapType]);

  // 3. Tuman tashqi chegarasini chizish va fokuslash
  useEffect(() => {
    const map = mapInstanceRef.current;
    const ymaps = getYMaps();
    if (!map || !ymaps) return;

    districtLayerRef.current.forEach((obj) => map.geoObjects.remove(obj));
    districtLayerRef.current = [];

    if (districtOuterRing.length >= 3) {
      const poly = new ymaps.Polygon(
        [[...districtOuterRing, districtOuterRing[0]]],
        { hintContent: `${districtName} chegarasi` },
        {
          fillColor: '#0ea5e908',
          strokeColor: '#0284c7',
          strokeWidth: 2.5,
          strokeStyle: 'dash',
          interactivityModel: 'default#transparent',
        },
      );
      map.geoObjects.add(poly);
      districtLayerRef.current.push(poly);

      const b = ringBounds(districtOuterRing);
      if (b) {
        map.setBounds(b, { checkZoomRange: true, zoomMargin: 32, duration: 400 });
      }
    }
  }, [districtName, districtOuterRing, isYmapsReady]);

  // Tanlangan mahallaga silliq uchib borish
  const focusSelectedNeighborhood = useCallback(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedNeighborhood) return;
    const ring = draftRing.length >= 3 ? draftRing : savedRing;
    if (ring.length >= 3) {
      const b = ringBounds(ring);
      if (b) {
        map.setBounds(b, { checkZoomRange: true, zoomMargin: 70, duration: 400 });
        return;
      }
    }
    if (selectedNeighborhood.latitude && selectedNeighborhood.longitude) {
      map.setCenter([selectedNeighborhood.latitude, selectedNeighborhood.longitude], 15, {
        duration: 400,
      });
    } else if (districtOuterRing.length >= 3) {
      const b = ringBounds(districtOuterRing);
      if (b) map.setBounds(b, { checkZoomRange: true, zoomMargin: 40, duration: 400 });
    }
  }, [districtOuterRing, draftRing, savedRing, selectedNeighborhood]);

  useEffect(() => {
    focusSelectedNeighborhood();
    // Faqat mahalla ID o'zgarganda fokuslanamiz (tahrirlash paytida har nuqtada zoom qotmasin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNeighborhood?.id, isYmapsReady]);

  // 4. Qo'shni chizilgan mahallalar qatlami
  useEffect(() => {
    const map = mapInstanceRef.current;
    const ymaps = getYMaps();
    if (!map || !ymaps) return;

    neighborLayerRef.current.forEach((obj) => map.geoObjects.remove(obj));
    neighborLayerRef.current = [];

    if (!showNeighbors) return;

    neighborRings.forEach((neighbor, idx) => {
      const isOverlapping = overlapIdSet.has(neighbor.id);
      const pal = NEIGHBOR_PALETTE[idx % NEIGHBOR_PALETTE.length];
      const poly = new ymaps.Polygon(
        [[...neighbor.ring, neighbor.ring[0]]],
        {
          hintContent: isOverlapping
            ? `<b>${escapeHtml(neighbor.name)}</b><br/><span style="color:#ef4444">Kesishish aniqlandi!</span>`
            : `<b>${escapeHtml(neighbor.name)}</b> (chizilgan qo‘shni)`,
        },
        {
          fillColor: isOverlapping ? '#ef444440' : pal.fill,
          strokeColor: isOverlapping ? '#dc2626' : pal.stroke,
          strokeWidth: isOverlapping ? 3 : 1.75,
          strokeStyle: isOverlapping ? 'shortdash' : 'solid',
          interactivityModel: isDrawingMode ? 'default#transparent' : 'default#geoObject',
        },
      );

      if (!isDrawingMode) {
        poly.events.add('click', () => {
          onSelectNeighborhood(neighbor.id);
        });
      }

      map.geoObjects.add(poly);
      neighborLayerRef.current.push(poly);

      // Qo'shni mahalla nomi labeli
      const center = computeVisualInteriorCenter(neighbor.ring);
      if (center) {
        const LabelLayout = ymaps.templateLayoutFactory.createClass(`
          <div style="
            transform: translate(-50%, -50%);
            background: ${isOverlapping ? 'rgba(220, 38, 38, 0.92)' : 'rgba(15, 23, 42, 0.78)'};
            color: #f8fafc;
            padding: 2px 7px;
            border-radius: 9999px;
            font-size: 10px;
            font-weight: 600;
            white-space: nowrap;
            pointer-events: none;
            border: 1px solid rgba(255,255,255,0.25);
          ">${escapeHtml(neighbor.name)}</div>
        `);
        const label = new ymaps.Placemark(
          center,
          {},
          { iconLayout: LabelLayout, interactive: false, hasBalloon: false },
        );
        map.geoObjects.add(label);
        neighborLayerRef.current.push(label);
      }
    });
  }, [
    isDrawingMode,
    isYmapsReady,
    neighborRings,
    onSelectNeighborhood,
    overlapIdSet,
    showNeighbors,
  ]);

  // 5. Faol chizilayotgan/tahrirlanayotgan mahalla poligoni + draggable tugunlar + midpoint "+" nuqtalar
  useEffect(() => {
    const map = mapInstanceRef.current;
    const ymaps = getYMaps();
    if (!map || !ymaps) return;

    activeLayerRef.current.forEach((obj) => map.geoObjects.remove(obj));
    activeLayerRef.current = [];

    if (!selectedNeighborhood) return;

    // Eski pin (hali poligon chizilmagan bo'lsa yo'nalish sifatida)
    if (draftRing.length < 3 && selectedNeighborhood.latitude && selectedNeighborhood.longitude) {
      const RefPinLayout = ymaps.templateLayoutFactory.createClass(`
        <div style="transform: translate(-50%, -100%); pointer-events: none; text-align: center;">
          <div style="background:#ef4444;color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:9999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.4);">
            ${escapeHtml(selectedNeighborhood.name)}
          </div>
          <div style="width:10px;height:10px;border-radius:50%;background:#ef4444;border:2px solid #fff;margin:2px auto 0;"></div>
        </div>
      `);
      const refPin = new ymaps.Placemark(
        [selectedNeighborhood.latitude, selectedNeighborhood.longitude],
        {},
        { iconLayout: RefPinLayout, interactive: false },
      );
      map.geoObjects.add(refPin);
      activeLayerRef.current.push(refPin);
    }

    // Asosiy chizilayotgan poligon yoki polyline
    if (draftRing.length >= 3) {
      const strokeColor = selfIntersects
        ? '#dc2626'
        : overlapConflicts.length > 0
          ? '#ea580c'
          : '#2563eb';
      const fillColor = selfIntersects
        ? '#ef444435'
        : overlapConflicts.length > 0
          ? '#f9731630'
          : '#3b82f638';

      const activePoly = new ymaps.Polygon(
        [[...draftRing, draftRing[0]]],
        {},
        {
          fillColor,
          strokeColor,
          strokeWidth: 3,
          interactivityModel: 'default#transparent',
        },
      );
      map.geoObjects.add(activePoly);
      activeLayerRef.current.push(activePoly);

      // Hisoblangan ichki markaz (pin joylashuvi)
      if (visualCenter) {
        const CenterLayout = ymaps.templateLayoutFactory.createClass(`
          <div style="
            transform: translate(-50%, -50%);
            background: rgba(37, 99, 235, 0.95);
            color: #ffffff;
            padding: 2px 8px;
            border-radius: 9999px;
            font-size: 10px;
            font-weight: 700;
            white-space: nowrap;
            border: 1.5px solid #ffffff;
            box-shadow: 0 2px 8px rgba(0,0,0,0.4);
            pointer-events: none;
          ">${escapeHtml(selectedNeighborhood.name)}</div>
        `);
        const centerPin = new ymaps.Placemark(
          visualCenter,
          {},
          { iconLayout: CenterLayout, interactive: false },
        );
        map.geoObjects.add(centerPin);
        activeLayerRef.current.push(centerPin);
      }
    } else if (draftRing.length === 2) {
      const line = new ymaps.Polyline(
        draftRing,
        {},
        { strokeColor: '#2563eb', strokeWidth: 3, strokeStyle: 'shortdash' },
      );
      map.geoObjects.add(line);
      activeLayerRef.current.push(line);
    }

    // Har bir tugun uchun draggable marker (o'ng tugma bilan o'chirish)
    const VertexLayout = ymaps.templateLayoutFactory.createClass(`
      <div style="
        transform: translate(-50%, -50%);
        width: 13px;
        height: 13px;
        border-radius: 50%;
        background: #ffffff;
        border: 3px solid #2563eb;
        box-shadow: 0 1px 4px rgba(0,0,0,0.5);
        cursor: grab;
      "></div>
    `);
    const FirstVertexLayout = ymaps.templateLayoutFactory.createClass(`
      <div style="
        transform: translate(-50%, -50%);
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: #10b981;
        border: 3px solid #ffffff;
        box-shadow: 0 2px 6px rgba(0,0,0,0.55);
        cursor: pointer;
      " title="1-tugun (bosib chizishni yakunlash mumkin)"></div>
    `);

    draftRing.forEach((pt, idx) => {
      const marker = new ymaps.Placemark(
        pt,
        {
          hintContent:
            idx === 0 && isDrawingMode && draftRing.length >= 3
              ? 'Chizishni yakunlash uchun bosing • O‘ng tugma: o‘chirish'
              : `Tugun #${idx + 1} — surib o‘zgartiring • O‘ng tugma: o‘chirish`,
        },
        {
          iconLayout: idx === 0 ? FirstVertexLayout : VertexLayout,
          iconPane: 'overlaps',
          draggable: true,
          hasBalloon: false,
        },
      );

      // 1-tugunga bosilganda chizish rejimini yakunlash
      if (idx === 0 && isDrawingMode && draftRing.length >= 3) {
        marker.events.add('click', () => {
          setIsDrawingMode(false);
        });
      }

      // Tugunni surib qo'yib yuborganda magnit bilan joylashtirish
      marker.events.add('dragend', () => {
        const raw = marker.geometry.getCoordinates();
        const zoom = map.getZoom();
        const snap = stateRef.current.snapEnabled
          ? snapPointToTargets(raw, stateRef.current.snapTargets, zoom)
          : { snapped: false, kind: 'none' as const, point: raw };

        const updated = stateRef.current.draftRing.map((p, i) => (i === idx ? snap.point : p));
        pushDraftRing(updated);
        if (snap.snapped && snap.targetName) {
          flashSnapFeedback(`Magnit: «${snap.targetName}» chegarasiga tutashdi`);
        }
      });

      // O'ng tugma bilan tugunni o'chirish
      marker.events.add('contextmenu', (e) => {
        e.preventDefault();
        const next = stateRef.current.draftRing.filter((_, i) => i !== idx);
        pushDraftRing(next);
      });

      map.geoObjects.add(marker);
      activeLayerRef.current.push(marker);
    });

    // Tahrirlash rejimida har qirra o'rtasida "+" tugun qo'shish nuqtasi
    if (draftRing.length >= 3 && draftRing.length <= 150) {
      const MidpointLayout = ymaps.templateLayoutFactory.createClass(`
        <div style="
          transform: translate(-50%, -50%);
          width: 11px;
          height: 11px;
          border-radius: 50%;
          background: rgba(37, 99, 235, 0.72);
          border: 1.5px solid #ffffff;
          cursor: pointer;
          opacity: 0.8;
        "></div>
      `);

      for (let i = 0; i < draftRing.length; i++) {
        const a = draftRing[i];
        const b = draftRing[(i + 1) % draftRing.length];
        const mid: LatLon = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

        const midPin = new ymaps.Placemark(
          mid,
          { hintContent: 'Yangi tugun qo‘shish uchun bosing' },
          { iconLayout: MidpointLayout, iconPane: 'overlaps', hasBalloon: false },
        );
        midPin.events.add('click', () => {
          const curr = stateRef.current.draftRing;
          const next = [...curr.slice(0, i + 1), mid, ...curr.slice(i + 1)];
          pushDraftRing(next);
        });
        map.geoObjects.add(midPin);
        activeLayerRef.current.push(midPin);
      }
    }
  }, [
    draftRing,
    flashSnapFeedback,
    isDrawingMode,
    isYmapsReady,
    overlapConflicts.length,
    pushDraftRing,
    selectedNeighborhood,
    selfIntersects,
    visualCenter,
  ]);

  const handleSimplify = () => {
    if (draftRing.length <= 4) return;
    const simplified = simplifyRingDouglasPeucker(draftRing, 6);
    if (simplified.length < draftRing.length) {
      pushDraftRing(simplified);
      flashSnapFeedback(`Tekislandi: ${draftRing.length} → ${simplified.length} ta nuqta`);
    } else {
      flashSnapFeedback('Poligon allaqachon optimal holatda');
    }
  };

  const handleSave = async () => {
    if (!selectedNeighborhood || draftRing.length < 3 || selfIntersects) return;
    if (overlapConflicts.length > 0 && !confirmOverlapSave) {
      setConfirmOverlapSave(true);
      return;
    }
    const geojson = ymapsRingToGeoJson(draftRing);
    if (!geojson) return;
    await onSaveBoundary(selectedNeighborhood.id, geojson, updateCenterOnSave);
    setIsDrawingMode(false);
    setConfirmOverlapSave(false);
  };

  const handleClearDraft = () => {
    pushDraftRing([]);
    setIsDrawingMode(true);
    setLastSnap(null);
  };

  return (
    <div className="relative flex flex-col h-full min-h-[540px] rounded-xl border border-border bg-card overflow-hidden">
      {/* YUQORI ASBOBLAR PANELI */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-border bg-muted/30">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={isDrawingMode ? 'default' : 'outline'}
            disabled={!selectedNeighborhood}
            onClick={() => setIsDrawingMode((p) => !p)}
            className="h-8 text-xs gap-1.5 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
            {isDrawingMode ? 'Chizish faol (bosib qo‘ying)' : 'Chizish / Nuqta qo‘shish'}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={snapEnabled ? 'secondary' : 'outline'}
            onClick={() => setSnapEnabled((p) => !p)}
            className={`h-8 text-xs gap-1.5 cursor-pointer ${
              snapEnabled
                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/40'
                : ''
            }`}
            title="Qo‘shni mahalla va tuman chegarasiga magnit tortishish"
          >
            <Magnet className="h-3.5 w-3.5" />
            Magnit: {snapEnabled ? 'Yoniq' : 'O‘chiq'}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={autoTraceEnabled && snapEnabled ? 'secondary' : 'outline'}
            disabled={!snapEnabled}
            onClick={() => setAutoTraceEnabled((p) => !p)}
            className={`h-8 text-xs gap-1.5 cursor-pointer ${
              autoTraceEnabled && snapEnabled
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                : ''
            }`}
            title="2 ta nuqta bitta qo‘shni chegaraga tutashsa oraliq egri nuqtalarni avtomatik nusxalash"
          >
            <GitBranch className="h-3.5 w-3.5" />
            Chegara nusxalash
          </Button>

          <div className="h-5 w-px bg-border mx-0.5 hidden sm:block" />

          <Button
            type="button"
            size="icon"
            variant="outline"
            disabled={history.length === 0}
            onClick={handleUndo}
            className="h-8 w-8 cursor-pointer"
            title="Ortga qaytarish (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            disabled={future.length === 0}
            onClick={handleRedo}
            className="h-8 w-8 cursor-pointer"
            title="Oldinga (Ctrl+Y)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={draftRing.length <= 4}
            onClick={handleSimplify}
            className="h-8 text-xs gap-1 cursor-pointer"
            title="Ortiqcha zich nuqtalarni soddalashtirish"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Tekislash
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={draftRing.length === 0}
            onClick={handleClearDraft}
            className="h-8 text-xs gap-1 text-muted-foreground hover:text-destructive cursor-pointer"
            title="Chizmani qaytadan boshlash"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Qayta chizish
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedNeighborhood?.boundary_geojson && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={() => void onDeleteBoundary(selectedNeighborhood.id)}
              className="h-8 text-xs gap-1 text-rose-600 hover:bg-rose-500/10 border-rose-500/30 cursor-pointer"
              title="Bazadagi saqlangan chegarani o‘chirish"
            >
              <Trash2 className="h-3.5 w-3.5" />
              O‘chirish
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            disabled={!selectedNeighborhood || draftRing.length < 3 || selfIntersects || isSaving}
            onClick={() => void handleSave()}
            className={`h-8 text-xs gap-1.5 font-semibold cursor-pointer ${
              confirmOverlapSave
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            {isSaving
              ? 'Saqlanmoqda...'
              : confirmOverlapSave
                ? 'Kesishma bilan baribir saqlash'
                : 'Chegarani saqlash'}
          </Button>
        </div>
      </div>

      {/* XARITA KONTENERI */}
      <div className="relative flex-1 min-h-[440px]">
        {!isYmapsReady && !mapLoadError && (
          <div className="absolute inset-0 z-10">
            <MapCanvasSkeleton />
          </div>
        )}
        {mapLoadError && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/90 p-6 text-center">
            <div className="space-y-2 max-w-sm">
              <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
              <p className="text-sm font-medium">{mapLoadError}</p>
            </div>
          </div>
        )}

        <div
          ref={mapContainerRef}
          className={`w-full h-full ${isDrawingMode && selectedNeighborhood ? 'cursor-crosshair' : ''}`}
        />

        {/* O'NG TEPA: Xarita turi + Qo'shnilar toggle + Zoom */}
        <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-border bg-card/95 shadow-md overflow-hidden text-[11px] font-semibold">
            {(
              [
                ['yandex#hybrid', 'Gibrid'],
                ['yandex#map', 'Sxema'],
                ['yandex#satellite', 'Sputnik'],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setMapType(t)}
                className={`px-2.5 py-1.5 transition-colors cursor-pointer ${
                  mapType === t
                    ? 'bg-primary text-primary-foreground'
                    : 'text-foreground hover:bg-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setShowNeighbors((p) => !p)}
            className="h-8 px-2.5 text-[11px] gap-1 bg-card/95 shadow-md cursor-pointer"
            title="Qo‘shni chizilgan mahallalarni ko‘rsatish yoki yashirish"
          >
            {showNeighbors ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Qo‘shnilar ({neighborRings.length})
          </Button>

          <Button
            type="button"
            size="icon"
            variant="outline"
            onClick={focusSelectedNeighborhood}
            disabled={!selectedNeighborhood}
            className="h-8 w-8 bg-card/95 shadow-md cursor-pointer"
            title="Tanlangan mahallaga fokuslash"
          >
            <Focus className="h-3.5 w-3.5" />
          </Button>

          <div className="inline-flex rounded-lg border border-border bg-card/95 shadow-md overflow-hidden">
            <button
              type="button"
              onClick={() => {
                const m = mapInstanceRef.current;
                if (m) m.setZoom(Math.min(m.getZoom() + 1, 19), { duration: 150 });
              }}
              className="h-8 w-8 flex items-center justify-center hover:bg-muted cursor-pointer"
              title="Yaqinlashtirish"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                const m = mapInstanceRef.current;
                if (m) m.setZoom(Math.max(m.getZoom() - 1, 8), { duration: 150 });
              }}
              className="h-8 w-8 flex items-center justify-center border-l border-border hover:bg-muted cursor-pointer"
              title="Uzoqlashtirish"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* MAGNIT TUTASHISH XABARNOMASI */}
        {snapFeedback && (
          <div className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-lg bg-sky-950/90 text-sky-100 border border-sky-400/50 px-3 py-1.5 text-xs font-medium shadow-lg animate-in fade-in">
            <Magnet className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            <span>{snapFeedback}</span>
          </div>
        )}

        {/* TANLANMAGAN HOLAT KO'RSATMASI */}
        {!selectedNeighborhood && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-slate-900/90 text-white px-4 py-2 text-xs font-medium shadow-xl border border-white/15">
            Chegarasini chizish uchun chap ro‘yxatdan mahallani tanlang
          </div>
        )}
      </div>

      {/* PASTKI HOLAT SATRI (YUZA, VALIDATSIYA, MARKAZ SOZLAMASI) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-border bg-muted/20 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {selectedNeighborhood ? (
            <>
              <span className="font-semibold text-foreground">{selectedNeighborhood.name}</span>
              <span className="text-muted-foreground font-mono">
                Nuqtalar: <strong className="text-foreground">{draftRing.length}</strong>
              </span>
              <span className="text-muted-foreground font-mono">
                Yuza:{' '}
                <strong className="text-foreground">
                  {areaKm2 > 0 ? `${areaKm2.toFixed(3)} km² (${areaHectares} ga)` : '—'}
                </strong>
              </span>

              {selfIntersects ? (
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                  <X className="h-3.5 w-3.5" />
                  Chiziq o‘zini-o‘zi kesmoqda — saqlab bo‘lmaydi
                </span>
              ) : overlapConflicts.length > 0 ? (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Kesishmoqda: {overlapConflicts.map((c) => `«${c.name}»`).join(', ')}
                </span>
              ) : draftRing.length >= 3 ? (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Geometriya toza
                  {hasUnsavedChanges ? ' (saqlanmagan)' : ''}
                </span>
              ) : (
                <span className="text-muted-foreground">
                  Kamida 3 ta nuqta qo‘ying (o‘ng tugma — nuqtani o‘chirish)
                </span>
              )}
            </>
          ) : (
            <span className="text-muted-foreground">Mahalla tanlanmagan</span>
          )}
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
          <input
            type="checkbox"
            checked={updateCenterOnSave}
            onChange={(e) => setUpdateCenterOnSave(e.target.checked)}
            className="rounded border-input accent-primary"
          />
          <Check className="h-3 w-3 text-primary" />
          <span>Saqlashda pin markazini poligon ichiga moslash</span>
        </label>
      </div>
    </div>
  );
}
