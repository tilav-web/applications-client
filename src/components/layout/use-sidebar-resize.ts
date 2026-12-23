import { type KeyboardEvent, type PointerEvent, useCallback, useRef, useState } from 'react';

const COLLAPSED_KEY = 'uvd_sidebar_collapsed';
const WIDTH_KEY = 'uvd_sidebar_width';

export const SIDEBAR_COLLAPSED_WIDTH = 76;
export const SIDEBAR_MIN_WIDTH = 220;
export const SIDEBAR_MAX_WIDTH = 420;
const SIDEBAR_DEFAULT_WIDTH = 272;
/** Shu kenglikdan torroq sudralsa — ikonka rejimiga yig'iladi */
const COLLAPSE_THRESHOLD = 150;
const KEY_STEP = 16;

const clampWidth = (w: number) =>
  Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, w)));

function readState(): { collapsed: boolean; width: number } {
  try {
    const w = Number(localStorage.getItem(WIDTH_KEY));
    return {
      collapsed: localStorage.getItem(COLLAPSED_KEY) === '1',
      width: Number.isFinite(w) && w > 0 ? clampWidth(w) : SIDEBAR_DEFAULT_WIDTH,
    };
  } catch {
    return { collapsed: false, width: SIDEBAR_DEFAULT_WIDTH };
  }
}

function persist(collapsed: boolean, width: number) {
  try {
    localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0');
    localStorage.setItem(WIDTH_KEY, String(width));
  } catch {
    /* ignore */
  }
}

/**
 * Sidebar chetini sudrab kengligini sozlash:
 * chapga torroq sudralsa ikonka rejimiga yig'iladi, o'ngga sudralsa qayta ochiladi.
 * Ikki marta bosish — yig'ish/ochish. Klaviatura: ←/→ (separator roli).
 */
export function useSidebarResize() {
  const [state, setState] = useState(readState);
  const [dragging, setDragging] = useState(false);
  const stateRef = useRef(state);
  // Ref va state birga yangilanadi (renderda ref yozilmaydi)
  const commit = useCallback((next: { collapsed: boolean; width: number }) => {
    stateRef.current = next;
    setState(next);
  }, []);
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);

  const apply = useCallback(
    (rawWidth: number, save: boolean) => {
      const next =
        rawWidth < COLLAPSE_THRESHOLD
          ? { collapsed: true, width: stateRef.current.width }
          : { collapsed: false, width: clampWidth(rawWidth) };
      commit(next);
      if (save) persist(next.collapsed, next.width);
    },
    [commit],
  );

  const onPointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const s = stateRef.current;
    drag.current = {
      startX: e.clientX,
      startWidth: s.collapsed ? SIDEBAR_COLLAPSED_WIDTH : s.width,
    };
    setDragging(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  const onPointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!drag.current) return;
      apply(drag.current.startWidth + e.clientX - drag.current.startX, false);
    },
    [apply],
  );

  const endDrag = useCallback(() => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    persist(stateRef.current.collapsed, stateRef.current.width);
  }, []);

  const toggle = useCallback(() => {
    const s = stateRef.current;
    commit({ ...s, collapsed: !s.collapsed });
    persist(!s.collapsed, s.width);
  }, [commit]);

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      const s = stateRef.current;
      const current = s.collapsed ? SIDEBAR_COLLAPSED_WIDTH : s.width;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        apply(
          s.collapsed ? current : current - KEY_STEP < SIDEBAR_MIN_WIDTH ? 0 : current - KEY_STEP,
          true,
        );
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        apply(s.collapsed ? s.width : current + KEY_STEP, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        toggle();
      }
    },
    [apply, toggle],
  );

  return {
    collapsed: state.collapsed,
    width: state.collapsed ? SIDEBAR_COLLAPSED_WIDTH : state.width,
    dragging,
    toggle,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onDoubleClick: toggle,
      onKeyDown,
    },
  };
}
