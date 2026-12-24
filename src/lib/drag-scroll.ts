/**
 * Global "ushlab surish": gorizontal scroll bo'ladigan istalgan blokni (jadval, keng hisobot,
 * kartalar qatori) sichqoncha bilan bosib, chapga/o'ngga tortib siljitish.
 * Pastdagi ingichka scrollbar'ni qidirib yurish shart emas.
 *
 * - O'z mexanizmi bor bloklar (`data-drag-scroll="self"`) va interaktiv elementlar chetlab o'tiladi.
 * - 5px dan kam siljish oddiy bosish hisoblanadi; tortishdan keyingi `click` bekor qilinadi
 *   (qatorni bosganda sahifa ochilib ketmasligi uchun).
 */

const INTERACTIVE_SELECTOR = [
  'button',
  'a',
  'input',
  'textarea',
  'select',
  'option',
  'label',
  'canvas',
  'video',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="slider"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="tab"]',
  '[contenteditable="true"]',
  '[draggable="true"]',
  '[data-no-drag-scroll]',
  '[class*="ymaps"]',
].join(', ');

const THRESHOLD = 5;
const HINT_ATTR = 'data-drag-scroll-hint';

function isScrollableX(el: HTMLElement): boolean {
  if (el.scrollWidth <= el.clientWidth + 2) return false;
  const ox = getComputedStyle(el).overflowX;
  return ox === 'auto' || ox === 'scroll';
}

/** Nishondan yuqoriga qarab birinchi gorizontal scroll bo'ladigan blok */
function findScrollContainer(target: EventTarget | null): HTMLElement | null {
  let el = target instanceof Element ? (target as HTMLElement) : null;
  if (!el || el.closest(INTERACTIVE_SELECTOR)) return null;
  while (el && el !== document.body && el !== document.documentElement) {
    if (el.dataset.dragScroll === 'self') return null;
    if (isScrollableX(el)) return el;
    el = el.parentElement;
  }
  return null;
}

let installed = false;

export function installDragScroll(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  let container: HTMLElement | null = null;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let dragging = false;
  let hinted: HTMLElement | null = null;

  const stop = () => {
    if (dragging) {
      document.documentElement.classList.remove('drag-scrolling');
      // Tortishdan keyin keladigan bitta click'ni yutib yuborish
      const swallow = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    }
    container = null;
    dragging = false;
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', stop);
    window.removeEventListener('blur', stop);
  };

  function onMove(e: MouseEvent) {
    if (!container) return;
    if (e.buttons === 0) {
      stop();
      return;
    }
    const dx = e.clientX - startX;
    if (!dragging) {
      if (Math.abs(dx) < THRESHOLD || Math.abs(dx) < Math.abs(e.clientY - startY)) {
        // Vertikal harakat — sahifa o'zi scroll qilsin / matn tanlansin
        if (Math.abs(e.clientY - startY) >= THRESHOLD) stop();
        return;
      }
      dragging = true;
      window.getSelection()?.removeAllRanges();
      document.documentElement.classList.add('drag-scrolling');
    }
    e.preventDefault();
    container.scrollLeft = startScrollLeft - dx;
  }

  document.addEventListener('mousedown', (e) => {
    // Faqat chap tugma, bitta bosish; o'zi mousedown'ni boshqargan komponentlarga tegmaymiz
    if (e.button !== 0 || e.detail >= 2 || e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const el = findScrollContainer(e.target);
    if (!el) return;
    container = el;
    startX = e.clientX;
    startY = e.clientY;
    startScrollLeft = el.scrollLeft;
    dragging = false;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', stop);
    window.addEventListener('blur', stop);
  });

  // Kursor ishorasi: element almashganda (har harakatda emas) tekshiriladi
  document.addEventListener(
    'mouseover',
    (e) => {
      if (container) return;
      const el = findScrollContainer(e.target);
      if (el === hinted) return;
      hinted?.removeAttribute(HINT_ATTR);
      hinted = el;
      el?.setAttribute(HINT_ATTR, '');
    },
    { passive: true },
  );
}
