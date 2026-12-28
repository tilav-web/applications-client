import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useFocusSection } from './use-focus-section';

describe('useFocusSection', () => {
  const scroll = vi.fn();
  let section: HTMLDivElement;

  beforeEach(() => {
    vi.useFakeTimers();
    scroll.mockClear();
    section = document.createElement('div');
    section.dataset.agentSection = 'incident';
    section.scrollIntoView = scroll;
    document.body.appendChild(section);
  });
  afterEach(() => {
    section.remove();
    vi.useRealTimers();
  });

  it('ariza yuklanguncha kutadi va faqat bir marta siljiydi', () => {
    const { rerender } = renderHook(({ ready }) => useFocusSection(ready), {
      initialProps: { ready: false },
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={['/x?focus=crime_method']}>{children}</MemoryRouter>
      ),
    });
    vi.advanceTimersByTime(1000);
    expect(scroll).not.toHaveBeenCalled();

    rerender({ ready: true });
    vi.advanceTimersByTime(1000);
    rerender({ ready: false });
    rerender({ ready: true });
    vi.advanceTimersByTime(1000);
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});
