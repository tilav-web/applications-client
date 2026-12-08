export interface TableShortcutItem {
  /** Fizik tugma kodi (layout-mustaqil): masalan 'F2', 'Enter', 'Delete', 'KeyW', 'Digit1' */
  code: string;
  /** Shift tugmasi talab qilinadimi (default: false) */
  shift?: boolean;
  /** Amallar menyusi ochiq paytda ham ishlasinmi (default: true; Enter uchun false) */
  allowWhenMenuOpen?: boolean;
  /** Tugma faol holatdami (default: true) */
  enabled?: boolean;
  /** Bajariladigan amal */
  action: () => void;
}

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'file',
  'image',
]);

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type?.toLowerCase() || 'text';
    return !NON_TEXT_INPUT_TYPES.has(type);
  }
  return Boolean(target.closest('[contenteditable="true"], [role="textbox"], [role="combobox"]'));
}

export function hasOpenModalDialog(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'));
}

/**
 * Enter tugmasi jadval tashqarisidagi mustaqil tugma/havolalarga fokus bo'lganda
 * ularni buzib qo'ymasligi uchun tekshiruv
 */
export function canTriggerEnterShortcut(activeElement: Element | null): boolean {
  if (
    !activeElement ||
    activeElement === document.body ||
    activeElement === document.documentElement
  ) {
    return true;
  }
  if (!(activeElement instanceof HTMLElement)) return true;
  if (activeElement.getAttribute('role') === 'checkbox') return true;
  if (activeElement.closest('[data-table-action-trigger="true"]')) return true;
  if (activeElement.closest('table')) {
    const tag = activeElement.tagName;
    if (tag === 'A' || tag === 'BUTTON') {
      return activeElement.getAttribute('role') === 'checkbox';
    }
    return true;
  }
  return false;
}

export function matchesShortcutKey(
  e: Pick<KeyboardEvent, 'code' | 'key' | 'shiftKey'>,
  shortcut: Pick<TableShortcutItem, 'code' | 'shift'>,
): boolean {
  if (Boolean(shortcut.shift) !== Boolean(e.shiftKey)) return false;

  const targetCode = shortcut.code;
  if (e.code && e.code === targetCode) return true;

  // Numpad raqamlarini oddiy Digit0-Digit9 bilan tenglashtirish
  if (targetCode.startsWith('Digit') && e.code === `Numpad${targetCode.slice(5)}`) {
    return true;
  }

  // Testlar yoki code bo'sh bo'lgan sintetik hodisalar uchun fallback
  if (!e.code) {
    if (e.key === targetCode) return true;
    if (targetCode.startsWith('Key') && e.key.toLowerCase() === targetCode.slice(3).toLowerCase()) {
      return true;
    }
    if (targetCode.startsWith('Digit') && e.key === targetCode.slice(5)) {
      return true;
    }
  }

  return false;
}

export function findMatchingTableShortcut(
  e: KeyboardEvent,
  shortcuts: readonly TableShortcutItem[],
  menuOpen: boolean,
): TableShortcutItem | null {
  if (e.defaultPrevented || e.repeat) return null;
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (hasOpenModalDialog()) return null;
  if (isEditableKeyboardTarget(e.target) || isEditableKeyboardTarget(document.activeElement)) {
    return null;
  }

  for (const shortcut of shortcuts) {
    if (shortcut.enabled === false) continue;
    if (!matchesShortcutKey(e, shortcut)) continue;

    const isEnter = shortcut.code === 'Enter';
    const allowWhenOpen = shortcut.allowWhenMenuOpen ?? !isEnter;
    if (menuOpen && !allowWhenOpen) continue;
    if (isEnter && !canTriggerEnterShortcut(document.activeElement)) continue;

    return shortcut;
  }

  return null;
}

/**
 * 0-9 raqam tugmasidan qator rangi indeksini olish (1..9 => 0..8, 0 => -1 tozalash)
 */
export function parseRowColorDigitKey(e: Pick<KeyboardEvent, 'code' | 'key'>): number | null {
  const code = e.code || '';
  if (code === 'Digit0' || code === 'Numpad0' || (!code && e.key === '0')) {
    return -1;
  }
  const digitMatch = /^(?:Digit|Numpad)([1-9])$/.exec(code);
  if (digitMatch) {
    return Number(digitMatch[1]) - 1;
  }
  if (!code && /^[1-9]$/.test(e.key)) {
    return Number(e.key) - 1;
  }
  return null;
}
