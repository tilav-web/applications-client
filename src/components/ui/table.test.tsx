import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { Table, TableBody, TableCell, TableRow } from './table';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function makeScrollable(container: HTMLElement, scrollWidth = 1200, clientWidth = 500) {
  Object.defineProperty(container, 'scrollWidth', { configurable: true, value: scrollWidth });
  Object.defineProperty(container, 'clientWidth', { configurable: true, value: clientWidth });
}

function renderIntoDom(element: React.ReactElement) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(element);
  });
  return {
    host,
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      host.remove();
    },
  };
}

describe('Table horizontal drag-to-scroll', () => {
  it('scrolls horizontally on left-mouse drag and suppresses the trailing row click', () => {
    const onRowClick = vi.fn();
    const { host, cleanup } = renderIntoDom(
      <Table>
        <TableBody>
          <TableRow onClick={onRowClick}>
            <TableCell>Ariza #1</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const cell = host.querySelector('td') as HTMLTableCellElement;
    const scrollContainer = cell.closest('div.overflow-auto') as HTMLDivElement;
    makeScrollable(scrollContainer);
    scrollContainer.scrollLeft = 100;

    act(() => {
      cell.dispatchEvent(
        new MouseEvent('mousedown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: 300,
          clientY: 100,
          detail: 1,
        }),
      );
      window.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          cancelable: true,
          clientX: 220,
          clientY: 102,
        }),
      );
      window.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, cancelable: true, clientX: 220, clientY: 102 }),
      );
      cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });

    expect(scrollContainer.scrollLeft).toBe(180);
    expect(onRowClick).not.toHaveBeenCalled();
    cleanup();
  });

  it('preserves normal row click when pointer does not drag past threshold', () => {
    const onRowClick = vi.fn();
    const { host, cleanup } = renderIntoDom(
      <Table>
        <TableBody>
          <TableRow onClick={onRowClick}>
            <TableCell>Ariza #2</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const cell = host.querySelector('td') as HTMLTableCellElement;
    const scrollContainer = cell.closest('div.overflow-auto') as HTMLDivElement;
    makeScrollable(scrollContainer);

    act(() => {
      cell.dispatchEvent(
        new MouseEvent('mousedown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: 300,
          clientY: 100,
          detail: 1,
        }),
      );
      window.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          cancelable: true,
          clientX: 298,
          clientY: 100,
        }),
      );
      window.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, cancelable: true, clientX: 298, clientY: 100 }),
      );
      cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });

    expect(scrollContainer.scrollLeft).toBe(0);
    expect(onRowClick).toHaveBeenCalledTimes(1);
    cleanup();
  });

  it('does not hijack drag on interactive buttons inside cells', () => {
    const onBtnClick = vi.fn();
    const { host, cleanup } = renderIntoDom(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>
              <button type="button" onClick={onBtnClick}>
                Ochish
              </button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const btn = host.querySelector('button') as HTMLButtonElement;
    const scrollContainer = btn.closest('div.overflow-auto') as HTMLDivElement;
    makeScrollable(scrollContainer);

    act(() => {
      btn.dispatchEvent(
        new MouseEvent('mousedown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          clientX: 300,
          clientY: 100,
          detail: 1,
        }),
      );
      window.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          cancelable: true,
          clientX: 180,
          clientY: 100,
        }),
      );
      window.dispatchEvent(
        new MouseEvent('mouseup', { bubbles: true, cancelable: true, clientX: 180, clientY: 100 }),
      );
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });

    expect(scrollContainer.scrollLeft).toBe(0);
    expect(onBtnClick).toHaveBeenCalledTimes(1);
    cleanup();
  });
});
