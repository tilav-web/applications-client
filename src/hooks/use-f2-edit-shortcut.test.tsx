import { fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useF2EditShortcut } from './use-f2-edit-shortcut';

describe('useF2EditShortcut', () => {
  it('F2 bosilganda chaqiriladi', () => {
    const onEdit = vi.fn();
    renderHook(() => useF2EditShortcut(true, onEdit));
    fireEvent.keyDown(window, { code: 'F2', key: 'F2' });
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('o‘chirilgan yoki inputda yozilayotganda ishlamaydi', () => {
    const onEdit = vi.fn();
    const { rerender } = renderHook(({ on }) => useF2EditShortcut(on, onEdit), {
      initialProps: { on: false },
    });
    fireEvent.keyDown(window, { code: 'F2', key: 'F2' });
    rerender({ on: true });
    const input = document.createElement('input');
    document.body.appendChild(input);
    fireEvent.keyDown(input, { code: 'F2', key: 'F2' });
    expect(onEdit).not.toHaveBeenCalled();
    input.remove();
  });
});
