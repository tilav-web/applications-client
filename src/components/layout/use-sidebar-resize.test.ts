import { act, renderHook } from '@testing-library/react';
import type { PointerEvent } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';

import { SIDEBAR_COLLAPSED_WIDTH, useSidebarResize } from './use-sidebar-resize';

const target = { setPointerCapture: () => undefined };
const ev = (clientX: number) =>
  ({
    button: 0,
    clientX,
    pointerId: 1,
    currentTarget: target,
    preventDefault: () => undefined,
  }) as unknown as PointerEvent<HTMLDivElement>;

beforeEach(() => localStorage.clear());

describe('useSidebarResize', () => {
  it('resizes, collapses when dragged narrow, and expands when dragged back', () => {
    const { result } = renderHook(() => useSidebarResize());
    expect(result.current.width).toBe(272);

    act(() => result.current.handleProps.onPointerDown(ev(272)));
    act(() => result.current.handleProps.onPointerMove(ev(352)));
    act(() => result.current.handleProps.onPointerUp());
    expect(result.current.width).toBe(352);
    expect(localStorage.getItem('uvd_sidebar_width')).toBe('352');

    act(() => result.current.handleProps.onPointerDown(ev(352)));
    act(() => result.current.handleProps.onPointerMove(ev(100)));
    act(() => result.current.handleProps.onPointerUp());
    expect(result.current.collapsed).toBe(true);
    expect(result.current.width).toBe(SIDEBAR_COLLAPSED_WIDTH);

    act(() => result.current.handleProps.onPointerDown(ev(76)));
    act(() => result.current.handleProps.onPointerMove(ev(300)));
    act(() => result.current.handleProps.onPointerUp());
    expect(result.current.collapsed).toBe(false);
    expect(result.current.width).toBe(300);
  });

  it('toggles on double click', () => {
    const { result } = renderHook(() => useSidebarResize());
    act(() => result.current.handleProps.onDoubleClick());
    expect(result.current.collapsed).toBe(true);
    act(() => result.current.handleProps.onDoubleClick());
    expect(result.current.width).toBe(272);
  });
});
