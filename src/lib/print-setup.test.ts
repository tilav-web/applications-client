import { describe, expect, it } from 'vitest';

import { LANDSCAPE_WIDTH_PX, outermostOnly, planPrintFit, PORTRAIT_WIDTH_PX } from './print-setup';

describe('print-setup', () => {
  it('keeps portrait and no zoom when everything fits', () => {
    expect(planPrintFit([600, 700])).toEqual({ landscape: false, zooms: [1, 1] });
    expect(planPrintFit([])).toEqual({ landscape: false, zooms: [] });
  });

  it('shrinks a slightly wide block on portrait', () => {
    const { landscape, zooms } = planPrintFit([PORTRAIT_WIDTH_PX * 1.1]);
    expect(landscape).toBe(false);
    expect(zooms[0]).toBeCloseTo(1 / 1.1, 3);
  });

  it('switches to landscape for a wide report table and fits it to the page', () => {
    const { landscape, zooms } = planPrintFit([2200, 500]);
    expect(landscape).toBe(true);
    expect(zooms[0]).toBeCloseTo(LANDSCAPE_WIDTH_PX / 2200, 3);
    expect(zooms[1]).toBe(1);
  });

  it('never shrinks below 30%', () => {
    expect(planPrintFit([100000]).zooms[0]).toBe(0.3);
  });

  it('keeps only the outermost of nested scrollers', () => {
    const outer = document.createElement('div');
    const inner = document.createElement('div');
    const other = document.createElement('div');
    outer.append(inner);
    expect(outermostOnly([outer, inner, other])).toEqual([outer, other]);
  });
});
