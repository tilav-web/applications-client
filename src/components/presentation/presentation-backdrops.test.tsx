import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PresentationBackdropPicker } from './presentation-backdrop-picker';
import { backdropId, BACKDROPS, nextBackdrop, parseBackdrop } from './presentation-backdrops';

describe('presentation backdrops', () => {
  it('falls back to the default for unknown stored values', () => {
    expect(parseBackdrop('radar')).toBe('radar');
    expect(parseBackdrop('eski')).toBe('grid');
    expect(parseBackdrop(undefined)).toBe('grid');
  });

  it('has unique shader ids and cycles through every style', () => {
    expect(new Set(BACKDROPS.map((b) => b.id)).size).toBe(BACKDROPS.length);
    let key = parseBackdrop(null);
    const seen = new Set<number>();
    for (let i = 0; i < BACKDROPS.length; i++) {
      seen.add(backdropId(key));
      key = nextBackdrop(key);
    }
    expect(seen.size).toBe(BACKDROPS.length);
    expect(key).toBe('grid');
  });

  it('picks a style and closes on an outside press', () => {
    const onChange = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <PresentationBackdropPicker
        value="grid"
        onChange={onChange}
        open
        onOpenChange={onOpenChange}
      />,
    );
    expect(screen.getByRole('button', { name: /Raqamli/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Radar' }));
    expect(onChange).toHaveBeenCalledWith('radar');
    fireEvent.pointerDown(document.body);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
