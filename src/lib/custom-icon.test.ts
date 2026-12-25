import { describe, expect, it } from 'vitest';

import { isMonochromeSvg, prepareSvg } from './custom-icon';

describe('prepareSvg', () => {
  it('drops the XML prolog / DOCTYPE and derives viewBox from the size', () => {
    const r = prepareSvg(
      '<?xml version="1.0"?><!DOCTYPE svg><svg width="32px" height="16"><path d="M0 0"/></svg>',
    );
    expect(r).toHaveProperty('svg');
    const { svg } = r as { svg: string };
    expect(svg).toMatch(/^<svg\b/);
    expect(svg).toContain('viewBox="0 0 32 16"');
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).not.toContain('width=');
  });

  it('accepts code that uses xlink without declaring it', () => {
    expect(prepareSvg('<svg viewBox="0 0 1 1"><use xlink:href="#a"/></svg>')).toHaveProperty('svg');
  });

  it.each(['', 'salom', '<svg viewBox="0 0 1 1"><path></svg>', '<svg><path/></svg>'])(
    'reports an error for %j',
    (raw) => expect(prepareSvg(raw)).toHaveProperty('error'),
  );
});

describe('isMonochromeSvg', () => {
  it('ignores none/currentColor and clip shapes, counts real colours', () => {
    expect(isMonochromeSvg('<svg fill="none" stroke="currentColor"/>')).toBe(true);
    expect(
      isMonochromeSvg(
        '<svg fill="none"><path fill="#000"/><clipPath id="a"><rect fill="white"/></clipPath></svg>',
      ),
    ).toBe(true);
    expect(isMonochromeSvg('<svg><path fill="#f00"/><path style="fill:#00f"/></svg>')).toBe(false);
    expect(isMonochromeSvg('<svg><style>.a{fill:red}.b{fill:blue}</style></svg>')).toBe(false);
  });
});
