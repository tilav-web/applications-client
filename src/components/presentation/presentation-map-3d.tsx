import {
  memo,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';

import { normName } from '@/components/comparison/comparison-utils';
import {
  computeMapRiskSummary,
  getDistrictRiskAssessment,
} from '@/components/dashboard/map-risk-scale';
import { type E3DLand, type E3DPin, hasWebGL2, loadE3D } from '@/lib/e3d/load-e3d';

import { backdropId, type BackdropKey, DEFAULT_BACKDROP } from './presentation-backdrops';
import { type MapValue, rateColor } from './presentation-scenes';

/**
 * Taqdimotning 3D xaritasi (E-cyber-namuna.html dagi "Rahbar rejimi" xaritasi):
 * sun'iy yo'ldosh rasmli relyef, tumanlar ustida qiymatga mos ustunlar va "Nishon 4" yorliqlari.
 *
 * Kanvas butun sahna orqasida turadi, xaritaning o'zi `anchorRef` (o'ngdagi bo'sh joy) ichiga
 * joylashadi — atrofi xira bo'lib ko'rinadi. WebGL yoki modul bo'lmasa `onUnavailable` chaqiriladi.
 */

/** Sahifadagi tugmalar uchun boshqaruv */
export interface PresentationMap3DHandle {
  /** Aylantirish va yaqinlashtirishni bekor qilib, asl ko'rinishga qaytarish */
  reset: () => void;
  /** Yaqinlashtirish (>1) yoki uzoqlashtirish (<1) */
  zoom: (factor: number) => void;
}

interface Props {
  handleRef?: RefObject<PresentationMap3DHandle | null>;
  values: ReadonlyMap<string, MapValue>;
  highlight?: string | null;
  allowedDistrictNames?: readonly string[] | null;
  night: boolean;
  /** Viloyat atrofidagi harakatlanuvchi fon */
  scenery?: BackdropKey;
  /** Xarita joylashadigan blok (sahna ichida) */
  anchorRef: RefObject<HTMLElement | null>;
  /** Sahna fonining rangi — chapdagi matn o'qilishi uchun gradient */
  backdrop: string;
  onUnavailable: () => void;
  /** 'rate' — foiz (yuqori — yashil, ma'lumoti yo'q tuman bo'yalmaydi); standart — xavf shkalasi */
  scale?: 'risk' | 'rate';
  /** Xaritadan tanlangan tuman — qolganlari xiralashadi */
  selected?: string | null;
  /** Tuman ustiga bosilganda (bo'sh joy yoki hududdan tashqari — null) */
  onSelect?: (name: string | null) => void;
}

const shortName = (n: string) => n.replace(/\s+(t\.?|tumani)$/i, '');
const prefersCalm = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const PresentationMap3D = memo(function PresentationMap3D({
  values,
  highlight,
  allowedDistrictNames,
  night,
  anchorRef,
  backdrop,
  onUnavailable,
  selected,
  onSelect,
  handleRef,
  scale = 'risk',
  scenery = DEFAULT_BACKDROP,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const pinsRef = useRef<HTMLDivElement>(null);
  const landRef = useRef<E3DLand | null>(null);
  const [geoNames, setGeoNames] = useState<string[]>([]);
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;
  const nightRef = useRef(night);
  nightRef.current = night;
  const sceneryId = backdropId(scenery);
  const sceneryRef = useRef(sceneryId);
  sceneryRef.current = sceneryId;
  useImperativeHandle(
    handleRef,
    () => ({
      reset: () => landRef.current?.reset(),
      zoom: (factor: number) => landRef.current?.zoom(factor),
    }),
    [],
  );
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // 1. Modulni yuklash va sahnani yaratish (bir marta)
  useEffect(() => {
    let disposed = false;
    let land: E3DLand | null = null;
    let ro: ResizeObserver | null = null;
    const wrap = wrapRef.current;
    if (!wrap) return;

    const layout = () => {
      const anchor = anchorRef.current;
      if (!land || !anchor) return;
      const w = wrap.getBoundingClientRect();
      const a = anchor.getBoundingClientRect();
      land.fit(Math.max(1, w.width), Math.max(1, w.height));
      land.pose('dash', [a.left - w.left, a.top - w.top, a.right - w.left, a.bottom - w.top]);
    };

    const placePins = (pins: E3DPin[]) => {
      const box = pinsRef.current;
      if (!box) return;
      for (const el of Array.from(box.children) as HTMLElement[]) {
        const p = pins.find((q) => q.name === el.dataset.name);
        if (!p) continue;
        el.style.transform = `translate(${(p.x - el.offsetWidth / 2).toFixed(1)}px,${(
          p.y -
          el.offsetHeight -
          8
        ).toFixed(1)}px)`;
        el.style.opacity = p.on ? '1' : '0';
      }
    };

    if (!hasWebGL2()) {
      onUnavailableRef.current();
      return;
    }

    loadE3D()
      .then((E3D) => {
        if (disposed) return;
        if (!E3D.ok) {
          onUnavailableRef.current();
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.className = 'absolute inset-0 h-full w-full';
        canvas.setAttribute('aria-hidden', 'true');
        wrap.prepend(canvas);
        land = E3D.land(canvas, { calm: prefersCalm(), onFrame: placePins });
        landRef.current = land;
        land.scene(sceneryRef.current);
        land.wide(true);
        land.theme(nightRef.current);
        layout();
        setGeoNames(E3D.geo.d.map((d) => d.n));

        ro = new ResizeObserver(layout);
        ro.observe(wrap);
        if (anchorRef.current) ro.observe(anchorRef.current);
      })
      .catch(() => {
        if (!disposed) onUnavailableRef.current();
      });

    return () => {
      disposed = true;
      ro?.disconnect();
      landRef.current = null;
      // WebGL kontekstini bo'shatish (kanvas rasmga aylanadi, wrapper bilan birga o'chadi)
      land?.freeze();
    };
  }, [anchorRef]);

  // 2. Kun / tun
  useEffect(() => {
    landRef.current?.theme(night);
  }, [night]);

  // Fon uslubi
  useEffect(() => {
    landRef.current?.scene(sceneryId);
  }, [sceneryId]);

  const allowed = useMemo(
    () => (allowedDistrictNames?.length ? new Set(allowedDistrictNames.map(normName)) : null),
    [allowedDistrictNames],
  );
  const allowedRef = useRef(allowed);
  allowedRef.current = allowed;
  const selKey = selected ? normName(selected) : null;

  // 3. Sahna qiymatlari → Dashboard'dagi kabi xavf rangi (qizil / sariq / yashil), ustun va yorliq
  const districts = useMemo(() => {
    const hl = selKey ?? (highlight ? normName(highlight) : null);
    const rows = geoNames.map((name) => {
      const key = normName(name);
      const inScope = !allowed || allowed.has(key);
      const v = inScope ? values.get(key) : undefined;
      return {
        name,
        key,
        inScope,
        has: Boolean(v),
        value: v?.value ?? 0,
        label: v?.label ?? '0',
        hot: key === hl,
      };
    });
    if (scale === 'rate') {
      return rows.map((r) => {
        const color = r.inScope && r.has ? rateColor(r.value) : null;
        return { ...r, risk: color ? ('MEDIUM' as const) : null, color };
      });
    }
    const stats = rows.filter((r) => r.inScope).map((r) => ({ name: r.name, count: r.value }));
    const summary = computeMapRiskSummary(stats);
    return rows.map((r) => {
      const risk = r.inScope
        ? getDistrictRiskAssessment({ name: r.name, count: r.value }, summary, 'absolute')
        : null;
      return { ...r, risk: risk?.level ?? null, color: risk?.colors.fillColor ?? null };
    });
  }, [geoNames, values, highlight, allowed, selKey, scale]);

  const pins = useMemo(() => districts.filter((d) => d.value > 0 || d.hot), [districts]);

  useEffect(() => {
    const land = landRef.current;
    if (!land || districts.length === 0) return;
    land.fill(
      districts.map((d) => ({
        name: d.name,
        color: d.color ? parseInt(d.color.slice(1), 16) : null,
        // Arizasi yo'q (yashil) tuman yengilroq bo'yaladi — e'tibor qizil/sariqda bo'lsin;
        // tuman tanlangan bo'lsa — u to'liq, qolganlari xira
        w: selKey ? (d.key === selKey ? 0.78 : 0.16) : d.risk === 'LOW' ? 0.38 : 0.62,
      })),
    );
    land.data(
      districts.map((d) => ({ name: d.name, v: d.inScope ? d.value : 0 })),
      districts.find((d) => d.hot)?.name ?? '',
    );
  }, [districts, selKey]);

  // 4. Ushlab aylantirish, g'ildirak bilan yaqinlashtirish, ikki marta bosish — asl holat
  useEffect(() => {
    const anchor = anchorRef.current;
    const wrap = wrapRef.current;
    if (!anchor || !wrap) return;
    let drag: [number, number] | null = null;
    let start: [number, number] | null = null;
    let hoverRaf = 0;
    let hovered = '';
    /** Hududdagi tuman nomi (tanlash mumkin bo'lsa), aks holda '' */
    const pickAt = (x: number, y: number) => {
      const name = landRef.current?.pick(x, y) ?? '';
      const scope = allowedRef.current;
      return name && (!scope || scope.has(normName(name))) ? name : '';
    };
    const local = (e: MouseEvent) => {
      const r = wrap.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top] as const;
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      drag = [e.clientX, e.clientY];
      start = [e.clientX, e.clientY];
      anchor.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const land = landRef.current;
      if (!land) return;
      if (drag) {
        land.turn(e.clientX - drag[0], e.clientY - drag[1]);
        drag = [e.clientX, e.clientY];
      } else {
        const r = anchor.getBoundingClientRect();
        land.look(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          ((e.clientY - r.top) / r.height) * 2 - 1,
        );
        if (!onSelectRef.current || hoverRaf) return;
        const [x, y] = local(e);
        hoverRaf = requestAnimationFrame(() => {
          hoverRaf = 0;
          const name = pickAt(x, y);
          if (name === hovered) return;
          hovered = name;
          landRef.current?.hover(name);
          anchor.style.cursor = name ? 'pointer' : '';
        });
      }
    };
    const up = (e: PointerEvent) => {
      const s = start;
      drag = null;
      start = null;
      // Joyida bosish (surmasdan) — tumanni tanlash
      if (!s || e.type !== 'pointerup' || !onSelectRef.current) return;
      if (Math.hypot(e.clientX - s[0], e.clientY - s[1]) > 5) return;
      const [x, y] = local(e);
      onSelectRef.current(pickAt(x, y) || null);
    };
    const leave = () => {
      if (!hovered) return;
      hovered = '';
      landRef.current?.hover('');
      anchor.style.cursor = '';
    };
    const wheel = (e: WheelEvent) => {
      const land = landRef.current;
      if (!land || e.ctrlKey) return;
      e.preventDefault();
      const [x, y] = local(e);
      land.zoom(Math.exp(-Math.sign(e.deltaY) * 0.18), x, y);
    };
    const reset = () => landRef.current?.reset();
    anchor.addEventListener('pointerdown', down);
    anchor.addEventListener('pointermove', move);
    anchor.addEventListener('pointerup', up);
    anchor.addEventListener('pointercancel', up);
    anchor.addEventListener('wheel', wheel, { passive: false });
    anchor.addEventListener('dblclick', reset);
    anchor.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(hoverRaf);
      anchor.removeEventListener('pointerleave', leave);
      anchor.removeEventListener('pointerdown', down);
      anchor.removeEventListener('pointermove', move);
      anchor.removeEventListener('pointerup', up);
      anchor.removeEventListener('pointercancel', up);
      anchor.removeEventListener('wheel', wheel);
      anchor.removeEventListener('dblclick', reset);
    };
  }, [anchorRef]);

  return (
    <div
      ref={wrapRef}
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      data-testid="presentation-map-3d"
    >
      {/* Chapdagi katta raqam va matn xarita atrofi ustida o'qilishi uchun */}
      <div
        className="absolute inset-y-0 left-0 w-[58%]"
        style={{
          background: `linear-gradient(90deg, ${backdrop} 0%, ${backdrop}d9 50%, transparent 100%)`,
        }}
      />
      {/* Tepa va pastdagi boshqaruv (soat, davr, sahna tugmalari) yorug' xarita ustida ko'rinsin */}
      <div
        className="absolute inset-x-0 top-0 h-[18%]"
        style={{ background: `linear-gradient(180deg, ${backdrop}d9 0%, transparent 100%)` }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-[24%]"
        style={{
          background: `linear-gradient(0deg, ${backdrop} 0%, ${backdrop}cc 45%, transparent 100%)`,
        }}
      />
      <div ref={pinsRef} className="absolute inset-0">
        {pins.map((p) => (
          <span
            key={p.key}
            data-name={p.name}
            className="absolute left-0 top-0 flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[clamp(12px,0.85vw,16px)] font-semibold opacity-0 shadow-lg transition-opacity duration-300 will-change-transform"
            style={{
              background: p.hot ? '#ffffff' : 'rgba(10, 20, 40, 0.82)',
              color: p.hot ? '#0a1428' : '#ffffff',
            }}
          >
            {p.color && (
              <i
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/70"
                style={{ background: p.color }}
                aria-hidden="true"
              />
            )}
            <span>{shortName(p.name)}</span>
            <b className="tabular-nums">{p.label}</b>
          </span>
        ))}
      </div>
    </div>
  );
});
