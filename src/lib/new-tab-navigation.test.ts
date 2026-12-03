import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  findNavigableTarget,
  installGlobalMiddleClickNavigation,
  openRouteInNewTab,
  resolveAppTabUrl,
} from './new-tab-navigation';

describe('new-tab-navigation', () => {
  let cleanup: (() => void) | null = null;
  let openSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    cleanup = installGlobalMiddleClickNavigation();
  });

  afterEach(() => {
    cleanup?.();
    cleanup = null;
    openSpy.mockRestore();
    document.body.innerHTML = '';
  });

  it('resolves internal paths safely and blocks unsafe protocols', () => {
    expect(resolveAppTabUrl('/applications/123')).toBe(
      `${window.location.origin}/applications/123`,
    );
    expect(resolveAppTabUrl('/references?tab=crimes')).toBe(
      `${window.location.origin}/references?tab=crimes`,
    );
    expect(resolveAppTabUrl('//evil.example')).toBeNull();
    expect(resolveAppTabUrl('javascript:alert(1)')).toBeNull();
    expect(resolveAppTabUrl('   ')).toBeNull();
  });

  it('opens [data-nav-to] route in _blank on middle mouse auxclick and prevents autoscroll on mousedown', () => {
    document.body.innerHTML = `
      <table>
        <tbody>
          <tr data-nav-to="/applications/app-1">
            <td><span>M011/2026</span></td>
            <td><button type="button" data-nav-to="/applications/app-1/relations">Bog'liqlik</button></td>
            <td><button type="button" id="edit-btn">Tahrirlash</button></td>
            <td data-nav-stop="true"><input type="checkbox" id="chk" /></td>
          </tr>
        </tbody>
      </table>
    `;

    const rowText = document.querySelector('td span')!;
    const mdEvent = new MouseEvent('mousedown', { button: 1, bubbles: true, cancelable: true });
    rowText.dispatchEvent(mdEvent);
    expect(mdEvent.defaultPrevented).toBe(true);

    const auxEvent = new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true });
    rowText.dispatchEvent(auxEvent);
    expect(openSpy).toHaveBeenCalledWith(
      `${window.location.origin}/applications/app-1`,
      '_blank',
      'noopener,noreferrer',
    );

    // Nested navigable button uses its own route instead of parent row route
    openSpy.mockClear();
    const nestedNavBtn = document.querySelector('button[data-nav-to]')!;
    nestedNavBtn.dispatchEvent(
      new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }),
    );
    expect(openSpy).toHaveBeenCalledWith(
      `${window.location.origin}/applications/app-1/relations`,
      '_blank',
      'noopener,noreferrer',
    );

    // Non-navigable action button or stop cell does NOT trigger parent row navigation
    openSpy.mockClear();
    document
      .getElementById('edit-btn')!
      .dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
    document
      .getElementById('chk')!
      .dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true, cancelable: true }));
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('opens [data-nav-to] in _blank on Ctrl+Click and stops normal onClick propagation', () => {
    document.body.innerHTML = `<button type="button" data-nav-to="/applications/create">Yaratish</button>`;
    const btn = document.querySelector('button')!;
    const normalClickSpy = vi.fn();
    btn.addEventListener('click', normalClickSpy);

    const ctrlClick = new MouseEvent('click', {
      button: 0,
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    btn.dispatchEvent(ctrlClick);

    expect(ctrlClick.defaultPrevented).toBe(true);
    expect(normalClickSpy).not.toHaveBeenCalled();
    expect(openSpy).toHaveBeenCalledWith(
      `${window.location.origin}/applications/create`,
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('ignores native <a href> and disabled elements cleanly', () => {
    document.body.innerHTML = `
      <a href="/applications" id="sidebar-link">Arizalar</a>
      <button type="button" disabled data-nav-to="/applications/create" id="disabled-btn">Disabled</button>
    `;

    expect(findNavigableTarget(document.getElementById('sidebar-link'))).toBeNull();
    expect(findNavigableTarget(document.getElementById('disabled-btn'))).toBeNull();
    expect(openRouteInNewTab('/applications')).toBe(true);
  });
});
