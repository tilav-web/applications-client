import { beforeAll, describe, expect, it, vi } from 'vitest';

import { installDragScroll } from './drag-scroll';

function makeScroller() {
  const box = document.createElement('div');
  box.style.overflowX = 'auto';
  Object.defineProperty(box, 'scrollWidth', { value: 2000 });
  Object.defineProperty(box, 'clientWidth', { value: 500 });
  const cell = document.createElement('span');
  const btn = document.createElement('button');
  box.append(cell, btn);
  document.body.append(box);
  return { box, cell, btn };
}

const mouse = (type: string, target: EventTarget, x: number, y = 0, buttons = 1) =>
  target.dispatchEvent(
    new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons }),
  );

describe('installDragScroll', () => {
  beforeAll(() => installDragScroll());

  it('drags a horizontal scroller and swallows the click after the drag', async () => {
    const { box, cell } = makeScroller();
    box.scrollLeft = 300;
    const onClick = vi.fn();
    box.addEventListener('click', onClick);

    mouse('mousedown', cell, 400);
    mouse('mousemove', window, 380);
    mouse('mousemove', window, 250);
    expect(box.scrollLeft).toBe(450);
    mouse('mouseup', window, 250, 0, 0);
    mouse('click', cell, 250, 0, 0);
    expect(onClick).not.toHaveBeenCalled();

    await new Promise((r) => setTimeout(r, 0));
    mouse('click', cell, 250, 0, 0);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('ignores presses on buttons and self-managed scrollers', () => {
    const { box, btn, cell } = makeScroller();
    box.scrollLeft = 100;
    mouse('mousedown', btn, 400);
    mouse('mousemove', window, 200);
    mouse('mouseup', window, 200, 0, 0);
    expect(box.scrollLeft).toBe(100);

    box.dataset.dragScroll = 'self';
    mouse('mousedown', cell, 400);
    mouse('mousemove', window, 200);
    mouse('mouseup', window, 200, 0, 0);
    expect(box.scrollLeft).toBe(100);
  });
});
