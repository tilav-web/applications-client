const INTERACTIVE_BOUNDARY_SELECTOR =
  'a[href], button, [role="button"], [role="menuitem"], input, textarea, select, [data-nav-to], [data-nav-stop]';

export function resolveAppTabUrl(target: string | null | undefined): string | null {
  if (!target || typeof window === 'undefined') return null;
  const trimmed = target.trim();
  if (!trimmed) return null;

  // Faqat ichki (/...) yo'llar yoki xavfsiz http(s) URL larga ruxsat beramiz
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return null;
    try {
      return new URL(trimmed, window.location.origin).toString();
    } catch {
      return null;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function openRouteInNewTab(target: string | null | undefined): boolean {
  const url = resolveAppTabUrl(target);
  if (!url || typeof window === 'undefined') return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

function isDisabledElement(el: Element): boolean {
  if ((el as HTMLButtonElement).disabled === true) return true;
  if (el.getAttribute('aria-disabled') === 'true') return true;
  if (el.hasAttribute('data-disabled')) return true;
  return false;
}

export function findNavigableTarget(eventTarget: EventTarget | null): Element | null {
  if (!eventTarget || typeof (eventTarget as Element).closest !== 'function') {
    return null;
  }

  const boundary = (eventTarget as Element).closest(INTERACTIVE_BOUNDARY_SELECTOR);
  if (!boundary) return null;

  // Agar element bloklangan yoki ichki to'xtatuvchi bo'lsa hech narsa qilmaymiz
  if (isDisabledElement(boundary) || boundary.hasAttribute('data-nav-stop')) {
    return null;
  }

  // Native <a href> linklarni brauzerning o'z yangi-tab mexanizmiga qoldiramiz
  if (
    boundary.tagName === 'A' &&
    boundary.hasAttribute('href') &&
    !boundary.hasAttribute('data-nav-to')
  ) {
    return null;
  }

  const route = boundary.getAttribute('data-nav-to');
  if (!route) return null;

  return boundary;
}

export function installGlobalMiddleClickNavigation(): () => void {
  if (typeof document === 'undefined') return () => {};

  const handleMouseDown = (e: MouseEvent) => {
    if (e.button !== 1) return;
    const navEl = findNavigableTarget(e.target);
    if (navEl) {
      // O'rta tugma bosilganda brauzerning autoscroll rejimini o'chiramiz
      e.preventDefault();
    }
  };

  const handleAuxClick = (e: MouseEvent) => {
    if (e.button !== 1) return;
    const navEl = findNavigableTarget(e.target);
    if (!navEl) return;

    const route = navEl.getAttribute('data-nav-to');
    if (route) {
      e.preventDefault();
      e.stopPropagation();
      openRouteInNewTab(route);
    }
  };

  const handleCtrlClick = (e: MouseEvent) => {
    if (e.button !== 0 || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    const navEl = findNavigableTarget(e.target);
    if (!navEl) return;

    const route = navEl.getAttribute('data-nav-to');
    if (route) {
      e.preventDefault();
      e.stopPropagation();
      openRouteInNewTab(route);
    }
  };

  document.addEventListener('mousedown', handleMouseDown, true);
  document.addEventListener('auxclick', handleAuxClick, true);
  document.addEventListener('click', handleCtrlClick, true);

  return () => {
    document.removeEventListener('mousedown', handleMouseDown, true);
    document.removeEventListener('auxclick', handleAuxClick, true);
    document.removeEventListener('click', handleCtrlClick, true);
  };
}
