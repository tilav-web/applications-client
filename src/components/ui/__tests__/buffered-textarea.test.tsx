import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BufferedTextarea } from '@/components/ui/buffered-textarea';

describe('BufferedTextarea — external update cancels stale debounce timer (Bo‘lim 4)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
      true;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not overwrite an external value update (e.g. voice dictation) with an earlier pending keystroke timer', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onCommit = vi.fn();

    act(() => {
      root.render(
        createElement(BufferedTextarea, {
          value: 'Boshlangich',
          onCommit,
          commitDelayMs: 400,
        }),
      );
    });

    const textarea = container.querySelector('textarea')!;
    expect(textarea.value).toBe('Boshlangich');

    // Simulate user typing -> starts 400ms debounce timer
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, 'Kechikkan yozuv');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });

    // After 150ms (before debounce fires), external value arrives (e.g., voice dictation)
    act(() => {
      vi.advanceTimersByTime(150);
    });

    act(() => {
      root.render(
        createElement(BufferedTextarea, {
          value: 'Ovozli diktovka natijasi',
          onCommit,
          commitDelayMs: 400,
        }),
      );
    });

    expect(textarea.value).toBe('Ovozli diktovka natijasi');

    // Advance past original 400ms timer -> stale "Kechikkan yozuv" must NOT be committed!
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(onCommit).not.toHaveBeenCalledWith('Kechikkan yozuv');
    expect(textarea.value).toBe('Ovozli diktovka natijasi');

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
